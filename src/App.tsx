import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Check,
  XCircle,
  ShieldAlert,
  Lock,
  Radio,
  Settings,
  BarChart3,
  ListChecks,
  Volume2,
  VolumeX,
  Play,
  HelpCircle,
  Menu,
  History,
  RotateCcw,
} from 'lucide-react';
import { GatekeeperEngine } from './game/GatekeeperEngine';
import {
  CameraPreset,
  DemoScenario,
  EngineSnapshot,
  GameSettings,
  ScreenProjection,
} from './game/types';
import { DEFAULT_STATS, loadSettings, saveSettings } from './game/storage';
import { NpcAvatar } from './components/NpcAvatar';
import { VerdictStamp } from './components/VerdictStamp';
import type { DrawerTab } from './components/Drawers';
import { LoadingOverlay } from './components/LoadingOverlay';
import { ObsOverlay } from './components/ObsOverlay';
import { LeaderboardWidget } from './components/LeaderboardWidget';
import { GatePermitCard } from './components/GatePermitCard';

const Drawers = lazy(() =>
  import('./components/Drawers').then((m) => ({ default: m.Drawers })),
);
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);
const ShortcutHelpModal = lazy(() =>
  import('./components/ShortcutHelpModal').then((m) => ({ default: m.ShortcutHelpModal })),
);
const SessionRecapModal = lazy(() =>
  import('./components/SessionRecapModal').then((m) => ({ default: m.SessionRecapModal })),
);

