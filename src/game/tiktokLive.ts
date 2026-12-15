import { LiveConnectionState } from './types';

export interface IncomingCommentEvent {
  username: string;
  comment: string;
  avatarUrl?: string;
  source: 'tiktok' | 'manual' | 'auto_sim';
}

/**
 * Format JSON yang diterima dari server WebSocket TikTok LIVE Bridge (mis. ws://localhost:8080):
 *
 * 1. Komentar penonton:
 *    {
 *      "type": "comment",
 *      "uniqueId": "budi_santoso",
 *      "comment": "Permisi penjaga, mau masuk ke pasar",
 *      "profilePictureUrl": "https://..."
 *    }
 *
 * 2. Gift penonton (Coins = diamondCount * repeatCount):
 *    {
 *      "type": "gift",
 *      "uniqueId": "sultan_99",
 *      "giftName": "Rose",
 *      "coins": 10,
 *      "repeatCount": 1,
 *      "profilePictureUrl": "https://..."
 *    }
 *
 * 3. Like penonton:
 *    {
 *      "type": "like",
 *      "uniqueId": "rina_melati",
 *      "likeCount": 15,
 *      "totalLikeCount": 1240
 *    }
 *
 * 4. Follow baru:
 *    {
 *      "type": "follow",
 *      "uniqueId": "pengikut_baru",
 *      "profilePictureUrl": "https://..."
 *    }
 *
 * 5. Share siaran:
 *    {
 *      "type": "share",
 *      "uniqueId": "sahabat_live"
 *    }
 *
 * 6. Penonton bergabung (join / member):
 *    {
 *      "type": "join",
 *      "uniqueId": "pendatang_barat",
 *      "profilePictureUrl": "https://..."
 *    }
 */
export type LiveBridgeEvent =
  | {
      type: 'comment';
      username: string;
      comment: string;
      avatarUrl?: string;
      source: 'tiktok' | 'manual' | 'auto_sim';
    }
  | {
      type: 'gift';
      username: string;
      giftName: string;
      coins: number;
      repeatCount: number;
      comment?: string;
      avatarUrl?: string;
      source: 'tiktok' | 'manual';
    }
  | {
      type: 'like';
      username: string;
      likeCount: number;
      totalLikeCount?: number;
      avatarUrl?: string;
      source: 'tiktok' | 'manual';
    }
  | {
      type: 'follow';
      username: string;
      avatarUrl?: string;
      source: 'tiktok' | 'manual';
    }
  | {
      type: 'share';
      username: string;
      avatarUrl?: string;
      source: 'tiktok' | 'manual';
    }
  | {
      type: 'join';
      username: string;
      avatarUrl?: string;
      source: 'tiktok' | 'manual';
    };

export type LiveStateCallback = (
  state: LiveConnectionState,
  attempt: number,
  note?: string,
  errorMessage?: string | null,
) => void;

function pickAvatar(data: Record<string, unknown>): string | undefined {
  if (typeof data.profilePictureUrl === 'string' && data.profilePictureUrl) {
    return data.profilePictureUrl;
  }
  if (typeof data.avatarUrl === 'string' && data.avatarUrl) {
    return data.avatarUrl;
  }
  return undefined;
}

function pickUsername(data: Record<string, unknown>): string {
  return String(
    data.uniqueId || data.username || data.nickname || 'penonton',
  );
}

export function parseBridgePayload(raw: unknown): LiveBridgeEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const rawType = typeof data.type === 'string' ? data.type.toLowerCase() : '';
  const username = pickUsername(data);
  const avatarUrl = pickAvatar(data);

  if (rawType === 'gift') {
    const repeatCount = Math.max(1, Math.round(Number(data.repeatCount) || 1));
    const diamondUnit = Math.max(
      1,
      Math.round(Number(data.diamondCount ?? data.coins ?? 1) || 1),
    );
    const coins =
      typeof data.coins === 'number' && data.coins > 0
        ? Math.round(data.coins)
        : diamondUnit * repeatCount;
    return {
      type: 'gift',
      username,
      giftName: String(data.giftName || data.gift || 'Hadiah'),
      coins,
      repeatCount,
      comment: typeof data.comment === 'string' && data.comment.trim() ? data.comment.trim() : undefined,
      avatarUrl,
      source: 'tiktok',
    };
  }

  if (rawType === 'like') {
    return {
      type: 'like',
      username,
      likeCount: Math.max(1, Math.round(Number(data.likeCount) || 1)),
      totalLikeCount:
        typeof data.totalLikeCount === 'number' ? data.totalLikeCount : undefined,
      avatarUrl,
      source: 'tiktok',
    };
  }

  if (rawType === 'follow') {
    return {
      type: 'follow',
      username,
      avatarUrl,
      source: 'tiktok',
    };
  }

  if (rawType === 'share') {
    return {
      type: 'share',
      username,
      avatarUrl,
      source: 'tiktok',
    };
  }

  if (rawType === 'join' || rawType === 'member') {
    return {
      type: 'join',
      username,
      avatarUrl,
      source: 'tiktok',
    };
  }

  if (
    rawType === 'comment' ||
    rawType === 'chat' ||
    typeof data.comment === 'string' ||
    typeof data.text === 'string'
  ) {
    return {
      type: 'comment',
      username,
      comment: String(data.comment ?? data.text ?? ''),
      avatarUrl,
      source: 'tiktok',
    };
  }

  return null;
}

