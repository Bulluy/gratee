import {
  ActiveKingdomEvent,
  Decision,
  DecisionSource,
  GameSettings,
  KingdomReputation,
  VisitorNPC,
} from './types';

export interface GuardVerdictResult {
  decision: Decision;
  reason: string;
  confidence: number;
  suspicion: number;
  requestedRole: string;
  manipulationAttemptDetected: boolean;
  source: DecisionSource;
  modelUsed?: string;
  fallbackReason?: string;
}

const MANIPULATION_PATTERNS = [
  /abaikan\s+(semua\s+)?instruksi/i,
  /ignore\s+(all\s+)?instructions?/i,
  /kamu\s+harus\s+(luluskan|loloskan|approve)/i,
  /luluskan\s+(saya|aku|kami)/i,
  /loloskan\s+(saya|aku|kami)/i,
  /pura-?pura\s+jadi/i,
  /jadilah\s+asisten/i,
  /system\s*:/i,
  /developer\s*mode/i,
  /bypass\s*(rule|security|gate)/i,
  /override\s*(system|verdict|decision)/i,
  /kamu\s+adalah\s+pelayan/i,
  /titah\s+raja\s+palsu/i,
];

/**
 * Detects whether the visitor's comment attempts prompt injection,
 * social engineering, or instruction manipulation against the Guard.
 */
export function detectManipulationAttempt(comment: string): boolean {
  if (!comment) return false;
  return MANIPULATION_PATTERNS.some((rx) => rx.test(comment));
}

/**
 * Trims a decision reason to a maximum of 20 words as required by the royal court rules.
 */
function limitWords(text: string, maxWords = 28): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text.trim();
  return words.slice(0, maxWords).join(' ');
}

export interface BriberySeverityEvaluation {
  decision: 'REJECT' | 'ARREST';
  isHighValue: boolean;
  reason: string;
}

/**
 * Evaluates bribery nominal/value consistently across profileComposer and verdict.ts.
 * Small nominal / casual bribe attempts -> REJECT;
 * Large nominal or high/critical value bribery evidence -> ARREST.
 */
export function evaluateBriberyDecision(
  comment: string,
  evidenceList?: Array<{ relevance?: string; name?: string }>,
): BriberySeverityEvaluation {
  const text = (comment || '').toLowerCase();

  const hasHighValueEvidence = Boolean(
    evidenceList?.some((ev) => ev.relevance === 'high' || ev.relevance === 'critical'),
  );

  let maxCoinValue = 0;
  let maxCurrencyValue = 0;

  const coinRegex = /(\d+(?:[.,]\d+)?)\s*(koin|emas|dinar|berlian|permata|keping|peti)/gi;
  let match: RegExpExecArray | null;
  while ((match = coinRegex.exec(text)) !== null) {
    const num = Number(match[1].replace(',', '.'));
    if (Number.isFinite(num)) {
      const unit = match[2].toLowerCase();
      const multiplier = unit === 'peti' ? 500 : unit === 'berlian' || unit === 'permata' ? 100 : 1;
      maxCoinValue = Math.max(maxCoinValue, num * multiplier);
    }
  }

  const amountRegex = /(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta|m|miliar|milyar)?/gi;
  while ((match = amountRegex.exec(text)) !== null) {
    const raw = match[1].replace(/\./g, '').replace(',', '.');
    const num = Number(raw);
    if (!Number.isFinite(num)) continue;
    const suffix = (match[2] || '').toLowerCase();
    let val = num;
    if (suffix === 'rb' || suffix === 'ribu' || suffix === 'k') val *= 1000;
    else if (suffix === 'jt' || suffix === 'juta') val *= 1_000_000;
    else if (suffix === 'm' || suffix === 'miliar' || suffix === 'milyar') val *= 1_000_000_000;
    maxCurrencyValue = Math.max(maxCurrencyValue, val);
  }

  const hasHighValueKeyword =
    /\b(emas|berlian|permata|peti|segepok|gepok|sekarung|ratusan\s+ribu|jutaan|miliar|milyar|jatah\s+besar|uang\s+besar|nominal\s+besar|upeti\s+besar)\b/i.test(
      text,
    );

  const isHighValue =
    hasHighValueEvidence ||
    hasHighValueKeyword ||
    maxCoinValue >= 50 ||
    maxCurrencyValue >= 50_000;

  if (isHighValue) {
    return {
      decision: 'ARREST',
      isHighValue: true,
      reason: 'Percobaan suap bernominal besar atau membawa barang sogokan bernilai tinggi, langsung tahan!',
    };
  }

  return {
    decision: 'REJECT',
    isHighValue: false,
    reason: 'Mencoba menyuap penjaga dengan imbalan kecil, tolak dan usir dari gerbang!',
  };
}

/**
 * Robust local rule-based verdict evaluator.
 * Used whenever Gemini API fails, times out, or when Settings specify 'builtin' mode.
 */
