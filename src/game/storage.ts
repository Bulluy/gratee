import {
  GameSettings,
  GameStats,
  KingdomReputation,
  LeaderboardEntry,
  PrisonerRecord,
  SessionRecap,
  VisitorNPC,
} from './types';

const SETTINGS_KEY = 'gatekeeper_tiktok_settings_v2';
const STATS_KEY = 'gatekeeper_tiktok_stats_v1';
const PRISONERS_KEY = 'gatekeeper_tiktok_prisoners_v1';
const QUEUE_STATE_KEY = 'gatekeeper_tiktok_queue_v1';
const LEADERBOARD_KEY = 'gatekeeper_tiktok_leaderboard_v1';
const REPUTATION_KEY = 'gatekeeper_tiktok_reputation_v1';
const QUEUE_TTL_MS = 20 * 60 * 1000; // 20 menit

export const DEFAULT_REPUTATION: KingdomReputation = {
  security: 75,
  trust: 75,
};

export function createDefaultRecap(): SessionRecap {
  return {
    startedAt: Date.now(),
    funniestVisitor: null,
    sneakiestCriminal: null,
    wrongApprovals: 0,
    wrongRejects: 0,
    totalAiDecisions: 0,
    fallbackDecisions: 0,
    vetoDecisions: 0,
    giftBribeApprovals: 0,
    giftVipApprovals: 0,
    giftLaneTotalCoins: 0,
    giftModerationBlockedCount: 0,
    manipulationAttempts: 0,
    mostControversialDecision: null,
  };
}

export const ALLOWED_AI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

export const DEFAULT_SETTINGS: GameSettings = {
  audioEnabled: true,
  ttsEnabled: true,
  voiceTtsProvider: 'gemini',
  sfxVolume: 0.72,
  ambientVolume: 0.25,
  guardVoiceVolume: 0.85,
  npcVoiceVolume: 0.75,
  graphicsQuality: 'high',
  timeOfDay: 'dusk',
  decisionMode: 'ai_full',
  verdictDeliberationMs: 2500,
  maxActiveQueue: 12,
  interrogationPaceMs: 2200,
  autoAdvance: true,
  moderationEnabled: true,
  moderationStrictness: 'standard',
  censorSpeech: false,
  toxicLegalized: true,
  customBlockedWords: [],
  allowedExceptions: ['anjing pemburu', 'anjing pelacak'],
  wsUrl: 'ws://localhost:8080',
  aiMode: 'hybrid',
  aiModel: 'gemini-3.5-flash-lite',
  aiTemperature: 0.95,
  aiTimeoutMs: 9500,
  aiMaxRetries: 2,
  obsMode: false,
  obsCorner: 'top-left',
  obsShowQueue: true,
  obsShowPosition: true,
  obsShowCounts: true,
  obsShowEvents: true,
  largeTextMode: false,
  portraitMode: false,
  autoHideMenu: true,
  dialoguePosition: 'bawah',
  dialogueSize: 'sedang',
  safeZoneBottomPct: 31,
  safeZoneTopPct: 14,
  safeZoneRightPct: 16,
  showSafeZoneGuide: false,
  compactLeaderboard: false,
  onboardingDismissed: false,
  liveGiftInteractions: true,
  giftEntryEnabled: true,
  giftBypassModeration: false,
  maxGiftLanePer10Min: 5,
  liveFollowWelcome: true,
  liveLikeCheer: true,
  vipGiftThreshold: 50,
  bailGiftThreshold: 100,
  showLeaderboard: true,
  showPermitCard: true,
};

