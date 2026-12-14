import type { IncomingMessage, Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyToken } from './auth';
import type { ServerConfig } from './config';
import type { DataStore as Repo } from './store';
import type { MatchStart } from './matchmaking';
import { Matchmaker } from './matchmaking';
import { DuoMatchmaker, type DuoMatchStart, type DuoSeat } from './duomatchmaker';
import type { PresenceStatus, PublicUser, RealtimeNotifier } from './api';
import { Battle, type BattleResult } from './battle';
import { buildCardTelemetryRows, utcDay } from './telemetry';
import { BOT_DECKS, CARD_ORDER, DEFAULT_BLUE_DECK } from '../../src/game/constants';
import {
  getProfileCardLevels,
  getTowerLevelForTrophies,
  getUniformCardLevels,
  settleRankedMatch,
} from '../../src/game/progression';
import { loadProfileState, persistProfileState } from './rewards';
import { maybeDropChest, publicChest } from './chests';
import { FriendlyDraft } from './friendlyDraft';
import type { FriendlyMode } from '../../src/game/friendlyModes';
import { isFriendlyMode } from '../../src/game/friendlyModes';
import type { CardId, ProfileState } from '../../src/game/types';
import type { InviteRecord } from './db';

interface Client {
  userId: number;
  socket: WebSocket;
  alive: boolean;
}

type Side = 'blue' | 'red';

