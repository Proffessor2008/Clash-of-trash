import type {
  DraftCanceledWire,
  DraftStateWire,
  MatchEmoteWire,
  MatchEndWire,
  MatchResumeWire,
  MatchStartWire,
  MatchOverWire,
  MatchState,
  OpponentDisconnectedWire,
  OpponentReconnectedWire,
} from '../game/net-protocol';
import type { FriendlyMode } from '../game/friendlyModes';

export interface QueueStatusMessage {
  t: 'queue.status';
  searching: boolean;
  secondsLeft: number;
}

export interface DuoQueueStatusMessage {
  t: 'duo.queue.status';
  searching: boolean;
  phase: 'pairing' | 'filling';
  found: number;
  needed: number;
  secondsLeft: number;
  message: string;
}

export interface HelloMessage {
  t: 'hello';
  user: unknown;
  invites: unknown[];
}

export interface PresenceMessage {
  t: 'presence.update';
  userId: number;
  status: 'online' | 'in_battle' | 'offline';
}

export interface InviteMessage {
  t: 'battle.invite';
  inviteId: number;
  from: { id: number; nick: string; tag: string; avatar: string; trophies: number } | null;
  expiresAt: number;
  friendlyMode: FriendlyMode;
}

export interface InviteSentMessage {
  t: 'battle.invite.sent';
  inviteId: number;
  toUserId: number;
  friendlyMode: FriendlyMode;
}

export interface InviteDeclinedMessage {
  t: 'battle.declined';
  byUserId: number;
}

export interface FriendsEventMessage {
  t: 'friends.request' | 'friends.accepted';
  user: { id: number; nick: string; tag: string } | null;
  friendshipId?: number;
}

export interface ErrorMessage {
  t: 'error';
  code: string;
  message: string;
}

export interface PongMessage {
  t: 'pong';
}

export type ServerMessage =
  | MatchState
  | MatchStartWire
  | MatchEndWire
  | MatchOverWire
  | MatchEmoteWire
  | MatchResumeWire
  | OpponentDisconnectedWire
  | OpponentReconnectedWire
  | QueueStatusMessage
  | DuoQueueStatusMessage
  | HelloMessage
  | PresenceMessage
  | InviteMessage
  | InviteSentMessage
  | InviteDeclinedMessage
  | DraftStateWire
  | DraftCanceledWire
  | FriendsEventMessage
  | ErrorMessage
  | PongMessage;

export type ClientMessage =
  | { t: 'queue.join' }
  | { t: 'queue.poll' }
  | { t: 'queue.leave' }
  | { t: 'duo.queue.join' }
  | { t: 'duo.queue.poll' }
  | { t: 'duo.queue.leave' }
  | { t: 'battle.invite'; toUserId: number; friendlyMode: FriendlyMode }
  | { t: 'battle.accept'; inviteId: number }
  | { t: 'battle.decline'; inviteId: number }
  | { t: 'draft.pick'; draftId: number; cardId: string }
  | { t: 'draft.cancel'; draftId: number }
  | { t: 'match.input'; action: 'play'; slot: number; x: number; y: number }
  | { t: 'match.input'; action: 'select'; slot: number | null }
  | { t: 'match.input'; action: 'forfeit' }
  | { t: 'match.emote'; kind: 'emote' | 'phrase'; id: string }
  | { t: 'match.finished'; matchId: number }
  | { t: 'ping' };

/**
 * Thin typed wrapper over the game socket. Reconnects with exponential backoff
 * so a phone that loses signal can come back without reloading the page.
 */
export class ArenaSocket {
  private ws: WebSocket | null = null;
  private handlers = new Set<(msg: ServerMessage) => void>();
  private statusHandlers = new Set<(connected: boolean) => void>();
  private reconnectAttempt = 0;
  private closedByUser = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastInboundAt = 0;
  private connecting = false;
  private authProvider: (() => Promise<string>) | null = null;
  private networkListenersBound = false;

  /** A phone returning from a tunnel/background must not wait for the backoff timer. */
  private readonly onNetworkWake = (): void => {
    if (this.closedByUser || this.ws || this.connecting || !this.authProvider) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    void this.openSocket().catch(() => {
      if (!this.closedByUser) this.scheduleReconnect();
    });
  };

  constructor(private readonly url: string) {}

  public onMessage(handler: (msg: ServerMessage) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  public onStatus(handler: (connected: boolean) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  /**
   * `provider` fetches a fresh one-shot ticket for every connection attempt.
   * The long-lived bearer token never appears in the WebSocket URL.
   */
  public connect(provider: () => Promise<string>): Promise<void> {
    this.authProvider = provider;
    this.closedByUser = false;
    if (!this.networkListenersBound && typeof window !== 'undefined') {
      window.addEventListener('online', this.onNetworkWake);
      document.addEventListener('visibilitychange', this.onNetworkWake);
      this.networkListenersBound = true;
    }
    return this.openSocket();
  }

  private async openSocket(): Promise<void> {
    if (this.ws || this.connecting) return;
    const provider = this.authProvider;
    if (!provider) throw new Error('socket_auth_missing');
    this.connecting = true;
    let ticket: string;
    try {
      ticket = await provider();
    } catch (error) {
      this.connecting = false;
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403 || (error instanceof Error && error.message === 'no_session')) {
        // Auth/session is gone; retrying forever would only spam the API.
        this.closedByUser = true;
      }
      throw error;
    }
    try {
      await new Promise<void>((resolve, reject) => {
      const url = `${this.url}${this.url.includes('?') ? '&' : '?'}ticket=${encodeURIComponent(ticket)}`;
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.reconnectAttempt = 0;
        this.lastInboundAt = Date.now();
        this.startHeartbeat();
        this.emitStatus(true);
        resolve();
      };
      ws.onmessage = (event: MessageEvent) => {
        this.lastInboundAt = Date.now();
        try {
          const msg = JSON.parse(String(event.data)) as ServerMessage;
          for (const handler of this.handlers) handler(msg);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onerror = () => {
        if (ws.readyState !== WebSocket.OPEN) reject(new Error('socket_error'));
      };
      ws.onclose = () => {
        this.stopHeartbeat();
        this.connecting = false;
        this.emitStatus(false);
        this.ws = null;
        if (!this.closedByUser) this.scheduleReconnect();
      };
      });
    } finally {
      this.connecting = false;
    }
  }

  public send(message: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  public isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.stopHeartbeat();
    if (this.networkListenersBound && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onNetworkWake);
      document.removeEventListener('visibilitychange', this.onNetworkWake);
      this.networkListenersBound = false;
    }
    this.connecting = false;
    this.ws?.close();
    this.ws = null;
  }

  private emitStatus(connected: boolean): void {
    for (const handler of this.statusHandlers) handler(connected);
  }

  /**
   * Browsers hide WebSocket ping/pong frames, so a dead mobile link can sit in
   * CLOSING for a long time. An app-level ping gives us a fast dead-link hook.
   */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      const ws = this.ws;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - this.lastInboundAt > 25_000) {
        ws.close();
        return;
      }
      ws.send('{"t":"ping"}');
    }, 10_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const base = Math.min(15_000, 800 * Math.pow(2, this.reconnectAttempt));
    // Jitter prevents a reconnected mobile fleet from retrying in lockstep.
    const delay = base + Math.floor(Math.random() * Math.min(1200, base * 0.2));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket().catch(() => {
        if (!this.closedByUser) this.scheduleReconnect();
      });
    }, delay);
  }
}