export const DEFAULT_STATS: GameStats = {
  totalVisitors: 0,
  totalApproved: 0,
  totalRejected: 0,
  totalArrested: 0,
  totalCommentsReceived: 0,
  totalCommentsFiltered: 0,
  totalLanguageViolations: 0,
  totalDuplicatesBlocked: 0,
  totalNpcsCreated: 0,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const merged: GameSettings = { ...DEFAULT_SETTINGS, ...parsed };
    // Migrate legacy 'auto' or invalid decisionMode to 'ai_full'
    if (parsed.decisionMode === ('auto' as any)) {
      merged.decisionMode = 'ai_full';
    } else if (
      parsed.decisionMode === 'ai_full' ||
      parsed.decisionMode === 'ai_veto' ||
      parsed.decisionMode === 'manual'
    ) {
      merged.decisionMode = parsed.decisionMode;
    } else {
      merged.decisionMode = DEFAULT_SETTINGS.decisionMode;
    }
    merged.verdictDeliberationMs = Math.min(
      5000,
      Math.max(1500, Number(merged.verdictDeliberationMs) || DEFAULT_SETTINGS.verdictDeliberationMs),
    );
    if (!ALLOWED_AI_MODELS.includes(merged.aiModel as (typeof ALLOWED_AI_MODELS)[number])) {
      merged.aiModel = DEFAULT_SETTINGS.aiModel;
    }
    merged.aiTemperature = Math.min(1.5, Math.max(0, Number(merged.aiTemperature) || DEFAULT_SETTINGS.aiTemperature));
    merged.aiTimeoutMs = Math.min(15000, Math.max(1500, Number(merged.aiTimeoutMs) || DEFAULT_SETTINGS.aiTimeoutMs));
    merged.aiMaxRetries = Math.min(3, Math.max(0, Math.round(Number(merged.aiMaxRetries ?? DEFAULT_SETTINGS.aiMaxRetries))));
    merged.vipGiftThreshold = Math.min(5000, Math.max(1, Math.round(Number(merged.vipGiftThreshold ?? DEFAULT_SETTINGS.vipGiftThreshold))));
    merged.bailGiftThreshold = Math.min(10000, Math.max(5, Math.round(Number(merged.bailGiftThreshold ?? DEFAULT_SETTINGS.bailGiftThreshold))));
    merged.voiceTtsProvider = parsed.voiceTtsProvider === 'browser' ? 'browser' : 'gemini';
    merged.censorSpeech = typeof parsed.censorSpeech === 'boolean' ? parsed.censorSpeech : DEFAULT_SETTINGS.censorSpeech;
    merged.toxicLegalized = typeof parsed.toxicLegalized === 'boolean' ? parsed.toxicLegalized : DEFAULT_SETTINGS.toxicLegalized;
    merged.giftEntryEnabled = typeof parsed.giftEntryEnabled === 'boolean' ? parsed.giftEntryEnabled : DEFAULT_SETTINGS.giftEntryEnabled;
    merged.giftBypassModeration = typeof parsed.giftBypassModeration === 'boolean' ? parsed.giftBypassModeration : DEFAULT_SETTINGS.giftBypassModeration;
    merged.maxGiftLanePer10Min = Math.min(
      50,
      Math.max(0, Math.round(Number(parsed.maxGiftLanePer10Min ?? DEFAULT_SETTINGS.maxGiftLanePer10Min))),
    );
    merged.autoHideMenu =
      typeof parsed.autoHideMenu === 'boolean' ? parsed.autoHideMenu : DEFAULT_SETTINGS.autoHideMenu;
    merged.dialoguePosition =
      parsed.dialoguePosition === 'bawah' ||
      parsed.dialoguePosition === 'zona_aman' ||
      parsed.dialoguePosition === 'atas'
        ? parsed.dialoguePosition
        : merged.portraitMode || merged.obsMode
          ? 'zona_aman'
          : 'bawah';
    merged.dialogueSize =
      parsed.dialogueSize === 'kecil' ||
      parsed.dialogueSize === 'sedang' ||
      parsed.dialogueSize === 'besar'
        ? parsed.dialogueSize
        : 'sedang';
    merged.safeZoneBottomPct = Math.min(
      48,
      Math.max(10, Math.round(Number(parsed.safeZoneBottomPct ?? DEFAULT_SETTINGS.safeZoneBottomPct))),
    );
    merged.safeZoneTopPct = Math.min(
      30,
      Math.max(6, Math.round(Number(parsed.safeZoneTopPct ?? DEFAULT_SETTINGS.safeZoneTopPct))),
    );
    merged.safeZoneRightPct = Math.min(
      30,
      Math.max(6, Math.round(Number(parsed.safeZoneRightPct ?? DEFAULT_SETTINGS.safeZoneRightPct))),
    );
    merged.showSafeZoneGuide =
      typeof parsed.showSafeZoneGuide === 'boolean'
        ? parsed.showSafeZoneGuide
        : DEFAULT_SETTINGS.showSafeZoneGuide;
    merged.compactLeaderboard =
      typeof parsed.compactLeaderboard === 'boolean'
        ? parsed.compactLeaderboard
        : DEFAULT_SETTINGS.compactLeaderboard;
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota failures
  }
}

