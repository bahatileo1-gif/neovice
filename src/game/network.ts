import type {
  CharacterId,
  ClientToServerMessage,
  ServerToClientMessage,
  Vec3,
  WeaponId,
  WorldEventType,
} from '../shared/types.ts';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private url: string;
  private listeners = new Set<(msg: ServerToClientMessage) => void>();
  private statusListeners = new Set<(connected: boolean) => void>();
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private shouldReconnect = true;
  private joinPayload: {
    room: string;
    name: string;
    character: CharacterId;
    color: string;
    cash: number;
    missionsCompleted: number;
    pvpKills: number;
  } | null = null;
  public connected = false;

  constructor() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.url = `${proto}//${window.location.host}/ws`;
  }

  public onMessage(fn: (msg: ServerToClientMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public onStatus(fn: (connected: boolean) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.connected);
    return () => this.statusListeners.delete(fn);
  }

  public connect(join: NonNullable<typeof this.joinPayload>): void {
    this.joinPayload = join;
    this.shouldReconnect = true;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'join', ...join });
      return;
    }
    this.openSocket();
  }

  private openSocket(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    try {
      const ws = new WebSocket(this.url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.reconnectAttempt = 0;
        this.notifyStatus(true);
        if (this.joinPayload) {
          this.send({ type: 'join', ...this.joinPayload });
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
          for (const fn of this.listeners) fn(msg);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.notifyStatus(false);
        this.ws = null;
        if (this.shouldReconnect) this.scheduleReconnect();
      };

      ws.onerror = () => {
        // onclose will trigger reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(8000, 1000 * Math.pow(1.5, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect && this.joinPayload) {
        this.openSocket();
      }
    }, delay);
  }

  private notifyStatus(connected: boolean): void {
    for (const fn of this.statusListeners) fn(connected);
  }

  public send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public sendShoot(origin: Vec3, direction: Vec3, weapon: WeaponId): void {
    this.send({ type: 'player:shoot', origin, direction, weapon });
  }

  public sendPvpHit(targetId: string, damage: number, weapon: WeaponId): void {
    this.send({ type: 'pvp:hit', targetId, damage, weapon });
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat:send', text });
  }

  public startWorldEvent(eventType: WorldEventType): void {
    this.send({ type: 'event:start', eventType });
  }

  public claimWorldEvent(eventId: string): void {
    this.send({ type: 'event:claim', eventId });
  }

  public syncProfile(
    name: string,
    cash: number,
    missionsCompleted: number,
    pvpKills: number,
  ): void {
    if (this.joinPayload) {
      this.joinPayload.name = name;
      this.joinPayload.cash = cash;
      this.joinPayload.missionsCompleted = missionsCompleted;
      this.joinPayload.pvpKills = pvpKills;
    }
    this.send({
      type: 'profile:sync',
      name,
      cash,
      missionsCompleted,
      pvpKills,
    });
  }

  public disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }
}
