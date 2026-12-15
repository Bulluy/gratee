export type Decision = 'APPROVE' | 'REJECT' | 'ARREST';

export type GuardAnimState =
  | 'idle'
  | 'talking'
  | 'questioning'
  | 'pointing'
  | 'approving'
  | 'rejecting'
  | 'arresting'
  | 'angry';

export type NPCAnimState =
  | 'idle'
  | 'walking'
  | 'talking'
  | 'nervous'
  | 'angry'
  | 'happy'
  | 'rejected'
  | 'arrested'
  | 'entering_city'
  | 'imprisoned';

export type ViolationType =
  | 'none'
  | 'profanity'
  | 'vulgar_porn'
  | 'guard_insult'
  | 'kingdom_threat'
  | 'bribery';

export type ModerationStrictness = 'relaxed' | 'standard' | 'strict';

export interface ModerationResult {
  flagged: boolean;
  violationType: ViolationType;
  banterTone?: 'none' | 'profanity' | 'insult' | 'vulgar';
  severity: number; // 0 to 3
  matchedTerms: string[];
  censoredText: string;
  originalText: string;
  reason: string;
  needsClarification: boolean;
  recommendedAction: 'continue' | 'REJECT' | 'ARREST';
}

export interface EvidenceItem {
  id: string;
  name: string;
  description: string;
  relevance: 'low' | 'medium' | 'high' | 'critical';
  linkedNpcId: string;
  validationStatus: 'unverified' | 'verified' | 'forged' | 'contraband' | 'benign';
  discoveredAt?: number;
  category:
    | 'dokumen'
    | 'barang_selundupan'
    | 'surat_rahasia'
    | 'barang_curian'
    | 'catatan_kriminal'
    | 'barang_terlarang'
    | 'ancaman_kerajaan'
    | 'barang_sah';
}

export interface DialogueEntry {
  id: string;
  speaker: 'GUARD' | 'NPC' | 'SYSTEM';
  text: string;
  censoredText?: string;
  timestamp: number;
  topic?: string;
  flagged?: boolean;
}

export interface GuardMemory {
  askedTopics: string[];
  npcAnswers: { topic: string; text: string }[];
  knownFacts: string[];
  inspectedItems: string[];
  discoveredEvidence: EvidenceItem[];
  detectedContradictions: string[];
  interimConclusion: string;
  insultCount: number;
}

export interface HiddenIdentityProfile {
  /** Strictly hidden until revealed by interrogation/evidence; never shown as a class tag */
  requestedRole?: string;
  trueOrigin: string;
  truePurpose: string;
  secretNote: string;
  hasViolation: boolean;
  violationSeverity: 'none' | 'minor' | 'serious' | 'critical';
  personality:
    | 'sopan'
    | 'gugup'
    | 'pendiam'
    | 'sombong'
    | 'cerewet'
    | 'tegas'
    | 'kasar'
    | 'misterius';
  bagItems: string[];
  hiddenEvidence: Omit<EvidenceItem, 'linkedNpcId' | 'discoveredAt'>[];
  contradiction?: {
    topicA: string;
    claimA: string;
    topicB: string;
    claimB: string;
    summary: string;
  };
  responseScripts: {
    greeting: string;
    purpose: string;
    origin: string;
    baggage: string;
    documents: string;
    followUp: string;
    confrontation: string;
  };
  expectedDecision: Decision;
  expectedReason: string;
}

export interface NPCAppearance {
  cloakColor: string;
  tunicColor: string;
  skinColor: string;
  hairColor: string;
  accentColor: string;
  hatStyle: 'none' | 'hood' | 'cap' | 'brim';
  heightScale: number;
  avatarFallbackBg: string;
}

export interface GiftLaneInfo {
  laneType: 'suap' | 'vip';
  label: 'Jalur Gift (suap)' | 'Jalur Gift (VIP)';
  giftName: string;
  coins: number;
  gifter: string;
  pending?: boolean;
  blockedByModeration?: boolean;
  moderationNote?: string;
}