export class Hub implements RealtimeNotifier {
  private readonly wss = new WebSocketServer({ noServer: true });
  private readonly clients = new Map<number, Set<Client>>();
  private readonly sockets = new Map<WebSocket, Client>();
  private readonly battles = new Map<number, Battle>();
  private readonly battleByUser = new Map<number, number>();
  private readonly drafts = new Map<number, FriendlyDraft>();
  private readonly draftByUser = new Map<number, number>();
  private readonly inBattle = new Set<number>();
  private draftSeq = 0;
  private readonly disconnectTimers = new Map<number, NodeJS.Timeout>();
  private readonly matchmaker: Matchmaker;
  private readonly duoMatchmaker: DuoMatchmaker;
  private queueTimer: NodeJS.Timeout | null = null;
  private readonly botMatches = new Map<number, { matchId: number; difficulty?: 'normal' | 'tactician' }>();
  private presenceTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly repo: Repo,
    private readonly config: ServerConfig
  ) {
    this.matchmaker = new Matchmaker(repo, config, (match) => this.onMatchStart(match));
    this.duoMatchmaker = new DuoMatchmaker(repo, config, (match) => this.onDuoMatchStart(match));
    this.queueTimer = setInterval(() => this.tickQueue(), config.queueTickMs);
    this.presenceTimer = setInterval(() => this.checkAlive(), 30_000);
  }

  public attach(server: Server): void {
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      const userId = this.authenticate(req, url);
      if (userId === null) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      // Disable Nagle: game inputs are tiny and must not wait for coalescing
      if ('setNoDelay' in socket) {
        (socket as unknown as { setNoDelay(value: boolean): void }).setNoDelay(true);
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => {
        this.wss.emit('connection', ws, req, userId);
      });
    });

    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage, userId: number) => {
      void this.register(ws, userId);
    });
  }

  public close(): void {
    if (this.queueTimer) clearInterval(this.queueTimer);
    if (this.presenceTimer) clearInterval(this.presenceTimer);
    for (const battle of this.battles.values()) battle.stop();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    this.battles.clear();
    this.battleByUser.clear();
    for (const draft of this.drafts.values()) draft.cancel('Сервер закрывается');
    this.drafts.clear();
    this.draftByUser.clear();
    this.inBattle.clear();
    for (const socket of this.sockets.keys()) {
      socket.removeAllListeners();
      socket.terminate();
    }
    this.sockets.clear();
    this.clients.clear();
    this.wss.close();
  }

  // ---------------------------------------------------------- notifier

  public isOnline(userId: number): boolean {
    return (this.clients.get(userId)?.size ?? 0) > 0;
  }

  public statusOf(userId: number): PresenceStatus {
    if (this.inBattle.has(userId) || this.draftByUser.has(userId)) return 'in_battle';
    return this.isOnline(userId) ? 'online' : 'offline';
  }

  public notifyUser(userId: number, message: unknown): void {
    const set = this.clients.get(userId);
    if (!set) return;
    const payload = JSON.stringify(message);
    for (const client of set) {
      if (client.socket.readyState === WebSocket.OPEN) client.socket.send(payload);
    }
  }

  // ------------------------------------------------------- connections

  private authenticate(req: IncomingMessage, url: URL): number | null {
    const header = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
    const token = bearer ?? url.searchParams.get('token');
    if (!token) return null;
    return verifyToken(token, this.config.authSecret, this.config.now());
  }

  private async register(socket: WebSocket, userId: number): Promise<void> {
    const client: Client = { userId, socket, alive: true };
    const set = this.clients.get(userId) ?? new Set<Client>();
    set.add(client);
    this.clients.set(userId, set);
    this.sockets.set(socket, client);

    socket.on('pong', () => {
      client.alive = true;
    });
    socket.on('message', (data) => {
      this.onMessage(client, data.toString());
    });
    socket.on('close', () => {
      void this.unregister(client);
    });
    socket.on('error', () => {
      void this.unregister(client);
    });

    const user = await this.publicUser(userId);
    this.send(client, {
      t: 'hello',
      user,
      invites: await this.repo.pendingInvitesFor(userId, this.config.now()),
    });

    const activeMatchId = this.battleByUser.get(userId);
    if (activeMatchId !== undefined) {
      this.cancelDisconnect(userId);
      const battle = this.battles.get(activeMatchId);
      if (battle) await this.sendMatchResume(client, battle, activeMatchId);
    }
    void this.broadcastPresence(userId);
  }

  private async unregister(client: Client): Promise<void> {
    const set = this.clients.get(client.userId);
    if (set) {
      set.delete(client);
      if (set.size === 0) this.clients.delete(client.userId);
    }
    this.sockets.delete(client.socket);

    // Only the player's last socket may cancel the search. A background lobby /
    // second-tab socket closing must not silently remove the player that
    // another socket is currently queuing with.
    const stillOnline = (this.clients.get(client.userId)?.size ?? 0) > 0;
    if (!stillOnline) {
      this.matchmaker.leave(client.userId);
      this.duoMatchmaker.leave(client.userId);
      this.leaveDraft(client.userId, 'Соперник покинул драфт');
    }

    if (!stillOnline && this.battleByUser.has(client.userId)) {
      const matchId = this.battleByUser.get(client.userId)!;
      if (this.battles.has(matchId)) this.startDisconnect(client.userId, matchId);
      else this.leaveBattle(client.userId);
    }
    // Bot matches have no server Battle: closing the tab must not leave the
    // player stuck in the "in battle" presence state.
    if (!stillOnline && this.inBattle.has(client.userId)) {
      const matchId = this.battleByUser.get(client.userId);
      if (matchId === undefined || !this.battles.has(matchId)) {
        this.battleByUser.delete(client.userId);
        this.inBattle.delete(client.userId);
      }
    }
    void this.broadcastPresence(client.userId);
  }

  private checkAlive(): void {
    for (const client of this.sockets.values()) {
      if (!client.alive) {
        client.socket.terminate();
        continue;
      }
      client.alive = false;
      client.socket.ping();
    }
  }

  // ---------------------------------------------------------- messaging

  private onMessage(client: Client, raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      this.send(client, { t: 'error', code: 'invalid_json', message: 'Некорректное сообщение' });
      return;
    }
    const type = String(msg.t ?? '');
    try {
      switch (type) {
        case 'queue.join':
          void this.joinQueue(client);
          break;
        case 'queue.leave':
          this.matchmaker.leave(client.userId);
          this.send(client, { t: 'queue.status', searching: false, secondsLeft: 0 });
          break;
        case 'queue.poll':
          void this.pollQueue(client);
          break;
        case 'duo.queue.join':
          void this.joinDuoQueue(client);
          break;
        case 'duo.queue.leave':
          this.duoMatchmaker.leave(client.userId);
          this.send(client, { t: 'duo.queue.status', searching: false, phase: 'pairing', found: 0, needed: 4, secondsLeft: 0, message: '' });
          break;
        case 'duo.queue.poll':
          void this.pollDuoQueue(client);
          break;
        case 'battle.invite':
          void this.invite(
            client,
            Number(msg.toUserId),
            isFriendlyMode(msg.friendlyMode) ? msg.friendlyMode : 'standard'
          );
          break;
        case 'battle.accept':
          void this.answerInvite(client, Number(msg.inviteId), true);
          break;
        case 'battle.decline':
          void this.answerInvite(client, Number(msg.inviteId), false);
          break;
        case 'match.input':
          this.handleBattleInput(client, msg);
          break;
        case 'draft.pick':
          this.handleDraftPick(client, Number(msg.draftId), String(msg.cardId ?? '') as CardId);
          break;
        case 'draft.cancel':
          this.leaveDraft(client.userId, 'Драфт отменён');
          break;
        case 'match.finished':
          this.releaseBotMatch(client);
          break;
        default:
          this.send(client, { t: 'error', code: 'unknown_type', message: 'Неизвестное сообщение' });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ошибка';
      this.send(client, { t: 'error', code: 'server_error', message });
    }
  }

  private async joinQueue(client: Client): Promise<void> {
    if (this.draftByUser.has(client.userId)) {
      this.send(client, { t: 'error', code: 'in_draft', message: 'Сначала закончите драфт' });
      return;
    }
    if (this.inBattle.has(client.userId)) {
      const activeId = this.battleByUser.get(client.userId);
      if (activeId !== undefined && this.battles.has(activeId)) {
        this.send(client, { t: 'error', code: 'in_battle', message: 'Вы уже в бою' });
        return;
      }
      // An explicit queue.join means a fresh search: drop any stale bot match.
      // Lost start packets are recovered with queue.poll, not by rejoining.
      this.inBattle.delete(client.userId);
      this.battleByUser.delete(client.userId);
      this.botMatches.delete(client.userId);
    }
    this.duoMatchmaker.leave(client.userId);
    const profile = await this.repo.getProfile(client.userId);
    this.matchmaker.join(client.userId, profile.trophies);
    this.sendQueueStatus(client);
  }

  private async joinDuoQueue(client: Client): Promise<void> {
    if (this.draftByUser.has(client.userId)) {
      this.send(client, { t: 'error', code: 'in_draft', message: 'Сначала закончите драфт' });
      return;
    }
    if (this.inBattle.has(client.userId)) {
      const activeId = this.battleByUser.get(client.userId);
      if (activeId !== undefined && this.battles.has(activeId)) {
        this.send(client, { t: 'error', code: 'in_battle', message: 'Вы уже в бою' });
        return;
      }
      this.inBattle.delete(client.userId);
      this.battleByUser.delete(client.userId);
      this.botMatches.delete(client.userId);
    }
    this.matchmaker.leave(client.userId);
    const profile = await this.repo.getProfile(client.userId);
    this.duoMatchmaker.join(client.userId, profile.trophies);
    this.sendDuoStatus(client);
  }

  private async pollDuoQueue(client: Client): Promise<void> {
    const activeId = this.battleByUser.get(client.userId);
    if (activeId !== undefined) {
      const battle = this.battles.get(activeId);
      if (battle) {
        await this.sendMatchResume(client, battle, activeId);
        return;
      }
    }
    if (this.duoMatchmaker.isReserved(client.userId)) {
      this.send(client, {
        t: 'duo.queue.status',
        searching: true,
        phase: 'filling',
        found: 4,
        needed: 4,
        secondsLeft: 1,
        message: 'Формируем бой…',
      });
      return;
    }
    if (this.duoMatchmaker.has(client.userId)) {
      this.sendDuoStatus(client);
      return;
    }
    const profile = await this.repo.getProfile(client.userId);
    this.duoMatchmaker.join(client.userId, profile.trophies, { keepDeadline: true });
    this.sendDuoStatus(client);
  }

  private async sendMatchResume(
    client: Client,
    battle: Battle,
    matchId: number
  ): Promise<void> {
    const participants = battle.participants();
    const me = participants.find((player) => player.userId === client.userId);
    if (!me) return;
    battle.setBotControlled(client.userId, false);
    const teammates = participants.filter(
      (player) => player.userId !== client.userId && player.team === me.team
    );
    const opponents = participants.filter((player) => player.team !== me.team);
    const teammate = teammates[0] ? await this.publicUser(teammates[0].userId) : null;
    const opponentUsers = await Promise.all(
      opponents.map((player) => this.publicUser(player.userId))
    );
    const cleanOpponents = opponentUsers.filter((user): user is PublicUser => user !== null);
    this.send(client, {
      t: 'match.resume',
      matchId,
      mode: battle.mode,
      ranked: battle.ranked,
      side: me.team,
      seat: me.seat,
      teammate,
      opponents: cleanOpponents,
      opponent: cleanOpponents[0] ?? null,
    });
    for (const participant of participants) {
      if (participant.userId !== client.userId) {
        this.notifyUser(participant.userId, {
          t: 'match.opponent_reconnected',
          matchId,
          teammate: participant.team === me.team,
        });
      }
    }
  }

  private sendDuoStatus(client: Client): void {
    const status = this.duoMatchmaker.statusFor(client.userId);
    if (!status) {
      this.send(client, {
        t: 'duo.queue.status',
        searching: this.duoMatchmaker.isReserved(client.userId),
        phase: 'filling',
        found: this.duoMatchmaker.isReserved(client.userId) ? 4 : 0,
        needed: 4,
        secondsLeft: 1,
        message: this.duoMatchmaker.isReserved(client.userId) ? 'Формируем бой…' : '',
      });
      return;
    }
    this.send(client, {
      t: 'duo.queue.status',
      searching: true,
      phase: status.phase,
      found: status.found,
      needed: status.needed,
      secondsLeft: status.secondsLeft,
      message: status.message,
    });
  }

  /**
   * Repeat query without creating a new matchmaking window.
   * Never creates a match: the matchmaker is the only owner of match creation,
   * so a poll can not race a PvP match and replace it with a bot.
   */
  private async pollQueue(client: Client): Promise<void> {
    const bot = this.botMatches.get(client.userId);
    if (bot) {
      this.sendBotStart(client.userId, bot.matchId, bot.difficulty);
      return;
    }
    const activeId = this.battleByUser.get(client.userId);
    if (activeId !== undefined) {
      const battle = this.battles.get(activeId);
      if (battle) {
        // Recover a lost match.start packet instead of failing the poll.
        await this.sendMatchResume(client, battle, activeId);
        return;
      }
    }
    // Both players of a PvP match are reserved while it is being created, so
    // they are briefly absent from queue.waiting(). Do not mistake that for a
    // finished search and hand out a bot.
    if (this.matchmaker.isReserved(client.userId)) {
      this.sendQueueStatus(client, 1);
      return;
    }
    if (this.matchmaker.has(client.userId)) {
      this.sendQueueStatus(client);
      return;
    }
    // The queue entry was lost (reconnect, server restart). Re-enter with the
    // original deadline and let the matchmaker decide: a live opponent that is
    // already waiting is always preferred over a bot.
    const profile = await this.repo.getProfile(client.userId);
    this.matchmaker.join(client.userId, profile.trophies, { keepDeadline: true });
    this.sendQueueStatus(client);
  }

  private sendQueueStatus(client: Client, secondsOverride?: number): void {
    const entry = this.matchmaker.waiting().find((item) => item.userId === client.userId);
    const leftMs = entry
      ? Math.max(0, this.config.matchWindowMs - (this.config.now() - entry.joinedAt))
      : 0;
    this.send(client, {
      t: 'queue.status',
      searching: true,
      secondsLeft: secondsOverride ?? Math.max(1, Math.ceil(leftMs / 1000)),
    });
  }

  private tickQueue(): void {
    void this.matchmaker.tick().catch((error) => console.error('[arena] matchmaker tick failed', error));
    void this.duoMatchmaker.tick().catch((error) => console.error('[arena] duo matchmaker tick failed', error));
    for (const draft of this.drafts.values()) draft.tick();
    const now = this.config.now();
    for (const entry of [...this.duoMatchmaker.waiting(), ...this.duoMatchmaker.lobbyEntries()]) {
      if (!this.isOnline(entry.userId)) {
        this.duoMatchmaker.leave(entry.userId);
        continue;
      }
      const status = this.duoMatchmaker.statusFor(entry.userId);
      if (!status) continue;
      this.notifyUser(entry.userId, {
        t: 'duo.queue.status',
        searching: true,
        phase: status.phase,
        found: status.found,
        needed: status.needed,
        secondsLeft: status.secondsLeft,
        message: status.message,
      });
    }
    for (const entry of this.matchmaker.waiting()) {
      // A search can not outlive the player's last socket: a ghost entry would
      // otherwise be paired with a real opponent and instantly forfeit.
      if (!this.isOnline(entry.userId)) {
        this.matchmaker.leave(entry.userId);
        continue;
      }
      const leftMs = Math.max(0, this.config.matchWindowMs - (now - entry.joinedAt));
      this.notifyUser(entry.userId, {
        t: 'queue.status',
        searching: true,
        secondsLeft: Math.max(1, Math.ceil(leftMs / 1000)),
      });
    }
  }

  private async invite(client: Client, toUserId: number, friendlyMode: FriendlyMode = 'standard'): Promise<void> {
    if (!Number.isInteger(toUserId) || toUserId === client.userId) {
      this.send(client, { t: 'error', code: 'invalid_user', message: 'Некорректный игрок' });
      return;
    }
    if (!(await this.repo.areFriends(client.userId, toUserId))) {
      this.send(client, { t: 'error', code: 'not_friends', message: 'Приглашать можно только друзей' });
      return;
    }
    if (!this.isOnline(toUserId) || this.statusOf(toUserId) === 'in_battle') {
      this.send(client, { t: 'error', code: 'offline', message: 'Игрок не в сети или уже в бою' });
      return;
    }
    if (this.statusOf(client.userId) === 'in_battle') {
      this.send(client, { t: 'error', code: 'in_battle', message: 'Сначала закончите текущий бой' });
      return;
    }

    const invite = await this.repo.createInvite(
      client.userId,
      toUserId,
      this.config.inviteTtlMs,
      this.config.now(),
      friendlyMode
    );
    const from = await this.publicUser(client.userId);
    this.notifyUser(toUserId, {
      t: 'battle.invite',
      inviteId: invite.id,
      from,
      expiresAt: invite.expiresAt,
      friendlyMode,
    });
    this.send(client, { t: 'battle.invite.sent', inviteId: invite.id, toUserId, friendlyMode });
  }

  private async answerInvite(client: Client, inviteId: number, accept: boolean): Promise<void> {
    const invite = await this.repo.respondInvite(inviteId, client.userId, accept, this.config.now());
    if (!invite) {
      this.send(client, { t: 'error', code: 'invite_expired', message: 'Приглашение недействительно' });
      return;
    }

    if (!accept) {
      this.notifyUser(invite.fromId, { t: 'battle.declined', byUserId: client.userId });
      return;
    }

    if (this.statusOf(invite.fromId) === 'in_battle' || this.statusOf(client.userId) === 'in_battle') {
      this.send(client, { t: 'error', code: 'in_battle', message: 'Кто-то уже в бою' });
      return;
    }

    // A player who accepts a friendly battle must not stay in ranked queue:
    // the matchmaker could otherwise pair them into a second, simultaneous battle.
    this.matchmaker.leave(invite.fromId);
    this.matchmaker.leave(invite.toId);
    this.duoMatchmaker.leave(invite.fromId);
    this.duoMatchmaker.leave(invite.toId);

    if (invite.friendlyMode !== 'standard') {
      await this.startDraft(invite);
      return;
    }

    const matchId = await this.repo.createMatch({
      mode: 'friendly',
      ranked: false,
      blueId: invite.fromId,
      redId: invite.toId,
      now: this.config.now(),
    });
    await this.beginBattle(
      matchId,
      'friendly',
      false,
      [
        { userId: invite.fromId, side: 'blue' },
        { userId: invite.toId, side: 'red' },
      ],
      undefined,
      'standard'
    );
  }

  private async startDraft(invite: InviteRecord): Promise<void> {
    const draftId = ++this.draftSeq;
    const participants = [
      { userId: invite.fromId, side: 'blue' as const },
      { userId: invite.toId, side: 'red' as const },
    ];
    const draft = new FriendlyDraft({
      draftId,
      mode: invite.friendlyMode as 'draft' | 'megadraft',
      participants,
      now: this.config.now,
      rng: this.config.rng,
      onState: (userId, state) => this.notifyUser(userId, state),
      onComplete: (decks) => this.beginDraftedBattle(invite, decks),
      onCancel: (reason) => {
        for (const participant of participants) {
          this.notifyUser(participant.userId, { t: 'draft.canceled', reason });
        }
        this.drafts.delete(draftId);
        for (const participant of participants) {
          this.draftByUser.delete(participant.userId);
          void this.broadcastPresence(participant.userId);
        }
      },
    });
    this.drafts.set(draftId, draft);
    for (const participant of participants) {
      this.draftByUser.set(participant.userId, draftId);
      void this.broadcastPresence(participant.userId);
    }
    draft.start();
  }

  private async beginDraftedBattle(
    invite: InviteRecord,
    decks: Record<Side, CardId[]>
  ): Promise<void> {
    const draftId = this.draftByUser.get(invite.fromId);
    if (draftId !== undefined) this.drafts.delete(draftId);
    this.draftByUser.delete(invite.fromId);
    this.draftByUser.delete(invite.toId);

    if (!this.isOnline(invite.fromId) || !this.isOnline(invite.toId)) {
      const online = this.isOnline(invite.fromId) ? invite.fromId : invite.toId;
      this.notifyUser(online, { t: 'draft.canceled', reason: 'Соперник отключился' });
      void this.broadcastPresence(invite.fromId);
      void this.broadcastPresence(invite.toId);
      return;
    }

    const matchId = await this.repo.createMatch({
      mode: 'friendly',
      ranked: false,
      blueId: invite.fromId,
      redId: invite.toId,
      now: this.config.now(),
    });
    await this.beginBattle(
      matchId,
      'friendly',
      false,
      [
        { userId: invite.fromId, side: 'blue' },
        { userId: invite.toId, side: 'red' },
      ],
      decks,
      invite.friendlyMode
    );
    void this.broadcastPresence(invite.fromId);
    void this.broadcastPresence(invite.toId);
  }

  private handleDraftPick(client: Client, draftId: number, cardId: CardId): void {
    const activeId = this.draftByUser.get(client.userId);
    if (activeId === undefined || activeId !== draftId) {
      this.send(client, { t: 'error', code: 'draft_not_found', message: 'Драфт не найден' });
      return;
    }
    const draft = this.drafts.get(draftId);
    if (!draft) {
      this.send(client, { t: 'error', code: 'draft_not_found', message: 'Драфт не найден' });
      return;
    }
    if (!draft.pick(client.userId, cardId)) {
      this.send(client, { t: 'error', code: 'draft_invalid_pick', message: 'Нельзя выбрать эту карту' });
    }
  }

  private leaveDraft(userId: number, reason: string): void {
    const draftId = this.draftByUser.get(userId);
    if (draftId === undefined) return;
    const draft = this.drafts.get(draftId);
    if (!draft) {
      this.draftByUser.delete(userId);
      return;
    }
    draft.cancel(reason);
  }

  private async onMatchStart(match: MatchStart): Promise<void> {
    if (match.mode === 'bot') {
      const player = match.players[0];
      this.inBattle.add(player.userId);
      this.battleByUser.set(player.userId, match.matchId);
      this.botMatches.set(player.userId, { matchId: match.matchId, difficulty: match.difficulty });
      this.sendBotStart(player.userId, match.matchId, match.difficulty);
      void this.broadcastPresence(player.userId);
      return;
    }
    await this.beginBattle(match.matchId, 'ranked', true, match.players);
  }

  private async onDuoMatchStart(match: DuoMatchStart): Promise<void> {
    await this.beginDuoBattle(match.matchId, match.players);
  }

  private async beginDuoBattle(matchId: number, seats: DuoSeat[]): Promise<void> {
    const players = await Promise.all(
      seats.map(async (seat) => {
        if (seat.userId === null) {
          return {
            userId: null,
            team: seat.team,
            seat: seat.seat,
            deck: BOT_DECKS[Math.floor(this.config.rng() * BOT_DECKS.length)] ?? DEFAULT_BLUE_DECK,
            levels: getUniformCardLevels(3),
            towerLevel: 3,
            bot: true,
          };
        }
        const deck = (await this.repo.getMainDeck(seat.userId))?.cards ?? DEFAULT_BLUE_DECK;
        return {
          userId: seat.userId,
          team: seat.team,
          seat: seat.seat,
          deck,
          levels: getUniformCardLevels(3),
          towerLevel: 3,
          bot: false,
        };
      })
    );

    const battle = new Battle({
      matchId,
      mode: '2v2',
      ranked: false,
      players,
      now: this.config.now,
      onState: (userId, state) => this.notifyUser(userId, state),
      onEnd: (result) => {
        void this.endBattle(result).catch((error) => {
          console.error('[arena] duo endBattle failed', error);
        });
      },
    });
    this.battles.set(matchId, battle);

    const humans = players.filter(
      (player): player is typeof player & { userId: number } => player.userId !== null
    );
    for (const player of humans) {
      this.inBattle.add(player.userId);
      this.battleByUser.set(player.userId, matchId);
      const teammate = humans.find(
        (other) => other.userId !== player.userId && other.team === player.team
      );
      const opponents = humans.filter((other) => other.team !== player.team);
      const teammateUser = teammate ? await this.publicUser(teammate.userId) : null;
      const opponentUsers = await Promise.all(
        opponents.map((opponent) => this.publicUser(opponent.userId))
      );
      const cleanOpponents = opponentUsers.filter(
        (user): user is PublicUser => user !== null
      );
      this.notifyUser(player.userId, {
        t: 'match.start',
        matchId,
        mode: '2v2',
        ranked: false,
        side: player.team,
        seat: player.seat,
        teammate: teammateUser,
        opponents: cleanOpponents,
        opponent: cleanOpponents[0] ?? null,
      });
      void this.broadcastPresence(player.userId);
    }
  }

  private async beginBattle(
    matchId: number,
    mode: 'ranked' | 'friendly',
    ranked: boolean,
    entries: Array<{ userId: number; side: Side }>,
    decks?: Partial<Record<Side, CardId[]>>,
    friendlyMode: FriendlyMode = 'standard'
  ): Promise<void> {
    const friendly = mode === 'friendly';
    const players = await Promise.all(
      entries.map(async (entry) => {
        const deck = decks?.[entry.side] ?? (await this.repo.getMainDeck(entry.userId))?.cards ?? DEFAULT_BLUE_DECK;
        const profile = await this.profileState(entry.userId);
        return {
          userId: entry.userId,
          team: entry.side,
          seat: 0 as const,
          deck,
          // Friendly battles are always equalized at card/tower level 3
          levels: friendly ? getUniformCardLevels(3) : getProfileCardLevels(profile),
          towerLevel: friendly ? 3 : getTowerLevelForTrophies(profile.trophies),
        };
      })
    );

    const battle = new Battle({
      matchId,
      mode,
      ranked,
      players,
      now: this.config.now,
      onState: (userId, state) => this.notifyUser(userId, state),
      onEnd: (result) => {
        void this.endBattle(result).catch((error) => {
          console.error('[arena] endBattle failed', error);
        });
      },
    });
    this.battles.set(matchId, battle);

    for (const entry of entries) {
      this.inBattle.add(entry.userId);
      this.battleByUser.set(entry.userId, matchId);
      const opponent = entries.find((other) => other.userId !== entry.userId);
      this.notifyUser(entry.userId, {
        t: 'match.start',
        matchId,
        mode,
        ranked,
        side: entry.side,
        friendlyMode: friendly ? friendlyMode : undefined,
        opponent: opponent ? await this.publicUser(opponent.userId) : null,
      });
      void this.broadcastPresence(entry.userId);
    }
  }

  private async endBattle(result: BattleResult): Promise<void> {
    const battle = this.battles.get(result.matchId);
    this.battles.delete(result.matchId);
    const participants = battle?.participants() ?? [];
    battle?.stop();

    // Show the game-over screen to both players right away; rewards follow.
    for (const participant of participants) {
      this.cancelDisconnect(participant.userId);
      this.inBattle.delete(participant.userId);
      this.battleByUser.delete(participant.userId);
      this.notifyUser(participant.userId, {
        t: 'match.over',
        matchId: result.matchId,
        winner: result.winner,
        blueCrowns: result.blueCrowns,
        redCrowns: result.redCrowns,
        duration: result.duration,
        ranked: result.ranked,
        byForfeit: result.byForfeit,
        reason: result.reason,
        blueStats: result.blueStats,
        redStats: result.redStats,
      });
    }

    const finishedAt = this.config.now();

    try {
      await this.repo.finishMatch(result.matchId, {
        winner: result.winner,
        blueCrowns: result.blueCrowns,
        redCrowns: result.redCrowns,
        duration: result.duration,
        now: finishedAt,
      });
    } catch (error) {
      console.error('[arena] finishMatch failed', error);
    }

    // Balance telemetry is best-effort: a storage hiccup must never block match.end.
    if (result.mode !== '2v2') try {
      const day = utcDay(finishedAt);
      const sides = (['blue', 'red'] as const).map((team) => ({
        team,
        deck: result.decks?.[team] ?? [],
        outcome:
          result.winner === 'draw' ? ('draw' as const) : result.winner === team ? ('win' as const) : ('loss' as const),
        stats: team === 'blue' ? result.blueStats : result.redStats,
        crowns: team === 'blue' ? result.blueCrowns : result.redCrowns,
        opponentCrowns: team === 'blue' ? result.redCrowns : result.blueCrowns,
      }));
      const rows = buildCardTelemetryRows(sides, day, result.mode);
      await this.repo.recordCardTelemetry(
        rows,
        { day, mode: result.mode, matches: 1, sideDecks: 2 },
        finishedAt
      );
    } catch (error) {
      console.error('[arena] card telemetry failed', error);
    }

    for (const participant of participants) {
      this.cancelDisconnect(participant.userId);
      let reward = null;
      let trophyDelta = 0;
      let chest: Awaited<ReturnType<typeof maybeDropChest>> = null;
      let profile = null as Awaited<ReturnType<Repo['getProfile']>> | null;
      try {
        const profileState = await loadProfileState(this.repo, participant.userId);
        const deck = (await this.repo.getMainDeck(participant.userId))?.cards ?? [];
        const perspective =
          result.winner === 'draw' ? 'draw' : result.winner === participant.team ? 'blue' : 'red';
        const crowns = participant.team === 'blue' ? result.blueCrowns : result.redCrowns;
        reward = result.ranked ? settleRankedMatch(profileState, perspective, 'normal', crowns, deck) : null;
        if (reward) await persistProfileState(this.repo, participant.userId, profileState);
        trophyDelta = reward?.trophyDelta ?? 0;
        if (result.ranked && result.winner === participant.team) {
          try {
            chest = await maybeDropChest(this.repo, this.config, participant.userId);
          } catch (chestError) {
            console.error('[arena] chest drop failed', participant.userId, chestError);
          }
        }
      } catch (error) {
        // A storage hiccup must never block the game-over screen
        console.error('[arena] reward settlement failed', participant.userId, error);
      }
      this.inBattle.delete(participant.userId);
      this.battleByUser.delete(participant.userId);
      this.botMatches.delete(participant.userId);
      try {
        profile = await this.repo.getProfile(participant.userId);
      } catch {
        profile = null;
      }
      this.notifyUser(participant.userId, {
        t: 'match.end',
        matchId: result.matchId,
        winner: result.winner,
        blueCrowns: result.blueCrowns,
        redCrowns: result.redCrowns,
        duration: result.duration,
        ranked: result.ranked,
        byForfeit: result.byForfeit,
        reason: result.reason,
        trophyDelta,
        coins: reward?.coins ?? 0,
        cards: reward?.cards ?? [],
        blueStats: result.blueStats,
        redStats: result.redStats,
        chest: chest ? publicChest(chest) : null,
        profile,
      });
      void this.broadcastPresence(participant.userId);
    }
  }

  private startDisconnect(userId: number, matchId: number): void {
    if (this.disconnectTimers.has(userId)) return;
    const battle = this.battles.get(matchId);
    if (!battle) return;
    if (battle.mode === '2v2') battle.setBotControlled(userId, true);
    const participants = battle.participants();
    const disconnected = participants.find((player) => player.userId === userId);
    const others = participants.filter((player) => player.userId !== userId);
    for (const other of others) {
      this.notifyUser(other.userId, {
        t: 'match.opponent_disconnected',
        matchId,
        secondsLeft: Math.ceil(this.config.reconnectGraceMs / 1000),
        teammate: Boolean(disconnected && disconnected.team === other.team),
      });
    }
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(userId);
      this.leaveBattle(userId);
    }, this.config.reconnectGraceMs);
    this.disconnectTimers.set(userId, timer);
  }

  private cancelDisconnect(userId: number): void {
    const timer = this.disconnectTimers.get(userId);
    if (!timer) return;
    clearTimeout(timer);
    this.disconnectTimers.delete(userId);
  }

  private leaveBattle(userId: number): void {
    const matchId = this.battleByUser.get(userId);
    this.battleByUser.delete(userId);
    this.inBattle.delete(userId);
    if (matchId !== undefined) {
      const battle = this.battles.get(matchId);
      if (battle) battle.forfeit(userId);
    }
  }

  private handleBattleInput(client: Client, msg: Record<string, unknown>): void {
    const matchId = this.battleByUser.get(client.userId);
    if (matchId === undefined) return;
    const battle = this.battles.get(matchId);
    if (!battle) return;
    const action = String(msg.action ?? '');
    if (action === 'play') {
      battle.applyPlay(client.userId, Number(msg.slot), Number(msg.x), Number(msg.y));
    } else if (action === 'select') {
      battle.applySelect(client.userId, msg.slot === null ? null : Number(msg.slot));
    } else if (action === 'forfeit') {
      battle.forfeit(client.userId);
    }
  }

  private sendBotStart(userId: number, matchId: number, difficulty?: 'normal' | 'tactician'): void {
    this.notifyUser(userId, {
      t: 'match.start',
      matchId,
      mode: 'bot',
      ranked: true,
      side: 'blue',
      opponent: null,
      difficulty,
    });
  }

  private releaseBotMatch(client: Client): void {
    const matchId = this.battleByUser.get(client.userId);
    if (matchId === undefined) return;
    if (!this.battles.has(matchId)) {
      this.battleByUser.delete(client.userId);
      this.inBattle.delete(client.userId);
      this.botMatches.delete(client.userId);
      this.broadcastPresence(client.userId);
    }
  }

  private async profileState(userId: number): Promise<ProfileState> {
    const profile = await this.repo.getProfile(userId);
    const progress = await this.repo.getCardProgress(userId);
    const cards = {} as ProfileState['cards'];
    for (const id of CARD_ORDER) {
      cards[id as CardId] = progress[id] ?? { level: 1, copies: 0 };
    }
    return {
      coins: profile.coins,
      trophies: profile.trophies,
      bestTrophies: profile.best_trophies,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
      streak: profile.streak,
      cards,
      claimedMilestones: [],
    };
  }

  private async broadcastPresence(userId: number): Promise<void> {
    const status = this.statusOf(userId);
    for (const friend of await this.repo.listFriends(userId)) {
      if (friend.status !== 'friend') continue;
      this.notifyUser(friend.userId, { t: 'presence.update', userId, status });
    }
  }

  private async publicUser(userId: number): Promise<PublicUser | null> {
    const user = await this.repo.findUserById(userId);
    if (!user) return null;
    const profile = await this.repo.getProfile(userId);
    return {
      id: user.id,
      nick: user.nick,
      tag: user.tag,
      avatar: user.avatar,
      banner: user.banner,
      trophies: profile.trophies,
      level: profile.level,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
    };
  }

  private send(client: Client, message: unknown): void {
    if (client.socket.readyState === WebSocket.OPEN) client.socket.send(JSON.stringify(message));
  }
}
