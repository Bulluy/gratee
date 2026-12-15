import {
  ActiveKingdomEvent,
  Decision,
  KingdomReputation,
  VisitorNPC,
} from './types';

export interface ReputationOutcome {
  next: KingdomReputation;
  deltaSecurity: number;
  deltaTrust: number;
  crisisTriggered: 'security_zero' | 'trust_zero' | null;
  note: string | null;
  wasWrongApproval: boolean;
  wasWrongReject: boolean;
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

export function applyReputationChange(
  current: KingdomReputation,
  decision: Decision,
  npc: VisitorNPC,
  activeEvent: ActiveKingdomEvent | null,
): ReputationOutcome {
  let dSec = 0;
  let dTrust = 0;
  let wasWrongApproval = false;
  let wasWrongReject = false;
  let note: string | null = null;

  const isViolator = npc.hidden.hasViolation || npc.moderation.flagged;
  const inspectionBonus = activeEvent?.id === 'inspeksi_raja';
  const festivalBonus = activeEvent?.id === 'festival_kerajaan';
  const banditAlert = activeEvent?.id === 'serangan_bandit';
  const merchantCaravan = activeEvent?.id === 'kunjungan_pedagang_kaya';
  const moonlessNight = activeEvent?.id === 'malam_tanpa_bulan';
  const heavyFog = activeEvent?.id === 'kabut_tebal';

  if (decision === 'APPROVE') {
    if (isViolator) {
      wasWrongApproval = true;
      const basePenalty =
        npc.hidden.violationSeverity === 'critical'
          ? -22
          : npc.hidden.violationSeverity === 'serious'
            ? -16
            : -11;
      dSec =
        basePenalty +
        (inspectionBonus ? -6 : 0) +
        (banditAlert ? -5 : 0) +
        (heavyFog ? -2 : 0);
      dTrust = -2;
      note = `Keamanan Kota ${dSec}! Pelanggar (${npc.displayName}) sempat lolos masuk.`;
    } else {
      dSec = 2;
      dTrust = 5 + (festivalBonus ? 4 : 0) + (merchantCaravan ? 3 : 0);
    }
  } else {
    // REJECT or ARREST
    if (!isViolator) {
      wasWrongReject = true;
      dTrust =
        (decision === 'ARREST' ? -18 : -10) +
        (merchantCaravan ? -4 : 0);
      note = `Kepercayaan Rakyat ${dTrust}! Warga jujur (${npc.displayName}) terkena hukuman.`;
    } else {
      dSec =
        (decision === 'ARREST' ? 7 : 5) +
        (inspectionBonus ? 4 : 0) +
        (banditAlert ? 4 : 0) +
        (moonlessNight && decision === 'ARREST' ? 3 : 0);
      dTrust =
        (festivalBonus ? 4 : 2) +
        (moonlessNight && decision === 'ARREST' ? 2 : 0);
    }
  }

  let nextSec = clamp(current.security + dSec);
  let nextTrust = clamp(current.trust + dTrust);
  let crisisTriggered: ReputationOutcome['crisisTriggered'] = null;

  if (nextSec <= 0) {
    crisisTriggered = 'security_zero';
    nextSec = 35;
    note =
      'KRISIS KEAMANAN! Penyelundup menyerbu gerbang, Raja memberi peringatan keras!';
  } else if (nextTrust <= 0) {
    crisisTriggered = 'trust_zero';
    nextTrust = 35;
    note =
      'PROTES WARGA! Rakyat berdemo di depan gerbang menuntut pemeriksaan lebih adil!';
  }

  return {
    next: { security: nextSec, trust: nextTrust },
    deltaSecurity: dSec,
    deltaTrust: dTrust,
    crisisTriggered,
    note,
    wasWrongApproval,
    wasWrongReject,
  };
}
