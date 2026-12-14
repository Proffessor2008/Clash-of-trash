import type {
  DraftCanceledWire,
  DraftStateWire,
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

export type ServerMessage =
  | MatchState
  | MatchStartWire
  | MatchEndWire
  | MatchOverWire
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
  | ErrorMessage;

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
  | { t: 'match.finished'; matchId: number };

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

  constructor(private readonly url: string) {}

  public onMessage(handler: (msg: ServerMessage) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  public onStatus(handler: (connected: boolean) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  public connect(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = `${this.url}${this.url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.reconnectAttempt = 0;
        this.emitStatus(true);
        resolve();
      };
      ws.onmessage = (event: MessageEvent) => {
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
        this.emitStatus(false);
        this.ws = null;
        if (!this.closedByUser) this.scheduleReconnect(token);
      };
    });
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
    this.ws?.close();
    this.ws = null;
  }

  private emitStatus(connected: boolean): void {
    for (const handler of this.statusHandlers) handler(connected);
  }

  private scheduleReconnect(token: string): void {
    if (this.reconnectTimer) return;
    const delay = Math.min(15_000, 800 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect(token).catch(() => this.scheduleReconnect(token));
    }, delay);
  }
}
