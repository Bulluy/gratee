import React, { useRef } from 'react';
import { Award, X, Copy, Check } from 'lucide-react';
import { EngineSnapshot } from '../game/types';
import { useFocusTrap } from './useFocusTrap';

interface SessionRecapModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: EngineSnapshot;
}

export const SessionRecapModal: React.FC<SessionRecapModalProps> = ({
  open,
  onClose,
  snapshot,
}) => {
  const [copied, setCopied] = React.useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(open, dialogRef, onClose);

  if (!open) return null;

  const { stats, sessionRecap, reputation } = snapshot;
  const totalDecided =
    stats.totalApproved + stats.totalRejected + stats.totalArrested;
  const approvePct =
    totalDecided > 0 ? Math.round((stats.totalApproved / totalDecided) * 100) : 0;
  const rejectPct =
    totalDecided > 0 ? Math.round((stats.totalRejected / totalDecided) * 100) : 0;
  const arrestPct =
    totalDecided > 0 ? Math.round((stats.totalArrested / totalDecided) * 100) : 0;

  const totalAiDecisions = sessionRecap.totalAiDecisions || 0;
  const fallbackPct =
    totalAiDecisions > 0
      ? Math.round((sessionRecap.fallbackDecisions / totalAiDecisions) * 100)
      : 0;
  const giftBribeCount = sessionRecap.giftBribeApprovals || 0;
  const giftVipCount = sessionRecap.giftVipApprovals || 0;
  const totalGiftLaneApprovals = giftBribeCount + giftVipCount;
  const totalGiftCoins = sessionRecap.giftLaneTotalCoins || 0;
  const giftModBlocked = sessionRecap.giftModerationBlockedCount || 0;

  const durationMin = Math.max(
    1,
    Math.round((Date.now() - sessionRecap.startedAt) / 60000),
  );

  const recapText = `🏰 REKAP SESI THE GATEKEEPER: TIKTOK LIVE 🏰
⏱️ Durasi: ${durationMin} menit
👥 Total Pengunjung: ${stats.totalVisitors}
✅ Diizinkan: ${stats.totalApproved} (${approvePct}%)
❌ Ditolak: ${stats.totalRejected} (${rejectPct}%)
🚨 Penjara: ${stats.totalArrested} (${arrestPct}%)
🤖 Diputuskan AI: ${totalAiDecisions} (Fallback: ${fallbackPct}%, Veto: ${sessionRecap.vetoDecisions})
🎁 Lewat Jalur Gift: ${totalGiftLaneApprovals} (Suap: ${giftBribeCount}, VIP: ${giftVipCount}, Total Koin: ${totalGiftCoins})
🚫 Gift Ditolak Moderasi: ${giftModBlocked}
🛡️ Upaya Manipulasi: ${sessionRecap.manipulationAttempts}
🛡️ Keamanan Kota: ${reputation.security}/100
👑 Kepercayaan Rakyat: ${reputation.trust}/100
${
  sessionRecap.mostControversialDecision
    ? `⚖️ Keputusan Paling Kontroversial: @${sessionRecap.mostControversialDecision.username} -> ${sessionRecap.mostControversialDecision.decision} (Keyakinan ${Math.round(sessionRecap.mostControversialDecision.confidence * 100)}%)`
    : ''
}
${
  sessionRecap.funniestVisitor
    ? `😂 Pengunjung Terunik: @${sessionRecap.funniestVisitor.username} ("${sessionRecap.funniestVisitor.comment}")`
    : ''
}
${
  sessionRecap.sneakiestCriminal
    ? `🦹 Penjahat Terlicin: @${sessionRecap.sneakiestCriminal.username} (${sessionRecap.sneakiestCriminal.reason})`
    : ''
}
`;

  const handleCopy = () => {
    void navigator.clipboard.writeText(recapText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recap-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg bg-[#141118] border border-[#e5a93c]/45 p-6 shadow-2xl text-[#f4ece0] space-y-5 outline-none"
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#e5a93c]" />
            <h2
              id="recap-title"
              className="text-lg font-bold text-[#e5a93c]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Rekap Sesi Siaran Langsung
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup rekap"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#c9bfb2] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-3 rounded-md bg-[#1d1923] border border-white/8">
            <div className="text-xs text-[#a89e92]">Total Pengunjung</div>
            <div className="text-lg font-bold text-white font-mono tabular-nums mt-1">
              {stats.totalVisitors}
            </div>
          </div>
          <div className="p-3 rounded-md bg-emerald-950/40 border border-emerald-500/30">
            <div className="text-xs text-emerald-200">Approve ({approvePct}%)</div>
            <div className="text-lg font-bold text-emerald-300 font-mono tabular-nums mt-1">
              {stats.totalApproved}
            </div>
          </div>
          <div className="p-3 rounded-md bg-amber-950/40 border border-amber-500/30">
            <div className="text-xs text-amber-200">Reject ({rejectPct}%)</div>
            <div className="text-lg font-bold text-amber-300 font-mono tabular-nums mt-1">
              {stats.totalRejected}
            </div>
          </div>
          <div className="p-3 rounded-md bg-red-950/40 border border-red-500/30">
            <div className="text-xs text-red-200">Penjara ({arrestPct}%)</div>
            <div className="text-lg font-bold text-red-300 font-mono tabular-nums mt-1">
              {stats.totalArrested}
            </div>
          </div>
        </div>

        {/* Separated AI vs Jalur Gift Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-md bg-[#1d1923] border border-sky-500/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-200">Diputuskan AI</span>
              <span className="font-bold text-white font-mono tabular-nums text-base">
                {totalAiDecisions}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#c9bfb2]">
              <span>Fallback: {fallbackPct}%</span>
              <span>Veto: {sessionRecap.vetoDecisions}</span>
              <span>Manipulasi: {sessionRecap.manipulationAttempts}</span>
            </div>
          </div>

          <div className="p-3 rounded-md bg-[#1d1923] border border-[#e5a93c]/35 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#e5a93c]">Lewat Jalur Gift</span>
              <span className="font-bold text-[#f3cf7a] font-mono tabular-nums text-base">
                {totalGiftLaneApprovals}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#c9bfb2]">
              <span>Suap: {giftBribeCount}</span>
              <span>VIP: {giftVipCount}</span>
              <span className="font-mono text-[#e5a93c]">{totalGiftCoins} koin</span>
            </div>
            <div className="text-xs text-red-300">
              Ditolak Moderasi: <span className="font-mono font-bold">{giftModBlocked}</span>
            </div>
          </div>
        </div>

        {/* Reputation Meters */}
        <div className="space-y-2.5 p-3.5 rounded-md bg-[#1a1521] border border-white/10">
          <div className="text-xs font-semibold text-[#e5a93c]">
            Status Kerajaan Akhir Sesi
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <div className="flex justify-between text-[#c9bfb2] mb-1">
                <span>Keamanan Kota</span>
                <span className="font-mono font-bold text-white">
                  {reputation.security}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#241e2c] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${reputation.security}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[#c9bfb2] mb-1">
                <span>Kepercayaan Rakyat</span>
                <span className="font-mono font-bold text-white">
                  {reputation.trust}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#241e2c] overflow-hidden">
                <div
                  className="h-full bg-[#e5a93c] transition-all duration-300"
                  style={{ width: `${reputation.trust}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Highlights */}
        {(sessionRecap.mostControversialDecision ||
          sessionRecap.funniestVisitor ||
          sessionRecap.sneakiestCriminal) && (
          <div className="space-y-2 text-xs text-[#d4cbbd]">
            {sessionRecap.mostControversialDecision && (
              <div className="p-2.5 rounded bg-amber-950/35 border border-amber-500/35 text-amber-100">
                <span className="font-semibold text-amber-300">
                  Keputusan Paling Kontroversial:
                </span>{' '}
                @{sessionRecap.mostControversialDecision.username} →{' '}
                <strong className="font-mono">
                  {sessionRecap.mostControversialDecision.decision}
                </strong>{' '}
                (Keyakinan{' '}
                {Math.round(sessionRecap.mostControversialDecision.confidence * 100)}%) — “
                {sessionRecap.mostControversialDecision.reason}”
              </div>
            )}
            {sessionRecap.funniestVisitor && (
              <div className="p-2.5 rounded bg-[#1d1923] border border-white/8">
                <span className="font-semibold text-[#e5a93c]">Pengunjung Terunik:</span>{' '}
                @{sessionRecap.funniestVisitor.username} — &ldquo;
                {sessionRecap.funniestVisitor.comment}&rdquo;
              </div>
            )}
            {sessionRecap.sneakiestCriminal && (
              <div className="p-2.5 rounded bg-red-950/40 border border-red-700/40 text-red-200">
                <span className="font-semibold text-red-300">Penjahat Terlicin:</span>{' '}
                @{sessionRecap.sneakiestCriminal.username} ({sessionRecap.sneakiestCriminal.reason})
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-4 py-2 rounded-md bg-[#231e2b] border border-white/15 text-xs font-semibold text-[#f4ece0] hover:bg-[#312a3b] transition-colors flex items-center gap-2"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Berhasil Disalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[#e5a93c]" />
                <span>Salin Ringkasan Sesi</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-md bg-[#e5a93c] text-[#141118] text-xs font-semibold hover:bg-[#f0bd5e] transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