export interface VisitorNPC {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  comment: string;
  censoredComment: string;
  source: 'tiktok' | 'demo' | 'manual' | 'auto_sim';
  requestedRole?: string;
  suspicion: number; // 0..100
  scenarioId?: string;
  scenarioLabel?: string;
  arrivedAt: number;
  moderation: ModerationResult;
  hidden: HiddenIdentityProfile;
  appearance: NPCAppearance;
  status: 'queued' | 'approaching' | 'interrogating' | 'decided' | 'exited' | 'imprisoned';
  decision?: Decision;
  decisionReason?: string;
  giftLane?: GiftLaneInfo;
  memory: GuardMemory;
  dialogue: DialogueEntry[];
}

export interface PrisonerRecord {
  id: string;
  npcId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  appearance: NPCAppearance;
  reason: string;
  evidenceSummary: string;
  cellIndex: number; // 0..3
  arrestedAt: number;
  sentenceSeconds: number;
  remainingSeconds: number;
  released: boolean;
}

export interface GameStats {
  totalVisitors: number;
  totalApproved: number;
  totalRejected: number;
  totalArrested: number;
  totalCommentsReceived: number;
  totalCommentsFiltered: number;
  totalLanguageViolations: number;
  totalDuplicatesBlocked: number;
  totalNpcsCreated: number;
}

export interface LeaderboardEntry {
  username: string;
  approvals: number;
  arrests: number;
  giftCoins: number;
}

export interface KingdomReputation {
  security: number; // 0..100
  trust: number; // 0..100
}

export type KingdomEventId =
  | 'inspeksi_raja'
  | 'kabut_tebal'
  | 'festival_kerajaan'
  | 'serangan_bandit'
  | 'kunjungan_pedagang_kaya'
  | 'malam_tanpa_bulan';

export interface ActiveKingdomEvent {
  id: KingdomEventId;
  title: string;
  description: string;
  remainingVisitors: number;
}

export interface ControversialDecision {
  username: string;
  decision: Decision;
  reason: string;
  confidence: number;
  source: DecisionSource;
}

export interface SessionRecap {
  startedAt: number;
  funniestVisitor: { username: string; comment: string; scenarioTitle?: string } | null;
  sneakiestCriminal: { username: string; reason: string } | null;
  wrongApprovals: number;
  wrongRejects: number;
  totalAiDecisions: number;
  fallbackDecisions: number;
  vetoDecisions: number;
  giftBribeApprovals: number;
  giftVipApprovals: number;
  giftLaneTotalCoins: number;
  giftModerationBlockedCount: number;
  manipulationAttempts: number;
  mostControversialDecision: ControversialDecision | null;
}

export type TimeOfDay = 'day' | 'dusk' | 'night';
export type CameraPreset = 'gate' | 'guard' | 'prison' | 'overview';
export type GraphicsQuality = 'high' | 'medium' | 'low';
export type DecisionMode = 'ai_full' | 'ai_veto' | 'manual';
export type DecisionSource = 'ai' | 'fallback' | 'veto' | 'manual' | 'gift_bribe' | 'gift_vip';

export interface DecisionHistoryItem {
  id: string;
  timestamp: number;
  username: string;
  displayName: string;
  avatarUrl?: string;
  avatarFallbackBg: string;
  requestedRole: string;
  comment: string;
  decision: Decision;
  reason: string;
  confidence: number;
  suspicion: number;
  source: DecisionSource;
  giftName?: string;
  giftCoins?: number;
  gifterName?: string;
  giftModerationNote?: string;
  scenarioId?: string;
  scenarioTitle?: string;
  expectedOutcome?: Decision;
  isMatchScenario?: boolean;
}

export type GuardMood = 'friendly' | 'suspicious' | 'annoyed' | 'furious' | 'triumphant';
export type ObsCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type DialoguePosition = 'bawah' | 'zona_aman' | 'atas';
export type DialogueSize = 'kecil' | 'sedang' | 'besar';

