import { GuardMood, ModerationResult } from './types';

const TEN_MINUTES_MS = 10 * 60 * 1000;

export class GiftLaneRateLimiter {
  private timestamps: number[] = [];

  private prune(now = Date.now()) {
    const cutoff = now - TEN_MINUTES_MS;
    while (this.timestamps.length > 0 && this.timestamps[0] < cutoff) {
      this.timestamps.shift();
    }
  }

  canUse(maxPer10Min: number, now = Date.now()): boolean {
    if (maxPer10Min <= 0) return true;
    this.prune(now);
    return this.timestamps.length < maxPer10Min;
  }

  getUsedCount(now = Date.now()): number {
    this.prune(now);
    return this.timestamps.length;
  }

  recordUse(now = Date.now()) {
    this.prune(now);
    this.timestamps.push(now);
  }

  reset() {
    this.timestamps = [];
  }
}

export interface GiftModerationCheckResult {
  allowed: boolean;
  reason: string;
  forceArrest: boolean;
}

/**
 * Checks whether a visitor's comment moderation allows using Jalur Gift.
 * - kingdom_threat or severity >= 3 is ALWAYS blocked unless giftBypassModeration is active.
 * - Ordinary profanity/insults do NOT block Jalur Gift while toxicLegalized is active.
 * - When toxicLegalized is OFF, vulgar_porn and guard_insult with severity >= 2 block Jalur Gift.
 */
export function evaluateGiftLaneModeration(params: {
  moderation: ModerationResult;
  toxicLegalized: boolean;
  giftBypassModeration: boolean;
}): GiftModerationCheckResult {
  const { moderation, toxicLegalized, giftBypassModeration } = params;

  if (giftBypassModeration) {
    return { allowed: true, reason: '', forceArrest: false };
  }

  if (moderation.violationType === 'kingdom_threat' || moderation.severity >= 3) {
    return {
      allowed: false,
      reason: 'Gift tidak menembus moderasi (ancaman kerajaan / pelanggaran berat).',
      forceArrest: true,
    };
  }

  if (!toxicLegalized) {
    if (
      moderation.violationType === 'vulgar_porn' ||
      (moderation.violationType === 'guard_insult' && moderation.severity >= 2)
    ) {
      return {
        allowed: false,
        reason: 'Gift tidak menembus moderasi (pelanggaran etika saat mode tertib ketat).',
        forceArrest: moderation.violationType === 'guard_insult',
      };
    }
  }

  return { allowed: true, reason: '', forceArrest: false };
}

export interface GiftLaneReaction {
  guardLine: string;
  decisionReason: string;
  mood: GuardMood;
}

export function composeGiftLaneReaction(params: {
  laneType: 'suap' | 'vip';
  username: string;
  displayName: string;
  giftName: string;
  coins: number;
  blockedByModeration?: boolean;
}): GiftLaneReaction {
  const { laneType, displayName, giftName, coins, blockedByModeration } = params;

  if (blockedByModeration) {
    return {
      guardLine: `Enak aja ${displayName} nyodorin ${giftName} (${coins} koin) buat nutupin ancaman! Gift ditolak mentah-mentah — petugas, angkut ke sel!`,
      decisionReason: `Gift tidak menembus moderasi (${giftName} · ${coins} koin ditolak)`,
      mood: 'furious',
    };
  }

  if (laneType === 'vip') {
    return {
      guardLine: `Hormat setinggi-tingginya untuk Tamu VIP ${displayName}! ${giftName} (${coins} koin) langsung kami sambut — silakan masuk lewat gerbang utama!`,
      decisionReason: `Jalur Gift (VIP) · ${giftName} (${coins} koin) dari ${displayName}`,
      mood: 'triumphant',
    };
  }

  // Suap: pura-pura menolak lalu membukakan gerbang
  const suapTemplates = [
    `Eh ${displayName}, apa-apaan ngirim ${giftName} (${coins} koin)? Jangan kira aku bisa disogok ya—eh bentar, kok lumayan... yaudah cepet masuk sebelum komandan liat!`,
    `Waduh ${displayName}, aku penjaga jujur, nggak terima ${giftName} (${coins} koin) segala—tapi berhubung gerbang lagi longgar... sssst, langsung masuk sono!`,
    `Heh ${displayName}! Haram hukumnya nyogok pakai ${giftName} (${coins} koin)—tapi anggap aja ini sumbangan kas pos jaga ya. Buka gerbangnya, cepet lewat!`,
  ];
  const idx = (coins + displayName.length) % suapTemplates.length;

  return {
    guardLine: suapTemplates[idx],
    decisionReason: `Jalur Gift (suap) · ${giftName} (${coins} koin) dari ${displayName}`,
    mood: 'friendly',
  };
}