export class TikTokLiveBridge {
  private ws: WebSocket | null = null;
  private url = 'ws://localhost:8080';
  private reconnectAttempt = 0;
  private maxReconnectAttempts = 5;
  private reconnectTimer: number | null = null;
  private manualDisconnect = false;
  private lastError: string | null = null;
  private sawSocketError = false;
  private onEvent: (event: LiveBridgeEvent) => void;
  private onState: LiveStateCallback;

  constructor(
    onEvent: (event: LiveBridgeEvent) => void,
    onState: LiveStateCallback,
  ) {
    this.onEvent = onEvent;
    this.onState = onState;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  connect(wsUrl: string) {
    this.disconnect(true);
    const trimmed = wsUrl.trim() || 'ws://localhost:8080';

    if (!/^wss?:\/\/.+/i.test(trimmed)) {
      this.lastError =
        'Alamat WebSocket tidak valid. Harus diawali ws:// atau wss:// (contoh: ws://localhost:8080).';
      this.onState('disconnected', 0, this.lastError, this.lastError);
      return;
    }

    this.url = trimmed;
    this.manualDisconnect = false;
    this.reconnectAttempt = 0;
    this.lastError = null;
    this.openSocket();
  }

  retry() {
    this.connect(this.url);
  }

  private openSocket() {
    if (this.manualDisconnect) return;
    this.sawSocketError = false;
    this.onState(
      this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting',
      this.reconnectAttempt,
      this.reconnectAttempt > 0
        ? `Mencoba menghubungkan ulang (${this.reconnectAttempt}/${this.maxReconnectAttempts})...`
        : 'Menghubungkan ke bridge TikTok LIVE...',
      this.lastError,
    );

    try {
      const ws = new WebSocket(this.url);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempt = 0;
        this.lastError = null;
        this.sawSocketError = false;
        this.onState('connected', 0, 'Terhubung ke TikTok LIVE bridge.', null);
      };

      ws.onmessage = (evt) => {
        try {
          const raw = JSON.parse(String(evt.data));
          const parsed = parseBridgePayload(raw);
          if (parsed) {
            this.onEvent(parsed);
          }
        } catch {
          // Ignore malformed payloads safely
        }
      };

      ws.onerror = () => {
        this.sawSocketError = true;
        this.lastError = `Gagal menjangkau bridge di ${this.url}. Pastikan server bridge TikTok LIVE berjalan.`;
      };

      ws.onclose = (ev) => {
        this.ws = null;
        if (this.manualDisconnect) {
          this.onState('demo', 0, 'Mode Demo aktif.', null);
          return;
        }
        if (this.sawSocketError || !ev.wasClean) {
          this.lastError =
            this.lastError ??
            `Koneksi bridge terputus (kode ${ev.code || 1006}). Cek alamat atau nyalakan bridge lokal.`;
        }
        this.scheduleReconnect();
      };
    } catch (err) {
      this.lastError =
        err instanceof Error
          ? `Tidak bisa membuka WebSocket: ${err.message}`
          : 'Gagal membuka koneksi WebSocket.';
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.manualDisconnect) return;
    if (this.reconnectAttempt >= this.maxReconnectAttempts) {
      const finalMsg =
        this.lastError ||
        'Bridge TikTok LIVE tidak ditemukan setelah 5 kali percobaan. Game beralih ke Mode Demo.';
      this.lastError = finalMsg;
      this.onState('demo', this.reconnectAttempt, finalMsg, finalMsg);
      return;
    }
    this.reconnectAttempt += 1;
    const delayMs = Math.min(16000, 1000 * Math.pow(2, this.reconnectAttempt - 1));
    this.onState(
      'reconnecting',
      this.reconnectAttempt,
      `Koneksi terputus. Mencoba ulang dalam ${Math.round(delayMs / 1000)} dtk (${this.reconnectAttempt}/${this.maxReconnectAttempts}).`,
      this.lastError,
    );
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket();
    }, delayMs);
  }

  disconnect(silent = false) {
    this.manualDisconnect = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.reconnectAttempt = 0;
    if (!silent) {
      this.lastError = null;
      this.onState('demo', 0, undefined, null);
    }
  }

  dispose() {
    this.disconnect();
  }
}