export interface GameSettings {
  audioEnabled: boolean;
  ttsEnabled: boolean;
  voiceTtsProvider: 'gemini' | 'browser';
  sfxVolume: number; // 0..1
  ambientVolume: number; // 0..1
  guardVoiceVolume: number; // 0..1
  npcVoiceVolume: number; // 0..1
  graphicsQuality: GraphicsQuality;
  timeOfDay: TimeOfDay;
  decisionMode: DecisionMode;
  verdictDeliberationMs: number;
  maxActiveQueue: number;
  interrogationPaceMs: number;
  autoAdvance: boolean;
  moderationEnabled: boolean;
  moderationStrictness: ModerationStrictness;
  censorSpeech: boolean;
  toxicLegalized: boolean;
  customBlockedWords: string[];
  allowedExceptions: string[];
  wsUrl: string;
  aiMode: 'builtin' | 'hybrid';
  aiModel: string;
  aiTemperature: number;
  aiTimeoutMs: number;
  aiMaxRetries: number;
  obsMode: boolean;
  obsCorner: ObsCorner;
  obsShowQueue: boolean;
  obsShowPosition: boolean;
  obsShowCounts: boolean;
  obsShowEvents: boolean;
  largeTextMode: boolean;
  portraitMode: boolean;
  autoHideMenu: boolean;
  dialoguePosition: DialoguePosition;
  dialogueSize: DialogueSize;
  safeZoneBottomPct: number;
  safeZoneTopPct: number;
  safeZoneRightPct: number;
  showSafeZoneGuide: boolean;
  compactLeaderboard: boolean;
  onboardingDismissed: boolean;
  liveGiftInteractions: boolean;
  giftEntryEnabled: boolean;
  giftBypassModeration: boolean;
  maxGiftLanePer10Min: number;
  liveFollowWelcome: boolean;
  liveLikeCheer: boolean;
  vipGiftThreshold: number;
  bailGiftThreshold: number;
  showLeaderboard: boolean;
  showPermitCard: boolean;
}

export type LiveConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'demo';

export interface EngineSnapshot {
  activeNpc: VisitorNPC | null;
  queue: VisitorNPC[];
  prisoners: PrisonerRecord[];
  prisonCapacity: number;
  stats: GameStats;
  leaderboard: LeaderboardEntry[];
  reputation: KingdomReputation;
  activeEvent: ActiveKingdomEvent | null;
  canInspectMore: boolean;
  sessionRecap: SessionRecap;
  decisionHistory: DecisionHistoryItem[];
  currentSpeaker: 'GUARD' | 'NPC' | 'SYSTEM' | null;
  currentLine: string;
  currentSubLine: string;
  interrogationPhase: string;
  awaitingDecision: boolean;
  autoDecisionRemainingMs: number | null;
  autoDecisionTotalMs: number | null;
  vetoCountdownRemainingMs: number | null;
  vetoCountdownTotalMs: number | null;
  pendingAiVerdict: {
    decision: Decision;
    reason: string;
    confidence: number;
    suspicion: number;
    source: DecisionSource;
  } | null;
  guardMood: GuardMood;
  verdictBanner: {
    decision: Decision;
    username: string;
    reason: string;
    key: number;
  } | null;
  decisionToast: {
    key: number;
    decision: Decision;
    username: string;
    reason: string;
  } | null;
  liveState: LiveConnectionState;
  reconnectAttempt: number;
  liveError: string | null;
  aiStatus: 'siap' | 'menganalisis' | 'fallback';
  aiStatusDetail: string;
  lowFpsWarning: GraphicsQuality | null;
  activeNotice: string | null;
  obsEventToast: string | null;
}

export interface ScreenProjection {
  visible: boolean;
  x: number;
  y: number;
  username: string;
  avatarUrl?: string;
  avatarFallbackBg: string;
  statusText: string;
}

export interface DemoScenario {
  id: string;
  number: number;
  title: string;
  shortDesc: string;
  username: string;
  comment: string;
  expectedOutcome: Decision;
  buildHidden: () => HiddenIdentityProfile;
}
