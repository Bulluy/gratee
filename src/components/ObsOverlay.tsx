import React from 'react';
import { EngineSnapshot, GameSettings, ObsCorner } from '../game/types';
import { NpcAvatar } from './NpcAvatar';

interface ObsOverlayProps {
  snapshot: EngineSnapshot;
  settings: GameSettings;
  liveEventToast?: string | null;
}

const CORNER_POSITIONS: Record<ObsCorner, string> = {
  'top-left': 'top-20 left-3.5',
  'top-right': 'top-20 right-3.5',
  'bottom-left': 'bottom-36 left-3.5',
  'bottom-right': 'bottom-36 right-3.5',
};

export const ObsOverlay: React.FC<ObsOverlayProps> = ({
  snapshot,
  settings,
  liveEventToast,
}) => {
  if (!settings.obsMode) return null;

  const hasAnyWidget =
    settings.obsShowCounts ||
    settings.obsShowQueue ||
    (settings.obsShowEvents && Boolean(liveEventToast));

  if (!hasAnyWidget) return null;

  const nextFive = snapshot.queue.slice(0, 5);
  const useSafeZone = settings.portraitMode || settings.dialoguePosition === 'zona_aman';
  const safeStyle: React.CSSProperties = useSafeZone
    ? {
        top: settings.obsCorner.startsWith('top')
          ? `calc(${settings.safeZoneTopPct}% + 50px)`
          : undefined,
        bottom: settings.obsCorner.startsWith('bottom')
          ? `calc(${settings.safeZoneBottomPct}% + 10px)`
          : undefined,
        left: settings.obsCorner.endsWith('left') ? '10px' : undefined,
        right: settings.obsCorner.endsWith('right')
          ? `calc(${settings.safeZoneRightPct}% + 8px)`
          : undefined,
      }
    : {};

  return (
    <aside
      aria-label="Overlay Penonton OBS"
      style={safeStyle}
      className={`pointer-events-none absolute ${
        useSafeZone ? '' : CORNER_POSITIONS[settings.obsCorner]
      } z-20 ${useSafeZone ? 'w-[min(210px,54%)]' : 'w-[min(256px,72%)]'} space-y-2`}
    >
      {settings.obsShowCounts && (
        <div className="rounded-md bg-[#121016]/88 border border-[#e5a93c]/35 px-3 py-2 shadow-xl">
          <div className="text-xs font-semibold text-[#e5a93c]">
            Statistik Gerbang
          </div>
          <div className="mt-1 grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums text-xs">
            <div className="rounded bg-emerald-950/60 border border-emerald-500/30 px-1.5 py-1">
              <div className="text-xs text-emerald-200">Masuk</div>
              <div className="text-sm font-bold text-white">
                {snapshot.stats.totalApproved}
              </div>
            </div>
            <div className="rounded bg-amber-950/60 border border-amber-500/30 px-1.5 py-1">
              <div className="text-xs text-amber-200">Ditolak</div>
              <div className="text-sm font-bold text-white">
                {snapshot.stats.totalRejected}
              </div>
            </div>
            <div className="rounded bg-red-950/60 border border-red-500/30 px-1.5 py-1">
              <div className="text-xs text-red-200">Penjara</div>
              <div className="text-sm font-bold text-white">
                {snapshot.stats.totalArrested}
              </div>
            </div>
          </div>
        </div>
      )}

      {settings.obsShowQueue && (
        <div className="rounded-md bg-[#121016]/88 border border-white/15 px-3 py-2 shadow-xl space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#e5a93c]">Antrean Penonton</span>
            <span className="font-mono tabular-nums text-[#c9bfb2]">
              {snapshot.queue.length} menunggu
            </span>
          </div>
          {nextFive.length === 0 ? (
            <div className="text-xs text-[#b5aa9d]">
              Kirim komentar di live chat untuk ikut antrean!
            </div>
          ) : (
            <div className="space-y-1.5">
              {nextFive.map((npc, idx) => (
                <div key={npc.id} className="flex items-center gap-2">
                  <NpcAvatar
                    username={npc.username}
                    avatarUrl={npc.avatarUrl}
                    fallbackBg={npc.appearance.avatarFallbackBg}
                    size={24}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#f4ece0] truncate">
                      {npc.displayName}
                    </div>
                    {settings.obsShowPosition && (
                      <div className="text-xs text-[#c9bfb2] truncate">
                        Kamu urutan ke-{idx + 1}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {settings.obsShowEvents && liveEventToast && (
        <div className="rounded-md bg-[#1a1421]/92 border border-[#e5a93c]/50 px-3 py-2 shadow-xl text-xs text-[#f4ece0] animate-fade-slide-up">
          {liveEventToast}
        </div>
      )}
    </aside>
  );
};
