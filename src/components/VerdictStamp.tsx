import React from 'react';
import { Decision } from '../game/types';

interface VerdictStampProps {
  banner: {
    decision: Decision;
    username: string;
    reason: string;
    key: number;
  } | null;
  dialogueAtTop?: boolean;
  safeMode?: boolean;
}

const MedievalCrestIcon: React.FC<{ decision: Decision }> = ({ decision }) => {
  if (decision === 'APPROVE') {
    // Royal Crown & Laurel Wax Seal
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow">
        <circle cx="32" cy="32" r="28" fill="#14532d" stroke="#e5a93c" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="23" fill="none" stroke="#86efac" strokeWidth="1" strokeDasharray="3 2" opacity="0.65" />
        <path
          d="M17 41 L19 24 L26 31 L32 19 L38 31 L45 24 L47 41 Z"
          fill="#f2c14e"
          stroke="#fef3c7"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="17" y="42" width="30" height="4" rx="1.5" fill="#e5a93c" />
      </svg>
    );
  }
  if (decision === 'REJECT') {
    // Crossed Halberds / Shield Wax Seal
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow">
        <circle cx="32" cy="32" r="28" fill="#7c2d12" stroke="#fb923c" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="23" fill="none" stroke="#fdba74" strokeWidth="1" strokeDasharray="3 2" opacity="0.65" />
        <path
          d="M21 21 L43 43 M43 21 L21 43"
          stroke="#fed7aa"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M32 15 L45 21 V32 C45 40 39 46 32 49 C25 46 19 40 19 32 V21 Z"
          fill="none"
          stroke="#fb923c"
          strokeWidth="2"
        />
      </svg>
    );
  }
  // Iron Prison Bars & Chains Wax Seal
  return (
    <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow">
      <circle cx="32" cy="32" r="28" fill="#7f1d1d" stroke="#f87171" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="23" fill="none" stroke="#fca5a5" strokeWidth="1" strokeDasharray="3 2" opacity="0.65" />
      <rect x="18" y="18" width="28" height="28" rx="3" fill="none" stroke="#fecaca" strokeWidth="2.2" />
      <line x1="25" y1="18" x2="25" y2="46" stroke="#fecaca" strokeWidth="2.4" />
      <line x1="32" y1="18" x2="32" y2="46" stroke="#fecaca" strokeWidth="2.4" />
      <line x1="39" y1="18" x2="39" y2="46" stroke="#fecaca" strokeWidth="2.4" />
      <line x1="18" y1="28" x2="46" y2="28" stroke="#f87171" strokeWidth="2" />
      <line x1="18" y1="37" x2="46" y2="37" stroke="#f87171" strokeWidth="2" />
    </svg>
  );
};

export const VerdictStamp: React.FC<VerdictStampProps> = ({
  banner,
  dialogueAtTop = false,
  safeMode = false,
}) => {
  if (!banner) return null;

  const isApprove = banner.decision === 'APPROVE';
  const isReject = banner.decision === 'REJECT';

  const subtitle = isApprove
    ? 'TITAH KERAJAAN · DIIZINKAN MASUK'
    : isReject
      ? 'PERINTAH GERBANG · USIR KELUAR'
      : 'SURAT TANGKAP · MASUK PENJARA';

  const label = isApprove ? 'APPROVED' : isReject ? 'REJECTED' : 'ARRESTED';

  const theme = isApprove
    ? {
        border: 'border-[#4ade80]',
        innerBorder: 'border-[#e5a93c]/60',
        titleText: 'text-[#86efac]',
        subText: 'text-[#fde68a]',
        bg: 'rgba(16, 58, 34, 0.92)',
        shockRing: 'border-[#4ade80]/70',
        glow: '0 0 42px rgba(74, 222, 128, 0.35), 0 18px 40px rgba(0,0,0,0.65)',
      }
    : isReject
      ? {
          border: 'border-[#fb923c]',
          innerBorder: 'border-[#fbbf24]/60',
          titleText: 'text-[#fdba74]',
          subText: 'text-[#fed7aa]',
          bg: 'rgba(92, 34, 14, 0.92)',
          shockRing: 'border-[#fb923c]/75',
          glow: '0 0 42px rgba(251, 146, 60, 0.38), 0 18px 40px rgba(0,0,0,0.65)',
        }
      : {
          border: 'border-[#ef4444]',
          innerBorder: 'border-[#fca5a5]/55',
          titleText: 'text-[#fca5a5]',
          subText: 'text-[#fecaca]',
          bg: 'rgba(96, 18, 22, 0.94)',
          shockRing: 'border-[#ef4444]/80',
          glow: '0 0 48px rgba(239, 68, 68, 0.45), 0 18px 40px rgba(0,0,0,0.7)',
        };

  const verticalPosClass = dialogueAtTop
    ? 'top-[54%]'
    : safeMode
      ? 'top-[28%]'
      : 'top-[34%]';

  return (
    <div
      key={banner.key}
      role="status"
      aria-live="assertive"
      aria-label={`Keputusan ${label} untuk ${banner.username}: ${banner.reason}`}
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {/* Expanding Impact Shockwave Ring */}
      <div
        className={`absolute left-1/2 ${verticalPosClass} w-56 sm:w-72 h-28 sm:h-32 rounded-lg border-4 ${theme.shockRing} animate-stamp-shockwave`}
      />

      {/* Dramatic Medieval Royal Stamp Seal */}
      <div className={`absolute left-1/2 ${verticalPosClass} animate-verdict-stamp max-w-[86%]`}>
        <div
          style={{ backgroundColor: theme.bg, boxShadow: theme.glow }}
          className={`relative border-[5px] border-double ${theme.border} px-4 sm:px-7 py-3 sm:py-3.5 rounded-md text-center`}
        >
          {/* Inner medieval engraved border + corner rivets */}
          <div
            className={`pointer-events-none absolute inset-1.5 border ${theme.innerBorder} rounded-sm`}
          />
          <span className="absolute top-2.5 left-2.5 w-1.5 h-1.5 rotate-45 bg-[#e5a93c]/85" />
          <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rotate-45 bg-[#e5a93c]/85" />
          <span className="absolute bottom-2.5 left-2.5 w-1.5 h-1.5 rotate-45 bg-[#e5a93c]/85" />
          <span className="absolute bottom-2.5 right-2.5 w-1.5 h-1.5 rotate-45 bg-[#e5a93c]/85" />

          {/* Wax Seal Crest Badge */}
          <div className="absolute -top-5 -right-4 sm:-top-6 sm:-right-5 animate-wax-seal">
            <MedievalCrestIcon decision={banner.decision} />
          </div>

          <div
            className={`relative text-xs font-semibold tracking-[0.18em] ${theme.subText}`}
          >
            {subtitle}
          </div>

          <div
            className={`relative mt-0.5 text-2xl sm:text-4xl md:text-5xl font-bold tracking-[0.14em] ${theme.titleText}`}
            style={{
              fontFamily: 'var(--font-display)',
              textShadow: '0 2px 10px rgba(0,0,0,0.65)',
            }}
          >
            {label}
          </div>

          <div className="relative mt-1 flex items-center justify-center gap-2 text-xs font-semibold text-[#f4ece0]">
            <span className="h-px w-6 bg-[#e5a93c]/60" />
            <span>{banner.username}</span>
            <span className="h-px w-6 bg-[#e5a93c]/60" />
          </div>

          {banner.reason && (
            <div className="relative mt-1 max-w-xs text-xs text-[#f4ece0]/85 leading-snug mx-auto line-clamp-2">
              {banner.reason}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