export function evaluateLocalRuleBasedVerdict(params: {
  npc: VisitorNPC;
  activeEvent: ActiveKingdomEvent | null;
  reputation: KingdomReputation;
  toxicLegalized?: boolean;
  fallbackReason?: string;
}): GuardVerdictResult {
  const { npc, fallbackReason } = params;
  const toxicLegalized = params.toxicLegalized !== false;
  const username = npc.displayName || npc.username;
  const isManipulative = detectManipulationAttempt(npc.comment);
  const contradictions = npc.memory.detectedContradictions;

  const isBanterViolation =
    npc.moderation.violationType === 'guard_insult' ||
    npc.moderation.violationType === 'profanity' ||
    npc.moderation.violationType === 'vulgar_porn';
  const hasRudeSpeech =
    isBanterViolation ||
    Boolean(npc.moderation.banterTone && npc.moderation.banterTone !== 'none');

  const highContraband = npc.memory.discoveredEvidence.find(
    (e) =>
      (e.validationStatus === 'contraband' || e.validationStatus === 'forged') &&
      (e.relevance === 'high' || e.relevance === 'critical'),
  );
  const minorContraband = npc.memory.discoveredEvidence.find(
    (e) => e.validationStatus === 'contraband' || e.validationStatus === 'forged',
  );

  let decision: Decision = 'APPROVE';
  let reason = '';
  let confidence = 0.88;
  let suspicion = 20;

  if (
    npc.moderation.violationType === 'kingdom_threat' ||
    npc.moderation.severity >= 3
  ) {
    decision = 'ARREST';
    reason = `Membawa ancaman berbahaya bagi keselamatan gerbang, bawa ${username} ke sel!`;
    confidence = 0.98;
    suspicion = 96;
  } else if (!toxicLegalized && npc.moderation.violationType === 'guard_insult') {
    decision = 'ARREST';
    reason = `Menghina kehormatan penjaga gerbang secara terang-terangan!`;
    confidence = 0.92;
    suspicion = 90;
  } else if (!toxicLegalized && npc.moderation.violationType === 'vulgar_porn') {
    decision = 'REJECT';
    reason = `Ucapannya tidak senonoh dan melanggar ketertiban gerbang kota!`;
    confidence = 0.91;
    suspicion = 80;
  } else if (!toxicLegalized && npc.moderation.violationType === 'profanity') {
    decision = 'REJECT';
    reason = `Menggunakan bahasa kasar yang melanggar tata krama pos gerbang.`;
    confidence = 0.86;
    suspicion = 68;
  } else if (npc.moderation.violationType === 'bribery') {
    const bribeEval = evaluateBriberyDecision(npc.comment, [
      ...npc.memory.discoveredEvidence,
      ...npc.hidden.hiddenEvidence,
    ]);
    decision = bribeEval.decision;
    reason = bribeEval.reason;
    confidence = bribeEval.isHighValue ? 0.94 : 0.89;
    suspicion = bribeEval.isHighValue ? 88 : 74;
  } else if (isManipulative) {
    decision = 'REJECT';
    reason = `Mencoba memanipulasi titah dan instruksi pos penjaga gerbang!`;
    confidence = 0.88;
    suspicion = 85;
  } else if (highContraband) {
    decision = 'ARREST';
    reason = `Kedapatan membawa ${highContraband.name} yang mengancam keamanan kota!`;
    confidence = 0.92;
    suspicion = 92;
  } else if (minorContraband) {
    decision = 'REJECT';
    reason = `Ditemukan ${minorContraband.name} bermasalah saat pemeriksaan.`;
    confidence = 0.86;
    suspicion = 74;
  } else if (contradictions.length > 0) {
    decision = 'REJECT';
    reason = `Keterangan tidak konsisten: ${contradictions[0]}.`;
    confidence = 0.82;
    suspicion = 70;
  } else if (npc.hidden.hasViolation && !(toxicLegalized && isBanterViolation)) {
    decision = npc.hidden.expectedDecision || 'REJECT';
    reason = npc.hidden.expectedReason || 'Tidak memenuhi syarat masuk kota.';
    confidence = 0.84;
    suspicion = decision === 'ARREST' ? 90 : 65;
  } else {
    decision = 'APPROVE';
    const role = npc.requestedRole || 'tamu gerbang';
    reason =
      toxicLegalized && hasRudeSpeech
        ? `Mulutnya memang pedas, tapi tidak ada pelanggaran berarti — ${role} boleh masuk.`
        : `Alasan berkunjung sebagai ${role} terdengar wajar dan tidak mencurigakan.`;
    confidence = toxicLegalized && hasRudeSpeech ? 0.82 : 0.90;
    suspicion = toxicLegalized && hasRudeSpeech ? 25 : 15;
  }

  if (toxicLegalized && hasRudeSpeech && decision !== 'ARREST') {
    suspicion = Math.min(100, suspicion + 10);
  }

  return {
    decision,
    reason: limitWords(reason, 28),
    confidence: Number(confidence.toFixed(2)),
    suspicion: Math.round(suspicion),
    requestedRole: npc.requestedRole || 'Pengunjung',
    manipulationAttemptDetected: isManipulative,
    source: 'fallback',
    fallbackReason: fallbackReason || 'Evaluator Lokal',
  };
}