const INITIAL_SNAPSHOT: EngineSnapshot = {
  activeNpc: null,
  queue: [],
  prisoners: [],
  prisonCapacity: 4,
  stats: DEFAULT_STATS,
  leaderboard: [],
  reputation: { security: 75, trust: 75 },
  activeEvent: null,
  canInspectMore: false,
  sessionRecap: {
    startedAt: Date.now(),
    funniestVisitor: null,
    sneakiestCriminal: null,
    wrongApprovals: 0,
    wrongRejects: 0,
    totalAiDecisions: 0,
    fallbackDecisions: 0,
    vetoDecisions: 0,
    manipulationAttempts: 0,
    mostControversialDecision: null,
    giftBribeApprovals: 0,
    giftVipApprovals: 0,
    giftLaneTotalCoins: 0,
    giftModerationBlockedCount: 0,
  },
  decisionHistory: [],
  currentSpeaker: null,
  currentLine: 'Gerbang siap dijaga nih! Pilih skenario atau kirim komentar buat mulai.',
  currentSubLine: '',
  interrogationPhase: 'Inisialisasi',
  awaitingDecision: false,
  autoDecisionRemainingMs: null,
  autoDecisionTotalMs: null,
  vetoCountdownRemainingMs: null,
  vetoCountdownTotalMs: null,
  pendingAiVerdict: null,
  guardMood: 'suspicious',
  verdictBanner: null,
  decisionToast: null,
  liveState: 'demo',
  reconnectAttempt: 0,
  liveError: null,
  aiStatus: 'siap',
  aiStatusDetail: 'AI Siap',
  lowFpsWarning: null,
  activeNotice: null,
  obsEventToast: null,
};

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GatekeeperEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(INITIAL_SNAPSHOT);
  const [projection, setProjection] = useState<ScreenProjection | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>(null);
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [activeCam, setActiveCam] = useState<CameraPreset>('gate');
  const [autoSimRunning, setAutoSimRunning] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);

  // Loading & WebGL state
  const [engineBootKey, setEngineBootKey] = useState(0);
  const [engineReady, setEngineReady] = useState(false);
  const [initProgress, setInitProgress] = useState(8);
  const [initStage, setInitStage] = useState('Memulai mesin 3D...');
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Modals, dropdowns & interactive dialogue helpers
  const [onboardingOpen, setOnboardingOpen] = useState(() => !loadSettings().onboardingDismissed);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [toolbarAwake, setToolbarAwake] = useState(true);
  const [isNarrowViewport, setIsNarrowViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const hideTimerRef = useRef<number | null>(null);

  // Skippable typewriter effect state
  const [typedCount, setTypedCount] = useState(0);
  const currentLineRef = useRef(snapshot.currentLine);

  const autoHideConfigRef = useRef({
    autoHideMenu: settings.autoHideMenu,
    obsMode: settings.obsMode,
    moreMenuOpen,
    drawerTab,
  });
  autoHideConfigRef.current = {
    autoHideMenu: settings.autoHideMenu,
    obsMode: settings.obsMode,
    moreMenuOpen,
    drawerTab,
  };

  const wakeToolbar = () => {
    setToolbarAwake(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    const cfg = autoHideConfigRef.current;
    if ((cfg.autoHideMenu || cfg.obsMode) && !cfg.moreMenuOpen && cfg.drawerTab === null) {
      hideTimerRef.current = window.setTimeout(() => {
        setToolbarAwake(false);
      }, 4000);
    }
  };

  useEffect(() => {
    const onResize = () => {
      setIsNarrowViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (moreMenuOpen || drawerTab !== null || (!settings.autoHideMenu && !settings.obsMode)) {
      setToolbarAwake(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      return;
    }

    const scheduleHide = () => {
      setToolbarAwake(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        setToolbarAwake(false);
      }, 4000);
    };

    scheduleHide();
    window.addEventListener('mousemove', scheduleHide, { passive: true });
    window.addEventListener('touchstart', scheduleHide, { passive: true });
    window.addEventListener('pointerdown', scheduleHide, { passive: true });

    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      window.removeEventListener('mousemove', scheduleHide);
      window.removeEventListener('touchstart', scheduleHide);
      window.removeEventListener('pointerdown', scheduleHide);
    };
  }, [settings.autoHideMenu, settings.obsMode, moreMenuOpen, drawerTab]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    setEngineReady(false);
    setWebglError(null);
    setInitProgress(10);
    setInitStage('Menyiapkan panggung kerajaan 3D...');

    let engine: GatekeeperEngine | null = null;
    try {
      engine = new GatekeeperEngine(mount, {
        onSnapshot: (snap) => setSnapshot(snap),
        onProjection: (proj) => setProjection(proj),
        onContextLost: (lost) => setContextLost(lost),
        onInitProgress: (pct, stage) => {
          setInitProgress(pct);
          setInitStage(stage);
          if (pct >= 100) {
            setEngineReady(true);
          }
        },
        onInitError: (message) => {
          setWebglError(message);
        },
      });
      engineRef.current = engine;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Browser gagal menginisialisasi tampilan 3D WebGL.';
      setWebglError(msg);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, [engineBootKey]);

  // Trigger Three.js resize cleanly when toggling Portrait 9:16 preview
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      engineRef.current?.resize();
    });
    return () => cancelAnimationFrame(raf);
  }, [settings.portraitMode]);

  // Skippable typewriter effect
  useEffect(() => {
    const fullLine = snapshot.currentLine || '';
    currentLineRef.current = fullLine;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || fullLine.length <= 2) {
      setTypedCount(fullLine.length);
      return;
    }

    setTypedCount(Math.min(fullLine.length, 6));
    const timer = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= fullLine.length) {
          window.clearInterval(timer);
          return prev;
        }
        return Math.min(fullLine.length, prev + 4);
      });
    }, 10);

    return () => window.clearInterval(timer);
  }, [snapshot.currentLine]);

  const skipTypewriter = () => {
    setTypedCount(currentLineRef.current.length);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShortcutHelpOpen((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        wakeToolbar();
        setMoreMenuOpen((prev) => !prev);
      } else if (e.key === 'h' || e.key === 'H') {
        wakeToolbar();
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setDrawerTab(null);
        setShortcutHelpOpen(false);
        setMoreMenuOpen(false);
        setRecapOpen(false);
        if (onboardingOpen) {
          setOnboardingOpen(false);
        }
      } else if (e.key === ' ') {
        if (typedCount < currentLineRef.current.length) {
          e.preventDefault();
          skipTypewriter();
        }
      } else if (e.key === '1') {
        if (settings.decisionMode === 'ai_full') return;
        if (snapshot.pendingAiVerdict) {
          void engineRef.current?.vetoOverrideDecision('APPROVE');
        } else {
          void engineRef.current?.decide('APPROVE');
        }
      } else if (e.key === '2') {
        if (settings.decisionMode === 'ai_full') return;
        if (snapshot.pendingAiVerdict) {
          void engineRef.current?.vetoOverrideDecision('REJECT');
        } else {
          void engineRef.current?.decide('REJECT');
        }
      } else if (e.key === '3') {
        if (settings.decisionMode === 'ai_full') return;
        if (snapshot.pendingAiVerdict) {
          void engineRef.current?.vetoOverrideDecision('ARREST');
        } else {
          void engineRef.current?.decide('ARREST');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onboardingOpen, typedCount, settings.decisionMode, snapshot.pendingAiVerdict]);

  const updateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleCloseOnboarding = (dontShowAgain: boolean) => {
    setOnboardingOpen(false);
    if (dontShowAgain !== settings.onboardingDismissed) {
      updateSettings({ ...settings, onboardingDismissed: dontShowAgain });
    }
  };

  const handleRetryLowQuality = () => {
    updateSettings({ ...settings, graphicsQuality: 'low' });
    setEngineBootKey((k) => k + 1);
  };

  const handleCamera = (preset: CameraPreset) => {
    setActiveCam(preset);
    engineRef.current?.setCameraPreset(preset);
  };

  const handleTriggerScenario = (scenario: DemoScenario) => {
    engineRef.current?.enqueueDemoScenario(scenario, false);
  };

  const handleManualComment = (username: string, comment: string) => {
    engineRef.current?.handleIncomingComment({
      username,
      comment,
      source: 'manual',
    });
  };

  const handleToggleAutoSim = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.isAutoSimulatorRunning()) {
      eng.stopAutoSimulator();
      setAutoSimRunning(false);
    } else {
      eng.startAutoSimulator();
      setAutoSimRunning(true);
    }
  };

  const speakerLabel =
    snapshot.currentSpeaker === 'GUARD'
      ? 'Penjaga'
      : snapshot.currentSpeaker === 'NPC'
        ? snapshot.activeNpc?.displayName ?? 'Orang Asing'
        : 'Gerbang Kerajaan';

  const isGuardAngry =
    snapshot.guardMood === 'furious' || snapshot.guardMood === 'annoyed';

  const moodTag =
    snapshot.guardMood === 'furious'
      ? 'Geram'
      : snapshot.guardMood === 'annoyed'
        ? 'Kesal'
        : snapshot.guardMood === 'friendly'
          ? 'Santai'
          : 'Waspada';

  const dialogueBorderClass = isGuardAngry
    ? 'border-red-500/60'
    : 'border-[#e5a93c]/30';

  const isTyping = typedCount < snapshot.currentLine.length;
  const visibleDialogueLine = snapshot.currentLine.slice(0, typedCount);

  const normalizeForDedup = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const normLine = normalizeForDedup(snapshot.currentLine);
  const normSub = normalizeForDedup(snapshot.currentSubLine);
  const showSubLine =
    Boolean(normSub) &&
    normSub !== normLine &&
    !normLine.includes(normSub) &&
    !normSub.includes(normLine);

  const isSmallDialogue = settings.dialogueSize === 'kecil';
  const isLargeDialogue = settings.dialogueSize === 'besar';

  const secondarySize = isSmallDialogue
    ? 'text-xs'
    : isLargeDialogue
      ? 'text-sm'
      : settings.largeTextMode
        ? 'text-xs sm:text-sm'
        : 'text-xs';

  const bodySize = isSmallDialogue
    ? 'text-[13px] leading-snug line-clamp-3'
    : isLargeDialogue
      ? settings.largeTextMode
        ? 'text-lg sm:text-xl leading-snug'
        : 'text-base sm:text-lg leading-snug'
      : settings.largeTextMode
        ? 'text-base sm:text-lg leading-snug'
        : 'text-sm sm:text-base leading-snug';

  const dialogueAvatarSize = isSmallDialogue ? 28 : isLargeDialogue ? 38 : 34;
  const dialoguePadding = isSmallDialogue
    ? 'px-2.5 py-2'
    : isLargeDialogue
      ? 'px-4 py-3'
      : 'px-3.5 py-2.5';

  const useSafeZoneLayout =
    settings.obsMode || settings.portraitMode || settings.dialoguePosition === 'zona_aman';
  const useCompactMobileLayout = settings.portraitMode || isNarrowViewport;
  const dialogueAtTop = settings.dialoguePosition === 'atas';
  const dialogueAtSafeZone = settings.dialoguePosition === 'zona_aman';

  const dialoguePosStyle: React.CSSProperties = dialogueAtTop
    ? {
        top:
          settings.obsMode || settings.portraitMode
            ? `calc(${settings.safeZoneTopPct}% + 48px)`
            : '74px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: settings.portraitMode ? '86%' : 'min(560px, 94%)',
      }
    : dialogueAtSafeZone
      ? {
          bottom: `${settings.safeZoneBottomPct}%`,
          ...(useCompactMobileLayout
            ? {
                left: '10px',
                width: `min(86%, calc(100% - ${settings.safeZoneRightPct}% - 14px))`,
              }
            : {
                left: '50%',
                transform: 'translateX(-50%)',
                width: 'min(560px, 94%)',
              }),
        }
      : {
          bottom: '8px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: settings.portraitMode ? '86%' : 'min(560px, 94%)',
        };

  // Clamp floating NPC tooltip inside safe bounds so it never collides with header/dialog/TikTok UI
  let clampedTooltipX = projection?.x ?? 0;
  let clampedTooltipY = projection?.y ?? 0;
  if (projection && projection.visible) {
    const stageEl = canvasMountRef.current;
    const stageW = stageEl?.clientWidth || (settings.portraitMode ? 450 : 1280);
    const stageH = stageEl?.clientHeight || 800;
    const minX = 86;
    const maxX = Math.max(
      minX + 20,
      stageW - (useSafeZoneLayout ? stageW * (settings.safeZoneRightPct / 100) + 72 : 86),
    );
    const topMargin = (useSafeZoneLayout ? stageH * (settings.safeZoneTopPct / 100) : 64) + (dialogueAtTop ? 185 : 54);
    const bottomMargin =
      stageH -
      (dialogueAtSafeZone ? stageH * (settings.safeZoneBottomPct / 100) : 20) -
      (dialogueAtTop ? 40 : 165);
    clampedTooltipX = Math.max(minX, Math.min(maxX, projection.x));
    clampedTooltipY = Math.max(topMargin, Math.min(Math.max(topMargin + 24, bottomMargin), projection.y));
  }

  const avoidTopRightLeaderboard =
    settings.obsMode &&
    (settings.obsCorner === 'top-right' ||
      (settings.obsCorner === 'top-left' && settings.showPermitCard));

  const statusDotClass =
    snapshot.liveState === 'connected'
      ? 'bg-emerald-400 animate-pulse'
      : snapshot.liveState === 'connecting' || snapshot.liveState === 'reconnecting'
        ? 'bg-amber-400 animate-pulse'
        : snapshot.aiStatus === 'menganalisis'
          ? 'bg-[#e5a93c] animate-pulse'
          : snapshot.aiStatus === 'fallback'
            ? 'bg-amber-400'
            : 'bg-sky-400';

  const statusShortLabel =
    snapshot.liveState === 'connected'
      ? 'LIVE'
      : settings.aiMode === 'builtin'
        ? 'Lokal'
        : 'AI';

  const statusFullTitle =
    snapshot.liveState === 'connected'
      ? `TikTok LIVE Terhubung · ${snapshot.aiStatusDetail}`
      : `Mode ${snapshot.liveState === 'demo' ? 'Demo' : snapshot.liveState} · ${snapshot.aiStatusDetail}`;

  const vetoPct =
    snapshot.vetoCountdownRemainingMs !== null &&
    snapshot.vetoCountdownTotalMs &&
    snapshot.vetoCountdownTotalMs > 0
      ? Math.max(
          0,
          Math.min(
            100,
            (snapshot.vetoCountdownRemainingMs / snapshot.vetoCountdownTotalMs) * 100,
          ),
        )
      : null;

  const stageWrapperClass = settings.portraitMode
    ? 'relative aspect-[9/16] h-[min(96vh,900px)] max-w-full rounded-xl border border-[#e5a93c]/40 shadow-2xl overflow-hidden bg-[#0e0c12]'
    : 'relative w-full h-full overflow-hidden bg-[#0e0c12]';

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#09070c] flex items-center justify-center"
      onClick={() => engineRef.current?.unlockAudio()}
    >
      <div className={stageWrapperClass}>
        {/* Dedicated Isolated 3D WebGL Canvas Mount */}
        <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

        {/* TikTok LIVE Calibration Safe Zone Guide (hidden in Mode Siaran) */}
        {settings.showSafeZoneGuide && !settings.obsMode && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          >
            <div
              style={{ height: `${settings.safeZoneTopPct}%` }}
              className="absolute top-0 left-0 right-0 border-b-2 border-dashed border-amber-400/65 bg-amber-950/20 flex items-end justify-center pb-1"
            >
              <span className="px-2 py-0.5 rounded bg-[#121016]/85 text-xs font-medium text-amber-200">
                Zona Info Host ({settings.safeZoneTopPct}%)
              </span>
            </div>
            <div
              style={{ height: `${settings.safeZoneBottomPct}%` }}
              className="absolute bottom-0 left-0 right-0 border-t-2 border-dashed border-amber-400/65 bg-amber-950/20 flex items-start justify-center pt-1"
            >
              <span className="px-2 py-0.5 rounded bg-[#121016]/85 text-xs font-medium text-amber-200">
                Zona Komentar &amp; Input ({settings.safeZoneBottomPct}%)
              </span>
            </div>
            <div
              style={{
                bottom: `${settings.safeZoneBottomPct}%`,
                width: `${settings.safeZoneRightPct}%`,
                height: '22%',
              }}
              className="absolute right-0 border-l-2 border-t-2 border-dashed border-rose-400/70 bg-rose-950/25 flex items-center justify-center p-1 text-center"
            >
              <span className="px-1.5 py-0.5 rounded bg-[#121016]/85 text-xs font-medium text-rose-200 leading-tight">
                Gift/Like ({settings.safeZoneRightPct}%)
              </span>
            </div>
          </div>
        )}

        {/* Floating Screen-Space TikTok Username & Avatar over active 3D NPC */}
        {projection && projection.visible && (
          <div
            style={{
              transform: `translate(${Math.round(clampedTooltipX)}px, ${Math.round(clampedTooltipY)}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-none absolute left-0 top-0 z-10 flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#121016]/90 border border-[#e5a93c]/55 shadow-lg max-w-[72%]"
          >
            <NpcAvatar
              username={projection.username}
              avatarUrl={projection.avatarUrl}
              fallbackBg={projection.avatarFallbackBg}
              size={26}
            />
            <div className="leading-tight min-w-0">
              <div className="text-xs font-semibold text-[#f4ece0] truncate">
                {projection.username}
              </div>
              {projection.statusText && (
                <div className="text-xs text-[#e5a93c] truncate">
                  {projection.statusText}
                </div>
              )}
            </div>
          </div>
        )}

        {/* OBS Spectator Corner Overlay */}
        <ObsOverlay
          snapshot={snapshot}
          settings={settings}
          liveEventToast={snapshot.obsEventToast || snapshot.activeNotice}
        />

        {/* Auto-Rotating Viewer Leaderboard (active in both normal & compact Mode Siaran) */}
        <LeaderboardWidget
          entries={snapshot.leaderboard}
          visible={settings.showLeaderboard}
          compact={settings.obsMode || settings.compactLeaderboard || settings.portraitMode}
          safeTopPct={settings.safeZoneTopPct}
          useSafeZone={useSafeZoneLayout && (settings.obsMode || settings.portraitMode)}
          avoidTopRight={avoidTopRightLeaderboard}
          isPortrait={settings.portraitMode}
          dialogueAtTop={dialogueAtTop}
        />

        {/* Desktop Landscape Royal Parchment Card (never collides with portrait/mobile) */}
        <GatePermitCard
          npc={snapshot.activeNpc}
          isLargeText={settings.largeTextMode}
          isPortrait={settings.portraitMode}
          obsMode={settings.obsMode}
          obsCorner={settings.obsCorner}
          visible={settings.showPermitCard}
          censorSpeech={settings.censorSpeech}
          variant="desktop-only"
          safeTopPct={settings.safeZoneTopPct}
          useSafeZone={useSafeZoneLayout && settings.obsMode}
        />

        {/* Dramatic Verdict Stamp Overlay */}
        <VerdictStamp
          banner={snapshot.verdictBanner}
          dialogueAtTop={dialogueAtTop}
          safeMode={useSafeZoneLayout}
        />

        {/* Top Overlay Header */}
        <header
          style={
            settings.obsMode && (settings.portraitMode || settings.dialoguePosition === 'zona_aman')
              ? { top: `${settings.safeZoneTopPct}%` }
              : undefined
          }
          className={`pointer-events-none absolute ${
            settings.obsMode && (settings.portraitMode || settings.dialoguePosition === 'zona_aman')
              ? ''
              : 'top-0'
          } left-0 right-0 z-20 flex items-start justify-between gap-2 px-2.5 sm:px-3 py-2`}
        >
          {/* Left Panel: Full stats in Streamer mode, single compact chip in Mode Siaran */}
          {settings.obsMode ? (
            <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap min-w-0">
              <div className="bg-[#121016]/88 border border-[#e5a93c]/30 rounded-md px-2.5 py-1 shadow-lg text-xs text-[#f4ece0] flex items-center gap-1.5 font-mono tabular-nums whitespace-nowrap max-w-full overflow-hidden">
                <span
                  className="font-bold text-[#e5a93c] tracking-wide"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  The Gatekeeper
                </span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span>Antrean {snapshot.queue.length}</span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span>Masuk {snapshot.stats.totalApproved}</span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span className="text-emerald-400 font-semibold">
                  Aman {snapshot.reputation.security}%
                </span>
              </div>
              {snapshot.activeEvent && (
                <span
                  title={snapshot.activeEvent.description}
                  className="px-2 py-1 rounded-md bg-amber-950/85 border border-amber-500/45 text-xs text-amber-200 font-medium whitespace-nowrap shadow"
                >
                  Event: {snapshot.activeEvent.title}
                </span>
              )}
            </div>
          ) : (
            <div className="pointer-events-auto bg-[#121016]/88 border border-[#e5a93c]/25 rounded-md px-3 py-1.5 shadow-lg min-w-0 space-y-1 max-w-[calc(100%-150px)]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div
                  className="text-sm sm:text-base font-bold tracking-[0.08em] text-[#e5a93c] whitespace-nowrap leading-none"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  The Gatekeeper
                </div>
                {snapshot.activeEvent && (
                  <span
                    title={snapshot.activeEvent.description}
                    className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-xs text-amber-200 font-medium whitespace-nowrap"
                  >
                    Event: {snapshot.activeEvent.title}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#c9bfb2] font-mono tabular-nums flex-wrap">
                <span>Antrean {snapshot.queue.length}</span>
                <span aria-hidden="true">·</span>
                <span>Masuk {snapshot.stats.totalApproved}</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">Ditolak {snapshot.stats.totalRejected}</span>
                <span aria-hidden="true">·</span>
                <span>Sel {snapshot.prisoners.length}/{snapshot.prisonCapacity}</span>
              </div>
              {/* Kingdom Reputation Slim Meters */}
              <div className="flex items-center gap-3 pt-0.5 text-xs font-mono flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-[#a89e92]">Keamanan:</span>
                  <span className="font-bold text-emerald-400">
                    {snapshot.reputation.security}%
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[#a89e92]">Kepercayaan:</span>
                  <span className="font-bold text-[#e5a93c]">
                    {snapshot.reputation.trust}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Condensed Right Toolbar with Auto-Hide & Keyboard Focus Support */}
          <div
            className={`pointer-events-auto relative flex items-center gap-1.5 shrink-0 transition-opacity duration-300 ${
              toolbarAwake
                ? 'opacity-100'
                : settings.obsMode
                  ? 'opacity-0 hover:opacity-100 focus-within:opacity-100'
                  : 'opacity-20 hover:opacity-100 focus-within:opacity-100'
            }`}
          >
            {!settings.obsMode && (
              <>
                <div
                  title={statusFullTitle}
                  aria-label={statusFullTitle}
                  className="min-h-[38px] px-2 py-1.5 rounded-md bg-[#121016]/90 border border-white/15 text-xs text-[#e8dfd1] flex items-center gap-1.5 select-none"
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
                  <span className="hidden sm:inline font-mono text-xs">{statusShortLabel}</span>
                </div>

                {snapshot.liveState !== 'connected' && (
                  <button
                    type="button"
                    onClick={() => {
                      wakeToolbar();
                      setMoreMenuOpen(false);
                      setDrawerTab('demo');
                    }}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-md bg-[#121016]/90 border border-[#e5a93c]/40 text-[#e5a93c] hover:bg-[#1f1a24] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Demo</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => {
                wakeToolbar();
                setMoreMenuOpen((v) => !v);
              }}
              aria-expanded={moreMenuOpen}
              aria-label="Buka menu utama (Pintasan M)"
              title="Menu Utama (M)"
              className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded-md bg-[#121016]/90 border border-white/20 text-[#f4ece0] hover:bg-[#1f1a24] hover:border-[#e5a93c]/50 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              <Menu className="w-4 h-4 text-[#e5a93c] shrink-0" />
              <span className={settings.portraitMode ? 'hidden' : 'hidden sm:inline'}>
                Menu
              </span>
            </button>

            {/* Unified Menu Dropdown Panel */}
            {moreMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-[44px] w-52 rounded-md bg-[#141118]/98 border border-[#e5a93c]/35 shadow-2xl p-1.5 space-y-1 z-30"
              >
                {(
                  [
                    { tab: 'demo', label: 'Demo & Skenario', icon: Play },
                    { tab: 'queue', label: `Antrean (${snapshot.queue.length})`, icon: ListChecks },
                    { tab: 'prison', label: `Penjara (${snapshot.prisoners.length})`, icon: Lock },
                    {
                      tab: 'tiktok',
                      label:
                        snapshot.liveState === 'connected'
                          ? 'TikTok (LIVE)'
                          : 'Integrasi TikTok',
                      icon: Radio,
                    },
                    { tab: 'stats', label: 'Statistik Siaran', icon: BarChart3 },
                    { tab: 'history', label: 'Riwayat Keputusan', icon: History },
                    { tab: 'settings', label: 'Pengaturan', icon: Settings },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setDrawerTab(item.tab);
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded text-left text-xs text-[#f4ece0] hover:bg-[#241e2c] flex items-center gap-2 transition-colors"
                    >
                      <Icon className="w-3.5 h-3.5 text-[#e5a93c] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
                <div className="my-1 border-t border-white/10" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setShortcutHelpOpen(true);
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded text-left text-xs text-[#e5a93c] hover:bg-[#241e2c] flex items-center gap-2 transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Pintasan &amp; Bantuan (?)</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Post-Decision Summary Toast (Streamer only) */}
        {snapshot.decisionToast && !settings.obsMode && (
          <div
            key={snapshot.decisionToast.key}
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-3 top-[82px] z-20 max-w-[min(300px,86%)] rounded-md bg-[#141118]/94 border border-[#e5a93c]/40 px-3 py-2 shadow-xl animate-fade-slide-up"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5a93c]">
              <span>
                {snapshot.decisionToast.username}{' '}
                {snapshot.decisionToast.decision === 'APPROVE'
                  ? 'diizinkan masuk'
                  : snapshot.decisionToast.decision === 'REJECT'
                    ? 'ditolak keluar'
                    : 'dijebloskan ke penjara'}
              </span>
            </div>
            {snapshot.decisionToast.reason && (
              <div className="text-xs text-[#d4cbbd] mt-0.5 line-clamp-2">
                {snapshot.decisionToast.reason}
              </div>
            )}
          </div>
        )}

        {/* Brief Transient Notice (Streamer only) */}
        {snapshot.activeNotice && !settings.obsMode && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 top-[78px] -translate-x-1/2 z-20 px-3.5 py-1.5 rounded bg-[#141118]/92 border border-[#e5a93c]/35 text-xs text-[#f4ece0] shadow-lg animate-fade-slide-up max-w-[90%] truncate"
          >
            {snapshot.activeNotice}
          </div>
        )}

        {/* Low FPS Suggestion Banner (Streamer only) */}
        {snapshot.lowFpsWarning && !settings.obsMode && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto absolute left-1/2 top-[112px] -translate-x-1/2 z-20 flex items-center gap-2.5 flex-wrap justify-center px-3.5 py-2 rounded-md bg-[#1a1420]/95 border border-amber-500/45 text-xs text-[#f4ece0] shadow-xl max-w-[92%]"
          >
            <span>
              FPS rendah terdeteksi. Turunkan kualitas grafis ke{' '}
              <strong className="text-[#e5a93c]">
                {snapshot.lowFpsWarning === 'medium' ? 'Sedang' : 'Rendah'}
              </strong>
              ?
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (snapshot.lowFpsWarning) {
                    updateSettings({
                      ...settings,
                      graphicsQuality: snapshot.lowFpsWarning,
                    });
                  }
                }}
                className="min-h-[34px] px-2.5 py-1 rounded bg-[#e5a93c] text-[#141118] font-semibold hover:bg-[#f0bd5e] transition-colors"
              >
                Turunkan
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.dismissLowFpsWarning()}
                className="min-h-[34px] px-2 py-1 rounded bg-white/10 text-[#c9bfb2] hover:text-white transition-colors"
              >
                Abaikan
              </button>
            </div>
          </div>
        )}

        {/* Dialogue + Stacked Compact Permit Card + Streamer Control Dock */}
        <div
          style={dialoguePosStyle}
          className="absolute z-20 flex flex-col items-center gap-1.5 pointer-events-none"
        >
          {/* Compact Permit Card stacked cleanly ABOVE bottom/safe-zone dialogue on mobile/portrait */}
          {useCompactMobileLayout && !dialogueAtTop && (
            <GatePermitCard
              npc={snapshot.activeNpc}
              isLargeText={settings.largeTextMode}
              isPortrait={settings.portraitMode}
              obsMode={settings.obsMode}
              obsCorner={settings.obsCorner}
              visible={settings.showPermitCard}
              censorSpeech={settings.censorSpeech}
              variant="compact-only"
            />
          )}

          <div
            className={`pointer-events-auto w-full rounded-md bg-[#121016]/92 border ${dialogueBorderClass} ${dialoguePadding} shadow-2xl transition-colors`}
          >
            {/* AI + Veto Streamer 5s countdown bar (hidden in Mode Siaran) */}
            {!settings.obsMode && vetoPct !== null && snapshot.pendingAiVerdict && (
              <div className="mb-2 p-2 rounded-md bg-[#1b1623] border border-[#e5a93c]/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs text-[#f4ece0] flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[#e5a93c]">
                      Usulan AI Guard:
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                        snapshot.pendingAiVerdict.decision === 'APPROVE'
                          ? 'bg-emerald-900/70 text-emerald-200 border border-emerald-500/40'
                          : snapshot.pendingAiVerdict.decision === 'REJECT'
                            ? 'bg-amber-900/70 text-amber-200 border border-amber-500/40'
                            : 'bg-red-900/70 text-red-200 border border-red-500/40'
                      }`}
                    >
                      {snapshot.pendingAiVerdict.decision}
                    </span>
                    <span className="text-xs text-[#c9bfb2] font-mono">
                      ({Math.round(snapshot.pendingAiVerdict.confidence * 100)}%) ·{' '}
                      {Math.ceil((snapshot.vetoCountdownRemainingMs ?? 0) / 1000)} dtk
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cancelVetoToManual()}
                    className="min-h-[34px] px-2.5 py-1 rounded bg-[#e5a93c] hover:bg-[#f0bd5e] text-[#141118] text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Batalkan &amp; Ubah
                  </button>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#241e2c] overflow-hidden">
                  <div
                    className="h-full bg-[#e5a93c] transition-[width] duration-100"
                    style={{ width: `${vetoPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Header Metadata + Decision Action Strip */}
            <div
              className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 ${
                isSmallDialogue ? 'pb-1.5 mb-1.5' : 'pb-2 mb-2'
              } border-b border-white/10`}
            >
              <div
                className={`flex items-center gap-1.5 ${secondarySize} text-[#e5a93c] flex-wrap min-w-0`}
              >
                <span className="font-semibold truncate max-w-[150px]">
                  {speakerLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#c9bfb2] truncate">
                  {snapshot.interrogationPhase}
                </span>
                {snapshot.currentSpeaker === 'GUARD' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isGuardAngry ? 'text-red-400 font-semibold' : 'text-[#d4cbbd]'
                      }
                    >
                      {moodTag}
                    </span>
                  </>
                )}
              </div>

              {/* Streamer decision buttons & AI mode badge: Streamer view only (hidden in Mode Siaran) */}
              {!settings.obsMode && (
                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {settings.decisionMode === 'ai_full' ? (
                    <div className="px-2 py-0.5 rounded bg-[#1d1924] border border-[#e5a93c]/30 text-xs font-medium text-[#e5a93c] shrink-0 whitespace-nowrap">
                      AI Penuh
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Approve pengunjung (Pintasan 1)"
                        disabled={
                          (!snapshot.awaitingDecision && !snapshot.pendingAiVerdict) ||
                          !snapshot.activeNpc
                        }
                        onClick={() => {
                          if (snapshot.pendingAiVerdict) {
                            void engineRef.current?.vetoOverrideDecision('APPROVE');
                          } else {
                            void engineRef.current?.decide('APPROVE');
                          }
                        }}
                        className="min-h-[40px] sm:min-h-[34px] px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Approve</span>
                        <span className="hidden sm:inline opacity-80">(1)</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Reject pengunjung (Pintasan 2)"
                        disabled={
                          (!snapshot.awaitingDecision && !snapshot.pendingAiVerdict) ||
                          !snapshot.activeNpc
                        }
                        onClick={() => {
                          if (snapshot.pendingAiVerdict) {
                            void engineRef.current?.vetoOverrideDecision('REJECT');
                          } else {
                            void engineRef.current?.decide('REJECT');
                          }
                        }}
                        className="min-h-[40px] sm:min-h-[34px] px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Reject</span>
                        <span className="hidden sm:inline opacity-80">(2)</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Penjarakan pengunjung (Pintasan 3)"
                        disabled={
                          (!snapshot.awaitingDecision && !snapshot.pendingAiVerdict) ||
                          !snapshot.activeNpc
                        }
                        onClick={() => {
                          if (snapshot.pendingAiVerdict) {
                            void engineRef.current?.vetoOverrideDecision('ARREST');
                          } else {
                            void engineRef.current?.decide('ARREST');
                          }
                        }}
                        className="min-h-[40px] sm:min-h-[34px] px-2 py-1 rounded bg-red-600 hover:bg-red-500 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>Penjara</span>
                        <span className="hidden sm:inline opacity-80">(3)</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dialogue Body (click to skip typewriter) */}
            <div
              onClick={skipTypewriter}
              role={isTyping ? 'button' : undefined}
              tabIndex={isTyping ? 0 : undefined}
              onKeyDown={(e) => {
                if (isTyping && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  skipTypewriter();
                }
              }}
              title={isTyping ? 'Klik atau tekan Spasi untuk tampilkan seluruh teks' : undefined}
              className={`flex items-start gap-2 ${isTyping ? 'cursor-pointer' : ''}`}
            >
              {snapshot.activeNpc ? (
                <NpcAvatar
                  username={snapshot.activeNpc.username}
                  avatarUrl={snapshot.activeNpc.avatarUrl}
                  fallbackBg={snapshot.activeNpc.appearance.avatarFallbackBg}
                  size={dialogueAvatarSize}
                />
              ) : (
                <div
                  style={{ width: dialogueAvatarSize, height: dialogueAvatarSize }}
                  className="rounded-full bg-[#2a2330] border border-[#e5a93c]/40 flex items-center justify-center text-[#e5a93c] text-xs font-semibold shrink-0"
                >
                  AI
                </div>
              )}
              <div className="min-w-0 flex-1" aria-live="polite" aria-atomic="true">
                <div className={`${bodySize} text-[#f4ece0]`}>
                  {visibleDialogueLine}
                  {isTyping && (
                    <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#e5a93c]/80" />
                  )}
                </div>
                {showSubLine && (
                  <div
                    className={`${secondarySize} mt-0.5 truncate ${
                      isGuardAngry ? 'text-red-300' : 'text-[#d4b47c]'
                    }`}
                  >
                    {snapshot.currentSubLine}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Compact Permit Card stacked cleanly BELOW top dialogue on mobile/portrait */}
          {useCompactMobileLayout && dialogueAtTop && (
            <GatePermitCard
              npc={snapshot.activeNpc}
              isLargeText={settings.largeTextMode}
              isPortrait={settings.portraitMode}
              obsMode={settings.obsMode}
              obsCorner={settings.obsCorner}
              visible={settings.showPermitCard}
              censorSpeech={settings.censorSpeech}
              variant="compact-only"
            />
          )}

          {/* Collapse / Expand Control Dock (Streamer view only) */}
          {!settings.obsMode && (
            <div className="pointer-events-auto flex flex-col items-center w-full gap-1">
              <button
                type="button"
                onClick={() => {
                  wakeToolbar();
                  setDockCollapsed((v) => !v);
                }}
                className="min-h-[28px] px-2.5 py-0.5 rounded bg-[#121016]/90 border border-white/15 text-xs text-[#c9bfb2] hover:text-[#e5a93c] flex items-center gap-1 transition-colors"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Kontrol (H)
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Tutup Kontrol (H)
                  </>
                )}
              </button>

              {!dockCollapsed && (
                <div className="w-full rounded-md bg-[#121016]/92 border border-white/15 px-2.5 py-2 flex items-center justify-between gap-2 flex-wrap shadow-xl">
                  <div className="flex items-center gap-1 flex-wrap">
                    <Camera className="w-3.5 h-3.5 text-[#a89e92] mr-0.5 shrink-0" />
                    {(
                      [
                        { id: 'gate', label: 'Gerbang' },
                        { id: 'guard', label: 'Penjaga' },
                        { id: 'prison', label: 'Penjara' },
                        { id: 'overview', label: 'Udara' },
                      ] as { id: CameraPreset; label: string }[]
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => handleCamera(cam.id)}
                        className={`min-h-[34px] px-2.5 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                          activeCam === cam.id
                            ? 'bg-[#e5a93c] text-[#141118] font-semibold'
                            : 'text-[#d4cbbd] hover:bg-white/10'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleAutoSim}
                      className={`min-h-[34px] px-2.5 py-1 rounded text-xs border whitespace-nowrap transition-colors ${
                        autoSimRunning
                          ? 'bg-emerald-900/50 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#1f1a26] border-white/15 text-[#d4cbbd] hover:border-[#e5a93c]/50'
                      }`}
                    >
                      {autoSimRunning ? 'Live Sim: Aktif' : 'Mulai Simulasi'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          ...settings,
                          audioEnabled: !settings.audioEnabled,
                        })
                      }
                      aria-label={settings.audioEnabled ? 'Matikan suara' : 'Nyalakan suara'}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded bg-[#1f1a26] border border-white/15 text-[#d4cbbd] hover:text-[#e5a93c] transition-colors"
                      title={settings.audioEnabled ? 'Matikan suara' : 'Nyalakan suara'}
                    >
                      {settings.audioEnabled ? (
                        <Volume2 className="w-4 h-4" />
                      ) : (
                        <VolumeX className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals & Drawers */}
      <LoadingOverlay
        ready={engineReady}
        progress={initProgress}
        stage={initStage}
        webglError={webglError}
        contextLost={contextLost}
        onRetryLowQuality={handleRetryLowQuality}
      />

      <Suspense fallback={null}>
        {onboardingOpen && (
          <OnboardingModal open={onboardingOpen} onClose={handleCloseOnboarding} />
        )}

        {shortcutHelpOpen && (
          <ShortcutHelpModal
            open={shortcutHelpOpen}
            onClose={() => setShortcutHelpOpen(false)}
            onOpenOnboarding={() => setOnboardingOpen(true)}
          />
        )}

        {recapOpen && (
          <SessionRecapModal
            open={recapOpen}
            onClose={() => setRecapOpen(false)}
            snapshot={snapshot}
          />
        )}

        {drawerTab !== null && (
          <Drawers
            activeTab={drawerTab}
            onClose={() => setDrawerTab(null)}
            snapshot={snapshot}
            settings={settings}
            autoSimRunning={autoSimRunning}
            onUpdateSettings={updateSettings}
            onTriggerScenario={handleTriggerScenario}
            onManualComment={handleManualComment}
            onToggleAutoSim={handleToggleAutoSim}
            onConnectTikTok={(url) => engineRef.current?.connectTikTok(url)}
            onRetryTikTok={() => engineRef.current?.retryTikTok()}
            onDisconnectTikTok={() => engineRef.current?.disconnectTikTok()}
            onReleasePrisoner={(id) => engineRef.current?.releasePrisoner(id)}
            onReleaseAllPrisoners={() => engineRef.current?.releaseAllPrisoners()}
            onResetStats={() => engineRef.current?.resetStats()}
            onOpenDemoTab={() => setDrawerTab('demo')}
            onTestLiveEvent={(evt) => engineRef.current?.handleLiveEvent(evt)}
            onOpenRecap={() => setRecapOpen(true)}
            onPlayVoiceSample={(voiceId) => void engineRef.current?.playVoiceSample(voiceId)}
            onTestCharacterVoice={(voiceId) => void engineRef.current?.testCharacterVoice(voiceId)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