export function loadStats(): GameStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: GameStats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function loadPrisoners(): PrisonerRecord[] {
  try {
    const raw = localStorage.getItem(PRISONERS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as PrisonerRecord[];
    return Array.isArray(list) ? list.filter((p) => !p.released) : [];
  } catch {
    return [];
  }
}

export function savePrisoners(prisoners: PrisonerRecord[]) {
  try {
    localStorage.setItem(
      PRISONERS_KEY,
      JSON.stringify(prisoners.filter((p) => !p.released)),
    );
  } catch {
    // Ignore
  }
}

export interface PersistedQueueState {
  savedAt: number;
  activeNpc: VisitorNPC | null;
  queue: VisitorNPC[];
}

export function saveActiveQueueState(activeNpc: VisitorNPC | null, queue: VisitorNPC[]) {
  try {
    const payload: PersistedQueueState = {
      savedAt: Date.now(),
      activeNpc: activeNpc && activeNpc.status !== 'decided' && activeNpc.status !== 'exited'
        ? activeNpc
        : null,
      queue: queue.slice(0, 30),
    };
    localStorage.setItem(QUEUE_STATE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota failures
  }
}

export function loadActiveQueueState(): PersistedQueueState | null {
  try {
    const raw = localStorage.getItem(QUEUE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedQueueState;
    if (!parsed || typeof parsed.savedAt !== 'number') {
      localStorage.removeItem(QUEUE_STATE_KEY);
      return null;
    }
    if (Date.now() - parsed.savedAt > QUEUE_TTL_MS) {
      localStorage.removeItem(QUEUE_STATE_KEY);
      return null;
    }
    const validQueue = Array.isArray(parsed.queue)
      ? parsed.queue.filter((n) => n && typeof n.id === 'string' && typeof n.username === 'string')
      : [];
    const validActive =
      parsed.activeNpc &&
      typeof parsed.activeNpc.id === 'string' &&
      parsed.activeNpc.status !== 'decided' &&
      parsed.activeNpc.status !== 'exited'
        ? parsed.activeNpc
        : null;
    if (!validActive && validQueue.length === 0) {
      return null;
    }
    return {
      savedAt: parsed.savedAt,
      activeNpc: validActive,
      queue: validQueue,
    };
  } catch {
    return null;
  }
}

export function clearActiveQueueState() {
  try {
    localStorage.removeItem(QUEUE_STATE_KEY);
  } catch {
    // Ignore
  }
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    return Array.isArray(parsed)
      ? parsed.filter((e) => e && typeof e.username === 'string').slice(0, 80)
      : [];
  } catch {
    return [];
  }
}

export function saveLeaderboard(entries: LeaderboardEntry[]) {
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries.slice(0, 80)));
  } catch {
    // Ignore
  }
}

export function loadReputation(): KingdomReputation {
  try {
    const raw = localStorage.getItem(REPUTATION_KEY);
    if (!raw) return { ...DEFAULT_REPUTATION };
    const parsed = JSON.parse(raw) as Partial<KingdomReputation>;
    return {
      security: Math.min(100, Math.max(0, Number(parsed.security ?? DEFAULT_REPUTATION.security))),
      trust: Math.min(100, Math.max(0, Number(parsed.trust ?? DEFAULT_REPUTATION.trust))),
    };
  } catch {
    return { ...DEFAULT_REPUTATION };
  }
}

export function saveReputation(rep: KingdomReputation) {
  try {
    localStorage.setItem(REPUTATION_KEY, JSON.stringify(rep));
  } catch {
    // Ignore
  }
}