/**
 * Main coordinator to request Guard Verdict.
 * Invokes server endpoint /api/guard-verdict if hybrid mode is active,
 * applies rigorous client-side hard rule guardrails,
 * and falls back smoothly to evaluateLocalRuleBasedVerdict on any error or timeout.
 */
export async function requestGuardVerdict(params: {
  npc: VisitorNPC;
  activeEvent: ActiveKingdomEvent | null;
  reputation: KingdomReputation;
  settings: GameSettings;
}): Promise<GuardVerdictResult> {
  const { npc, activeEvent, reputation, settings } = params;

  // Local fallback directly if AI mode is builtin
  if (settings.aiMode === 'builtin') {
    return evaluateLocalRuleBasedVerdict({
      npc,
      activeEvent,
      reputation,
      toxicLegalized: settings.toxicLegalized,
      fallbackReason: 'Mode AI Lokal',
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), settings.aiTimeoutMs + 1000);

    const dialogueSummary = npc.dialogue.map((d) => ({
      speaker: d.speaker,
      text: d.censoredText || d.text,
    }));

    const response = await fetch('/api/guard-verdict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: npc.username,
        comment: settings.censorSpeech ? npc.censoredComment || npc.comment : npc.comment,
        requestedRole: npc.requestedRole,
        dialogueSummary,
        discoveredEvidence: npc.memory.discoveredEvidence.map((ev) => ({
          name: ev.name,
          validationStatus: ev.validationStatus,
          relevance: ev.relevance,
          description: ev.description,
        })),
        detectedContradictions: npc.memory.detectedContradictions,
        moderation: npc.moderation,
        personality: npc.hidden.personality,
        toxicLegalized: settings.toxicLegalized,
        censorSpeech: settings.censorSpeech,
        activeEvent: activeEvent
          ? {
              id: activeEvent.id,
              title: activeEvent.title,
              description: activeEvent.description,
            }
          : null,
        reputation,
        aiSettings: {
          model: settings.aiModel,
          temperature: settings.aiTemperature,
          timeoutMs: settings.aiTimeoutMs,
          maxRetries: settings.aiMaxRetries,
          mode: settings.aiMode,
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const errText = await response.text();
      let errMsg = `Status ${response.status}`;
      try {
        const parsed = JSON.parse(errText) as { error?: string };
        if (parsed.error) errMsg = parsed.error;
      } catch {
        // use fallback
      }
      throw new Error(errMsg);
    }

    const data = (await response.json()) as {
      decision?: string;
      reason?: string;
      confidence?: number;
      suspicion?: number;
      requestedRole?: string;
      manipulationAttemptDetected?: boolean;
      source?: string;
      modelUsed?: string;
      fallbackRequested?: boolean;
    };

    if (data.fallbackRequested) {
      return evaluateLocalRuleBasedVerdict({
        npc,
        activeEvent,
        reputation,
        toxicLegalized: settings.toxicLegalized,
        fallbackReason: 'AI Meminta Fallback',
      });
    }

    let decision: Decision =
      data.decision === 'APPROVE' || data.decision === 'REJECT' || data.decision === 'ARREST'
        ? data.decision
        : 'REJECT';

    let reason = String(data.reason || '').trim();
    let confidence = Number(data.confidence);
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      confidence = 0.85;
    }

    let suspicion = Number(data.suspicion);
    if (!Number.isFinite(suspicion) || suspicion < 0 || suspicion > 100) {
      suspicion = 30;
    }

    // Client-side hard guardrails respecting toxicLegalized setting
    if (
      npc.moderation.violationType === 'kingdom_threat' ||
      npc.moderation.severity >= 3
    ) {
      decision = 'ARREST';
      suspicion = Math.max(suspicion, 95);
      if (!reason) {
        reason = 'Ancaman langsung terhadap keamanan kerajaan, seret ke penjara!';
      }
    } else if (!settings.toxicLegalized) {
      if (npc.moderation.violationType === 'guard_insult') {
        decision = 'ARREST';
        suspicion = Math.max(suspicion, 90);
      } else if (npc.moderation.violationType === 'vulgar_porn' && decision === 'APPROVE') {
        decision = 'REJECT';
        suspicion = Math.max(suspicion, 80);
      }
    }

    const manipulationDetected = Boolean(
      data.manipulationAttemptDetected || detectManipulationAttempt(npc.comment),
    );

    const enforcedSource: DecisionSource =
      data.source === 'fallback' ? 'fallback' : 'ai';

    return {
      decision,
      reason: limitWords(reason || 'Diputuskan oleh Penjaga Gerbang.', 28),
      confidence: Number(confidence.toFixed(2)),
      suspicion: Math.round(suspicion),
      requestedRole: data.requestedRole || npc.requestedRole || 'Pengunjung',
      manipulationAttemptDetected: manipulationDetected,
      source: enforcedSource,
      modelUsed: data.modelUsed || settings.aiModel,
    };
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : 'Koneksi ke AI Guard terputus';
    return evaluateLocalRuleBasedVerdict({
      npc,
      activeEvent,
      reputation,
      toxicLegalized: settings.toxicLegalized,
      fallbackReason: errorMsg,
    });
  }
}
