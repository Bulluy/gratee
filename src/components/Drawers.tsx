import React, { useRef, useState } from 'react';
import {
  X,
  Play,
  Unlock,
  Send,
  RotateCcw,
  ShieldAlert,
  Wifi,
  WifiOff,
  CheckCircle2,
  Scale,
  Search,
  Award,
  History,
  Check,
  XCircle,
  Volume2,
  Mic,
  Smartphone,
} from 'lucide-react';
import {
  DecisionMode,
  DemoScenario,
  DialoguePosition,
  DialogueSize,
  EngineSnapshot,
  GameSettings,
  GraphicsQuality,
  ModerationStrictness,
  ObsCorner,
} from '../game/types';
import { LiveBridgeEvent } from '../game/tiktokLive';
import { ALLOWED_AI_MODELS } from '../game/storage';
import { DEMO_SCENARIOS } from '../game/scenarios';
import { CHARACTER_VOICE_LIST, CharacterVoiceId } from '../game/voiceProfiles';
import { NpcAvatar } from './NpcAvatar';
import { useFocusTrap } from './useFocusTrap';

export type DrawerTab =
  | null
  | 'demo'
  | 'queue'
  | 'prison'
  | 'stats'
  | 'history'
  | 'tiktok'
  | 'settings';

interface DrawersProps {
  activeTab: DrawerTab;
  onClose: () => void;
  snapshot: EngineSnapshot;
  settings: GameSettings;
  autoSimRunning: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onTriggerScenario: (scenario: DemoScenario) => void;
  onManualComment: (username: string, comment: string) => void;
  onToggleAutoSim: () => void;
  onConnectTikTok: (wsUrl: string) => void;
  onRetryTikTok: () => void;
  onDisconnectTikTok: () => void;
  onReleasePrisoner: (id: string) => void;
  onReleaseAllPrisoners: () => void;
  onResetStats: () => void;
  onOpenDemoTab: () => void;
  onTestLiveEvent: (event: LiveBridgeEvent) => void;
  onOpenRecap: () => void;
  onPlayVoiceSample?: (voiceId: CharacterVoiceId) => void;
  onTestCharacterVoice?: (voiceId: CharacterVoiceId) => void;
}

export const Drawers: React.FC<DrawersProps> = ({
  activeTab,
  onClose,
  snapshot,
  settings,
  autoSimRunning,
  onUpdateSettings,
  onTriggerScenario,
  onManualComment,
  onToggleAutoSim,
  onConnectTikTok,
  onRetryTikTok,
  onDisconnectTikTok,
  onReleasePrisoner,
  onReleaseAllPrisoners,
  onResetStats,
  onOpenDemoTab,
  onTestLiveEvent,
  onOpenRecap,
  onPlayVoiceSample,
  onTestCharacterVoice,
}) => {
  const [manualUser, setManualUser] = useState('penonton_baru');
  const [manualComment, setManualComment] = useState(
    'Permisi Tuan Penjaga, saya ingin masuk ke kota untuk beristirahat.',
  );
  const [blockedInput, setBlockedInput] = useState(
    settings.customBlockedWords.join(', '),
  );
  const [exceptionInput, setExceptionInput] = useState(
    settings.allowedExceptions.join(', '),
  );
  const [queueSearch, setQueueSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState<'all' | 'flagged' | 'clean'>('all');
  const [prisonSearch, setPrisonSearch] = useState('');
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [confirmReleaseAll, setConfirmReleaseAll] = useState(false);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(Boolean(activeTab), drawerRef, onClose);

  if (!activeTab) return null;

  const titles: Record<Exclude<DrawerTab, null>, string> = {
    demo: 'Skenario Demo (32+ Kasus)',
    queue: 'Antrean & Memori AI Guard',
    prison: 'Penjara Kerajaan',
    stats: 'Statistik Siaran',
    history: 'Riwayat Keputusan',
    tiktok: 'Integrasi TikTok LIVE',
    settings: 'Pengaturan Game',
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const totalDecided =
    snapshot.stats.totalApproved +
    snapshot.stats.totalRejected +
    snapshot.stats.totalArrested;
  const pct = (n: number) =>
    totalDecided > 0 ? Math.round((n / totalDecided) * 100) : 0;

  const filteredQueue = snapshot.queue.filter((item) => {
    const q = queueSearch.trim().toLowerCase();
    const matchesText =
      !q ||
      item.displayName.toLowerCase().includes(q) ||
      item.censoredComment.toLowerCase().includes(q);
    if (!matchesText) return false;
    if (queueFilter === 'flagged') return item.moderation.flagged;
    if (queueFilter === 'clean') return !item.moderation.flagged;
    return true;
  });

  const filteredPrisoners = snapshot.prisoners.filter((p) => {
    const q = prisonSearch.trim().toLowerCase();
    return (
      !q ||
      p.displayName.toLowerCase().includes(q) ||
      p.reason.toLowerCase().includes(q)
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titles[activeTab]}
      className="fixed inset-0 z-40 flex items-center justify-end bg-black/55 p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="w-full max-w-xl h-full max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-[#141118] border border-[#e5a93c]/25 rounded-lg shadow-2xl overflow-hidden text-[#f4ece0] outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/10">
          <h2
            className="text-base sm:text-lg font-semibold tracking-wide text-[#e5a93c]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {titles[activeTab]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-[#c9bfb2] hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Tutup panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {/* ===== DEMO 12 SCENARIOS ===== */}
          {activeTab === 'demo' && (
            <div className="space-y-4">
              <p className="text-xs text-[#b5aa9d] leading-relaxed">
                Uji seluruh perilaku AI Guard, moderasi kata kasar, keadilan pemeriksaan,
                animasi penolakan kartun, dan penangkapan ke penjara 3D tanpa harus menunggu
                komentar TikTok LIVE.
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                {DEMO_SCENARIOS.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-md bg-[#1d1923] border border-white/8 hover:border-[#e5a93c]/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#f4ece0] truncate">
                        {sc.number}. {sc.title}
                      </div>
                      <div className="text-xs text-[#a89e92] mt-0.5 leading-snug">
                        {sc.shortDesc}
                      </div>
                      <div className="text-xs text-[#c4b59e] mt-1 font-mono">
                        @{sc.username} · Target: {sc.expectedOutcome}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onTriggerScenario(sc);
                        onClose();
                      }}
                      className="px-3 py-2 rounded-md bg-[#e5a93c] text-[#141118] font-semibold text-xs hover:bg-[#f0bd5e] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Uji
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===== QUEUE & AI MEMORY ===== */}
          {activeTab === 'queue' && (
            <div className="space-y-5">
              {snapshot.activeNpc ? (
                <div className="space-y-3 pb-4 border-b border-white/10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <NpcAvatar
                        username={snapshot.activeNpc.username}
                        avatarUrl={snapshot.activeNpc.avatarUrl}
                        fallbackBg={snapshot.activeNpc.appearance.avatarFallbackBg}
                        size={40}
                      />
                      <div>
                        <div className="font-semibold text-[#f4ece0]">
                          {snapshot.activeNpc.displayName}
                        </div>
                        <div className="text-xs text-[#a89e92]">
                          {snapshot.interrogationPhase} · Antrean aktif
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-[#e5a93c]">
                      AI: {snapshot.aiStatusDetail || snapshot.aiStatus}
                    </span>
                  </div>

                  <div className="p-3 rounded-md bg-[#1d1923] space-y-2 text-xs">
                    <div className="font-semibold text-[#e5a93c]">
                      {settings.censorSpeech ? 'Komentar Awal (Tersensor)' : 'Komentar Awal'}
                    </div>
                    <div className="text-[#e8dfd1]">
                      “{settings.censorSpeech ? snapshot.activeNpc.censoredComment : snapshot.activeNpc.comment}”
                    </div>
                  </div>

                  {/* Memory */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[#e5a93c]">
                      <Scale className="w-3.5 h-3.5" />
                      Memori & Analisis AI Guard
                    </div>
                    <div className="text-[#b5aa9d]">
                      Topik ditanyakan:{' '}
                      {snapshot.activeNpc.memory.askedTopics.join(', ') || 'belum ada'}
                    </div>
                    <div className="text-[#b5aa9d]">
                      Kesimpulan sementara:{' '}
                      <span className="text-[#f4ece0]">
                        {snapshot.activeNpc.memory.interimConclusion}
                      </span>
                    </div>

                    {snapshot.activeNpc.memory.detectedContradictions.length > 0 && (
                      <div className="p-2.5 rounded bg-red-950/50 border border-red-700/40 text-red-200">
                        Kontradiksi:{' '}
                        {snapshot.activeNpc.memory.detectedContradictions.join(' | ')}
                      </div>
                    )}

                  </div>
                </div>
              ) : (
                <div className="text-xs text-[#9e9488] pb-4 border-b border-white/10">
                  Tidak ada pengunjung yang sedang diperiksa saat ini.
                </div>
              )}

              {/* Waiting Queue */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold text-[#e5a93c] text-xs sm:text-sm">
                    Daftar Antrean Menunggu ({snapshot.queue.length}/{settings.maxActiveQueue})
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded bg-[#1d1923] border border-white/10">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'clean', label: 'Aman' },
                        { id: 'flagged', label: 'Terfilter' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setQueueFilter(f.id)}
                        className={`px-2.5 py-1 rounded text-xs transition-colors ${
                          queueFilter === f.id
                            ? 'bg-[#e5a93c] text-[#141118] font-semibold'
                            : 'text-[#c9bfb2] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {snapshot.queue.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#a89e92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={queueSearch}
                      onChange={(e) => setQueueSearch(e.target.value)}
                      placeholder="Cari username atau isi komentar..."
                      aria-label="Cari di antrean"
                      className="w-full pl-9 pr-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0] text-xs"
                    />
                  </div>
                )}

                {snapshot.queue.length === 0 ? (
                  <div className="p-5 rounded-md bg-[#1d1923] border border-white/10 text-center space-y-2.5">
                    <div className="text-xs text-[#c9bfb2]">
                      Antrean gerbang sedang kosong. Tambahkan komentar manual atau uji
                      salah satu skenario demo.
                    </div>
                    <button
                      type="button"
                      onClick={onOpenDemoTab}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-md bg-[#e5a93c] text-[#141118] text-xs font-semibold hover:bg-[#f0bd5e] transition-colors inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Buka Skenario Demo
                    </button>
                  </div>
                ) : filteredQueue.length === 0 ? (
                  <div className="p-4 rounded-md bg-[#1d1923] text-xs text-[#c9bfb2] text-center">
                    Tidak ada pengunjung yang cocok dengan filter pencarian.
                  </div>
                ) : (
                  filteredQueue.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-2.5 rounded-md bg-[#1d1923] border border-white/8"
                    >
                      <span className="text-xs font-mono text-[#c9bfb2] w-5 tabular-nums">
                        {idx + 1}.
                      </span>
                      <NpcAvatar
                        username={item.username}
                        avatarUrl={item.avatarUrl}
                        fallbackBg={item.appearance.avatarFallbackBg}
                        size={32}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#f4ece0] truncate">
                          {item.displayName}
                          {item.moderation.flagged && (
                            <span className="ml-2 text-red-400">· Terfilter</span>
                          )}
                        </div>
                        <div className="text-xs text-[#b5aa9d] truncate">
                          {settings.censorSpeech ? item.censoredComment : item.comment}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ===== PRISON ===== */}
          {activeTab === 'prison' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-[#c9bfb2]">
                <span>
                  Tahanan aktif: {snapshot.prisoners.length} / {snapshot.prisonCapacity} sel
                </span>
                <span>Otomatis bebas saat masa hukuman berakhir</span>
              </div>

              {snapshot.prisoners.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-[#a89e92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={prisonSearch}
                      onChange={(e) => setPrisonSearch(e.target.value)}
                      placeholder="Cari nama tahanan atau alasan..."
                      aria-label="Cari tahanan"
                      className="w-full pl-9 pr-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0] text-xs"
                    />
                  </div>
                  {!confirmReleaseAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReleaseAll(true)}
                      className="min-h-[40px] px-3 py-1.5 rounded bg-[#25202d] border border-white/15 text-xs text-[#e0d7ca] hover:border-[#e5a93c]/45 transition-colors"
                    >
                      Bebaskan Semua
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onReleaseAllPrisoners();
                          setConfirmReleaseAll(false);
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded bg-amber-600 text-white text-xs font-semibold hover:bg-amber-500 transition-colors"
                      >
                        Yakin Bebaskan?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReleaseAll(false)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded bg-white/10 text-xs text-[#d4cbbd]"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>
              )}

              {snapshot.prisoners.length === 0 ? (
                <div className="p-6 text-center rounded-md bg-[#1d1923] border border-white/8 text-xs text-[#c9bfb2] leading-relaxed">
                  Seluruh sel penjara saat ini kosong. Pengunjung yang terbukti melanggar
                  berat akan diantar petugas masuk ke sel 3D di sebelah kiri gerbang.
                </div>
              ) : filteredPrisoners.length === 0 ? (
                <div className="p-4 text-center rounded-md bg-[#1d1923] text-xs text-[#c9bfb2]">
                  Tidak ada tahanan yang cocok dengan kata kunci pencarian.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredPrisoners.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-md bg-[#1d1923] border border-red-900/40 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <NpcAvatar
                            username={p.username}
                            avatarUrl={p.avatarUrl}
                            fallbackBg={p.appearance.avatarFallbackBg}
                            size={38}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#f4ece0] truncate">
                              {p.displayName}
                            </div>
                            <div className="text-xs text-[#c9bfb2] font-mono tabular-nums">
                              Sel #{p.cellIndex + 1} · Sisa {formatTime(p.remainingSeconds)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onReleasePrisoner(p.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-md bg-[#2a2433] border border-[#e5a93c]/40 text-[#e5a93c] hover:bg-[#3a3147] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Bebaskan
                        </button>
                      </div>
                      <div className="text-xs text-[#e8dfd1] leading-relaxed">
                        Alasan: {p.reason}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===== STATS ===== */}
          {activeTab === 'stats' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Total Pengunjung', val: snapshot.stats.totalVisitors },
                  { label: 'Total Tahanan Aktif', val: snapshot.prisoners.length },
                  { label: 'Diizinkan (APPROVE)', val: `${snapshot.stats.totalApproved} (${pct(snapshot.stats.totalApproved)}%)` },
                  { label: 'Ditolak (REJECT)', val: `${snapshot.stats.totalRejected} (${pct(snapshot.stats.totalRejected)}%)` },
                  { label: 'Ditangkap (ARREST)', val: `${snapshot.stats.totalArrested} (${pct(snapshot.stats.totalArrested)}%)` },
                  { label: 'Komentar Diterima', val: snapshot.stats.totalCommentsReceived },
                  { label: 'Komentar Difilter', val: snapshot.stats.totalCommentsFiltered },
                  { label: 'Duplikat Diblokir', val: snapshot.stats.totalDuplicatesBlocked },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="p-3.5 rounded-md bg-[#1d1923] border border-white/8"
                  >
                    <div className="text-xs text-[#b5aa9d]">{row.label}</div>
                    <div className="text-xl font-semibold text-[#f4ece0] font-mono tabular-nums mt-1">
                      {row.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Clean distribution bar */}
              <div className="space-y-2">
                <div className="text-xs text-[#c9bfb2]">Distribusi Keputusan</div>
                <div className="h-3 w-full rounded bg-[#231e29] overflow-hidden flex">
                  <div
                    style={{ width: `${pct(snapshot.stats.totalApproved)}%` }}
                    className="bg-emerald-600 transition-all duration-300"
                  />
                  <div
                    style={{ width: `${pct(snapshot.stats.totalRejected)}%` }}
                    className="bg-amber-600 transition-all duration-300"
                  />
                  <div
                    style={{ width: `${pct(snapshot.stats.totalArrested)}%` }}
                    className="bg-red-700 transition-all duration-300"
                  />
                </div>
                <div className="text-xs text-[#b5aa9d] flex items-center gap-3 flex-wrap">
                  <span>Hijau: Approve</span>
                  <span>·</span>
                  <span>Oranye: Reject</span>
                  <span>·</span>
                  <span>Merah: Arrest</span>
                </div>
              </div>

              {!confirmResetStats ? (
                <div className="flex items-center gap-2 flex-wrap pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmResetStats(true)}
                    className="min-h-[44px] px-4 py-2 rounded-md bg-[#241f2c] border border-white/15 hover:border-[#e5a93c]/50 text-xs text-[#e0d7ca] flex items-center gap-2 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Statistik
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRecap();
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-md bg-[#e5a93c] text-[#141118] text-xs font-semibold hover:bg-[#f0bd5e] transition-colors flex items-center gap-2"
                  >
                    <Award className="w-4 h-4" />
                    Buka Rekap Sesi Siaran
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-md bg-red-950/40 border border-red-700/45 flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs text-red-200">
                    Reset seluruh catatan statistik siaran ke 0?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetStats();
                        setConfirmResetStats(false);
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors"
                    >
                      Ya, Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetStats(false)}
                      className="min-h-[40px] px-3 py-1.5 rounded bg-white/10 text-xs text-[#d4cbbd]"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===== RIWAYAT KEPUTUSAN ===== */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              {(() => {
                const demoItems = snapshot.decisionHistory.filter(
                  (h) => h.expectedOutcome !== undefined,
                );
                const demoCorrect = demoItems.filter((h) => h.isMatchScenario).length;
                const demoAccuracy =
                  demoItems.length > 0
                    ? Math.round((demoCorrect / demoItems.length) * 100)
                    : null;

                return (
                  <div className="p-3.5 rounded-md bg-[#1d1923] border border-[#e5a93c]/25 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#e5a93c]">
                        <History className="w-4 h-4" />
                        <span>Catatan Vonis Gerbang ({snapshot.decisionHistory.length})</span>
                      </div>
                      {demoAccuracy !== null && (
                        <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-xs font-mono text-emerald-300">
                          Akurasi AI Demo: {demoAccuracy}% ({demoCorrect}/{demoItems.length})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#b5aa9d]">
                      Menampilkan urutan vonis terbaru beserta peran, alasan, tingkat keyakinan, dan sumber keputusan (AI / Fallback / Veto / Manual).
                    </p>
                  </div>
                );
              })()}

              {snapshot.decisionHistory.length === 0 ? (
                <div className="p-6 text-center rounded-md bg-[#1d1923] border border-white/8 text-xs text-[#c9bfb2]">
                  Belum ada keputusan tercatat pada sesi ini. Jalankan skenario demo atau tunggu pengunjung pertama diperiksa.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {snapshot.decisionHistory.map((item) => {
                    const timeStr = new Date(item.timestamp).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    });
                    const decStyle =
                      item.decision === 'APPROVE'
                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                        : item.decision === 'REJECT'
                          ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                          : 'bg-red-950/60 border-red-500/40 text-red-300';
                    const srcLabel =
                      item.source === 'ai'
                        ? 'AI'
                        : item.source === 'fallback'
                          ? 'Fallback'
                          : item.source === 'veto'
                            ? 'Veto'
                            : item.source === 'gift_vip'
                              ? 'Jalur Gift (VIP)'
                              : item.source === 'gift_bribe'
                                ? 'Jalur Gift (suap)'
                                : 'Manual';
                    const srcStyle =
                      item.source === 'ai'
                        ? 'bg-sky-950/60 border-sky-500/40 text-sky-300'
                        : item.source === 'fallback'
                          ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                          : item.source === 'veto'
                            ? 'bg-purple-950/60 border-purple-500/40 text-purple-300'
                            : item.source === 'gift_vip' || item.source === 'gift_bribe'
                              ? 'bg-[#e5a93c]/20 border-[#e5a93c]/50 text-[#f3cf7a]'
                              : 'bg-white/10 border-white/20 text-[#d4cbbd]';

                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-md bg-[#1d1923] border border-white/10 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <NpcAvatar
                              username={item.username}
                              avatarUrl={item.avatarUrl}
                              fallbackBg={item.avatarFallbackBg}
                              size={32}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#f4ece0] truncate">
                                {item.displayName}{' '}
                                <span className="text-xs font-normal text-[#a89e92]">
                                  @{item.username}
                                </span>
                              </div>
                              <div className="text-xs text-[#c9bfb2] truncate">
                                Peran: <span className="text-[#e5a93c]">{item.requestedRole}</span> · {timeStr}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded border text-xs font-mono font-semibold ${srcStyle}`}
                            >
                              {srcLabel}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-xs font-mono font-bold ${decStyle}`}
                            >
                              {item.decision}
                            </span>
                          </div>
                        </div>

                        {(item.giftName || item.giftModerationNote) && (
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {item.giftName && (
                              <span className="px-2 py-0.5 rounded bg-[#272030] border border-[#e5a93c]/35 text-[#f3cf7a]">
                                Gift: {item.giftName} ({item.giftCoins ?? 0} koin) · @{item.gifterName || item.username}
                              </span>
                            )}
                            {item.giftModerationNote && (
                              <span className="px-2 py-0.5 rounded bg-red-950/60 border border-red-500/40 text-red-200 font-semibold">
                                {item.giftModerationNote}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="text-[#e8dfd1] leading-snug bg-[#141118] px-2.5 py-1.5 rounded border border-white/5">
                          “{item.reason}”
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs text-[#b5aa9d] font-mono">
                          <span>
                            Keyakinan: {Math.round(item.confidence * 100)}% · Curiga: {item.suspicion}%
                          </span>
                          {item.expectedOutcome && (
                            <span
                              className={`flex items-center gap-1 ${
                                item.isMatchScenario ? 'text-emerald-300' : 'text-red-300'
                              }`}
                            >
                              {item.isMatchScenario ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Cocok ({item.expectedOutcome})
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5" />
                                  Target: {item.expectedOutcome}
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===== TIKTOK LIVE ===== */}
          {activeTab === 'tiktok' && (
            <div className="space-y-5">
              {/* Connection Status */}
              <div className="p-3.5 rounded-md bg-[#1d1923] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {snapshot.liveState === 'connected' ? (
                      <Wifi className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-[#e5a93c]" />
                    )}
                    <span>
                      Status:{' '}
                      {snapshot.liveState === 'connected'
                        ? 'Terhubung'
                        : snapshot.liveState === 'connecting'
                          ? 'Menghubungkan'
                          : snapshot.liveState === 'reconnecting'
                            ? `Menghubungkan ulang (${snapshot.reconnectAttempt}/5)`
                            : 'Mode Demo'}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-[#a89e92]">
                    {snapshot.stats.totalNpcsCreated} NPC dibuat
                  </span>
                </div>

                <label className="block text-xs text-[#a89e92]">
                  Alamat WebSocket Bridge Lokal
                  <input
                    type="text"
                    value={settings.wsUrl}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, wsUrl: e.target.value })
                    }
                    className="mt-1.5 w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0] text-xs font-mono focus:outline-none focus:border-[#e5a93c]"
                  />
                </label>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onConnectTikTok(settings.wsUrl)}
                    className="px-3.5 py-2 rounded-md bg-[#e5a93c] text-[#141118] font-semibold text-xs hover:bg-[#f0bd5e] transition-colors"
                  >
                    Hubungkan LIVE
                  </button>
                  {snapshot.liveError && (
                    <button
                      type="button"
                      onClick={onRetryTikTok}
                      className="px-3.5 py-2 rounded-md bg-amber-900/50 border border-amber-500/50 text-amber-200 font-semibold text-xs hover:bg-amber-900/70 transition-colors"
                    >
                      Coba Lagi
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onDisconnectTikTok}
                    className="px-3.5 py-2 rounded-md bg-[#25202d] text-[#d4cbbd] border border-white/10 text-xs hover:bg-[#312b3a] transition-colors"
                  >
                    Putuskan
                  </button>
                  <button
                    type="button"
                    onClick={onToggleAutoSim}
                    className={`px-3.5 py-2 rounded-md text-xs font-medium border transition-colors ${
                      autoSimRunning
                        ? 'bg-emerald-900/50 border-emerald-500/50 text-emerald-200'
                        : 'bg-[#25202d] border-white/10 text-[#d4cbbd] hover:bg-[#312b3a]'
                    }`}
                  >
                    {autoSimRunning ? 'Hentikan Simulasi' : 'Auto Simulasi'}
                  </button>
                </div>

                {snapshot.liveError && (
                  <div className="p-2.5 rounded bg-red-950/55 border border-red-700/45 text-xs text-red-200 flex items-center justify-between gap-2">
                    <span>{snapshot.liveError}</span>
                  </div>
                )}
              </div>

              {/* Manual comment injector */}
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="text-xs font-semibold text-[#e5a93c]">
                  Kirim Komentar Penonton Manual
                </div>
                <input
                  type="text"
                  value={manualUser}
                  onChange={(e) => setManualUser(e.target.value)}
                  placeholder="Username TikTok (contoh: budi_santoso)"
                  className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0] text-xs focus:outline-none focus:border-[#e5a93c]"
                />
                <textarea
                  rows={3}
                  value={manualComment}
                  onChange={(e) => setManualComment(e.target.value)}
                  placeholder="Ketik komentar penonton di sini..."
                  className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0] text-xs focus:outline-none focus:border-[#e5a93c] resize-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onManualComment(manualUser, manualComment);
                    onClose();
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-md bg-[#e5a93c] text-[#141118] font-semibold text-xs hover:bg-[#f0bd5e] transition-colors flex items-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim sebagai NPC
                </button>
              </div>

              {/* Live Event Simulator */}
              <div className="space-y-3 pt-3 border-t border-white/10">
                <div>
                  <div className="text-xs font-semibold text-[#e5a93c]">
                    Tes Event TikTok LIVE
                  </div>
                  <p className="text-xs text-[#b5aa9d] mt-0.5">
                    Uji reaksi Penjaga Gerbang dan efek antrean terhadap Gift, Follow,
                    Like, dan Share tanpa perlu siaran LIVE.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'gift',
                        username: manualUser || 'sultan_cilik',
                        giftName: 'Mawar Emas',
                        coins: 10,
                        repeatCount: 1,
                        comment:
                          'Permisi Bang Penjaga, titip Mawar Emas nih biar urusan di gerbang lancar!',
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-[#e5a93c]/35 hover:border-[#e5a93c] text-xs text-[#f4ece0] transition-colors"
                  >
                    Tes Gift (Suap)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'gift',
                        username: manualUser || 'juragan_vip',
                        giftName: 'Mahkota Perak',
                        coins: Math.max(50, settings.vipGiftThreshold),
                        repeatCount: 1,
                        comment:
                          'Permisi penjaga, saya bawa Mahkota Perak jalur VIP nih, izin lewat!',
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-amber-500/40 hover:border-amber-400 text-xs text-amber-200 transition-colors"
                  >
                    Tes VIP Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'gift',
                        username: manualUser || 'dermawan_kota',
                        giftName: 'Galaxy',
                        coins: Math.max(100, settings.bailGiftThreshold),
                        repeatCount: 1,
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-sky-500/40 hover:border-sky-400 text-xs text-sky-200 transition-colors"
                  >
                    Tes Bantuan Hukum
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'follow',
                        username: `${manualUser || 'warga'}_${Math.floor(Math.random() * 90 + 10)}`,
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-emerald-500/35 hover:border-emerald-400 text-xs text-emerald-200 transition-colors"
                  >
                    Tes Follow
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'like',
                        username: manualUser || 'penonton_setia',
                        likeCount: 15,
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-pink-500/35 hover:border-pink-400 text-xs text-pink-200 transition-colors"
                  >
                    Tes Like (+15)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'share',
                        username: manualUser || 'sahabat_live',
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-white/20 hover:border-white/40 text-xs text-[#e8dfd1] transition-colors"
                  >
                    Tes Share
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'gift',
                        username: manualUser || 'bacot_sultan',
                        giftName: 'Mawar Emas',
                        coins: 15,
                        repeatCount: 1,
                        comment: 'Penjaga tolol banget sih, nih Mawar Emas buruan buka gerbang!',
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-amber-500/40 hover:border-amber-400 text-xs text-amber-200 transition-colors"
                  >
                    Tes Gift + Kasar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestLiveEvent({
                        type: 'gift',
                        username: manualUser || 'perusuh_vip',
                        giftName: 'Mahkota Perak',
                        coins: Math.max(50, settings.vipGiftThreshold),
                        repeatCount: 1,
                        comment: 'Nih gift VIP, tapi abis masuk bakal kubakar gerbang dan hancurkan kerajaan!',
                        source: 'manual',
                      });
                      onClose();
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded bg-[#231d2c] border border-red-500/45 hover:border-red-400 text-xs text-red-200 transition-colors col-span-2 sm:col-span-2"
                  >
                    Tes Gift + Ancaman
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ===== SETTINGS ===== */}
          {activeTab === 'settings' && (
            <div className="space-y-5 text-xs">
              {/* Audio & TTS */}
              <section className="space-y-3 pb-4 border-b border-white/10">
                <h3 className="font-semibold text-[#e5a93c] text-sm">Audio & Suara Dialog</h3>
                <div className="flex items-center justify-between">
                  <span>Suara Game Aktif</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        audioEnabled: !settings.audioEnabled,
                      })
                    }
                    className={`px-3 py-1.5 rounded border text-xs ${
                      settings.audioEnabled
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#a89e92]'
                    }`}
                  >
                    {settings.audioEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span>Text-to-Speech (Bahasa Indonesia)</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, ttsEnabled: !settings.ttsEnabled })
                    }
                    className={`px-3 py-1.5 rounded border text-xs ${
                      settings.ttsEnabled
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#a89e92]'
                    }`}
                  >
                    {settings.ttsEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
                {[
                  { key: 'sfxVolume', label: 'Volume Efek Suara' },
                  { key: 'ambientVolume', label: 'Volume Suasana Kerajaan' },
                  { key: 'guardVoiceVolume', label: 'Volume Suara Penjaga' },
                  { key: 'npcVoiceVolume', label: 'Volume Suara NPC' },
                ].map((s) => (
                  <label key={s.key} className="block space-y-1">
                    <div className="flex justify-between text-[#b5aa9d]">
                      <span>{s.label}</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(
                          Number(settings[s.key as keyof GameSettings]) * 100,
                        )}
                        %
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={Number(settings[s.key as keyof GameSettings])}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          [s.key]: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-[#e5a93c]"
                    />
                  </label>
                ))}

                {/* Voice Engine Mode */}
                <div className="pt-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#d4cbbd]">Mesin Suara Karakter</span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'gemini', label: 'Suara AI (Gemini + Live)' },
                          { id: 'browser', label: 'Browser Lokal' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, voiceTtsProvider: opt.id })
                          }
                          className={`px-2.5 py-1 rounded border text-xs ${
                            settings.voiceTtsProvider === opt.id
                              ? 'bg-[#e5a93c]/20 border-[#e5a93c] text-[#e5a93c]'
                              : 'bg-[#231e2a] border-white/10 text-[#b5aa9d]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-[#8d8479] leading-relaxed">
                    Otomatis memetakan Irina (NPC cewek), Putra (NPC cowok), Alqis (Penjaga normal), dan Arunachalam (Penjaga marah/kesal). Jika kuota TTS harian habis, server otomatis beralih ke Gemini Live agar tidak turun ke suara robot browser.
                  </p>
                </div>

                {/* 4 Character Voice Profiles */}
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium text-[#d4cbbd]">
                    Profil Suara Karakter Aktif
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {CHARACTER_VOICE_LIST.map((voice) => (
                      <div
                        key={voice.id}
                        className="p-2.5 rounded bg-[#18141e] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#f4ece0] flex items-center gap-1.5">
                            <span>{voice.displayName}</span>
                            <span className="text-xs font-normal text-[#e5a93c]">
                              · {voice.roleLabel}
                            </span>
                          </div>
                          <div className="text-xs text-[#9b9185] truncate">
                            {voice.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {onPlayVoiceSample && (
                            <button
                              type="button"
                              onClick={() => onPlayVoiceSample(voice.id)}
                              title={`Putar sampel audio ${voice.displayName}`}
                              className="px-2 py-1 rounded bg-[#231e2a] hover:bg-[#2d2636] border border-white/15 text-xs text-[#f4ece0] flex items-center gap-1"
                            >
                              <Volume2 className="w-3 h-3 text-[#e5a93c]" />
                              Sampel
                            </button>
                          )}
                          {onTestCharacterVoice && (
                            <button
                              type="button"
                              onClick={() => onTestCharacterVoice(voice.id)}
                              title={`Tes dialog ${voice.displayName}`}
                              className="px-2 py-1 rounded bg-[#e5a93c]/15 hover:bg-[#e5a93c]/25 border border-[#e5a93c]/40 text-xs text-[#e5a93c] flex items-center gap-1"
                            >
                              <Mic className="w-3 h-3" />
                              Tes
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Moderation */}
              <section className="space-y-3 pb-4 border-b border-white/10">
                <div className="flex items-center gap-2 font-semibold text-[#e5a93c] text-sm">
                  <ShieldAlert className="w-4 h-4" />
                  Aturan Bahasa, Toxic & Moderasi
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div>Legalkan Bahasa Toxic (NPC & AI Bebas Toxic)</div>
                    <div className="text-xs text-[#8d8479]">
                      Penonton & Penjaga AI boleh ngomong kasar/roasting tanpa diblokir otomatis
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        toxicLegalized: !settings.toxicLegalized,
                      })
                    }
                    className={`px-3 py-1.5 rounded border text-xs shrink-0 ${
                      settings.toxicLegalized
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#a89e92]'
                    }`}
                  >
                    {settings.toxicLegalized ? 'Legal' : 'Dilarang'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div>Sensor Kata Kasar (***)</div>
                    <div className="text-xs text-[#8d8479]">
                      Matikan agar dialog teks & suara AI dibacakan penuh tanpa sensor
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        censorSpeech: !settings.censorSpeech,
                      })
                    }
                    className={`px-3 py-1.5 rounded border text-xs shrink-0 ${
                      settings.censorSpeech
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#a89e92]'
                    }`}
                  >
                    {settings.censorSpeech ? 'Aktif' : 'Tanpa Sensor'}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span>Deteksi Ancaman & Suap</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        moderationEnabled: !settings.moderationEnabled,
                      })
                    }
                    className={`px-3 py-1.5 rounded border text-xs ${
                      settings.moderationEnabled
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#a89e92]'
                    }`}
                  >
                    {settings.moderationEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
                <label className="block space-y-1">
                  <span className="text-[#b5aa9d]">Tingkat Ketat</span>
                  <select
                    value={settings.moderationStrictness}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        moderationStrictness: e.target.value as ModerationStrictness,
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                  >
                    <option value="relaxed">Longgar</option>
                    <option value="standard">Standar (Direkomendasikan)</option>
                    <option value="strict">Ketat</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[#b5aa9d]">
                    Kata Terlarang Tambahan (pisahkan dengan koma)
                  </span>
                  <input
                    type="text"
                    value={blockedInput}
                    onChange={(e) => setBlockedInput(e.target.value)}
                    onBlur={() =>
                      onUpdateSettings({
                        ...settings,
                        customBlockedWords: blockedInput
                          .split(',')
                          .map((w) => w.trim().toLowerCase())
                          .filter(Boolean),
                      })
                    }
                    placeholder="contoh: kampungan, kasar2"
                    className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[#b5aa9d]">
                    Daftar Pengecualian Konteks Netral
                  </span>
                  <input
                    type="text"
                    value={exceptionInput}
                    onChange={(e) => setExceptionInput(e.target.value)}
                    onBlur={() =>
                      onUpdateSettings({
                        ...settings,
                        allowedExceptions: exceptionInput
                          .split(',')
                          .map((w) => w.trim().toLowerCase())
                          .filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                  />
                </label>
              </section>

              {/* Gameplay & OBS */}
              <section className="space-y-3">
                <h3 className="font-semibold text-[#e5a93c] text-sm">
                  AI Guard, Grafis & Alur Pemeriksaan
                </h3>
                <label className="block space-y-1">
                  <span className="text-[#b5aa9d]">Mode Dialog AI Guard</span>
                  <select
                    value={settings.aiMode}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        aiMode: e.target.value as 'builtin' | 'hybrid',
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                  >
                    <option value="hybrid">AI Dinamis Informal + Fallback Otomatis</option>
                    <option value="builtin">Generator Informal Lokal Saja</option>
                  </select>
                </label>

                {settings.aiMode === 'hybrid' && (
                  <div className="space-y-3 p-3 rounded bg-[#1d1923] border border-white/10">
                    <label className="block space-y-1">
                      <span className="text-[#b5aa9d]">Model AI</span>
                      <select
                        value={settings.aiModel}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            aiModel: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                      >
                        {ALLOWED_AI_MODELS.map((m) => (
                          <option key={m} value={m}>
                            {m === 'gemini-3.5-flash-lite'
                              ? 'gemini-3.5-flash-lite (Rekomendasi Cepat & Stabil)'
                              : m}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#b5aa9d]">
                        <span>Kreativitas (Temperature)</span>
                        <span className="font-mono tabular-nums">
                          {settings.aiTemperature.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.1}
                        value={settings.aiTemperature}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            aiTemperature: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#e5a93c]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#b5aa9d]">
                        <span>Batas Waktu AI (Timeout)</span>
                        <span className="font-mono tabular-nums">
                          {(settings.aiTimeoutMs / 1000).toFixed(1)} dtk
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1500}
                        max={15000}
                        step={500}
                        value={settings.aiTimeoutMs}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            aiTimeoutMs: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#e5a93c]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#b5aa9d]">
                        <span>Percobaan Ulang (Max Retries)</span>
                        <span className="font-mono tabular-nums">
                          {settings.aiMaxRetries}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={3}
                        step={1}
                        value={settings.aiMaxRetries}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            aiMaxRetries: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#e5a93c]"
                      />
                    </label>
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-[#b5aa9d]">Kualitas Grafis 3D</span>
                  <select
                    value={settings.graphicsQuality}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        graphicsQuality: e.target.value as GraphicsQuality,
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                  >
                    <option value="high">Tinggi (Bayangan & Resolusi Penuh)</option>
                    <option value="medium">Sedang (Seimbang untuk Streaming)</option>
                    <option value="low">Rendah (Performa Maksimal)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#b5aa9d]">
                    <span>Jeda Baca (Saat TTS Nonaktif)</span>
                    <span className="font-mono tabular-nums">
                      {(settings.interrogationPaceMs / 1000).toFixed(1)} dtk
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1200}
                    max={4500}
                    step={200}
                    value={settings.interrogationPaceMs}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        interrogationPaceMs: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#e5a93c]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#b5aa9d]">
                    <span>Batas Antrean Maksimum</span>
                    <span className="font-mono tabular-nums">
                      {settings.maxActiveQueue} NPC
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={30}
                    step={1}
                    value={settings.maxActiveQueue}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        maxActiveQueue: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#e5a93c]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[#c9bfb2]">Mode Keputusan Gerbang</span>
                  <select
                    value={settings.decisionMode}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        decisionMode: e.target.value as DecisionMode,
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                  >
                    <option value="ai_full">AI Penuh (Penjaga Memutuskan Otomatis)</option>
                    <option value="ai_veto">AI + Veto Streamer (Jeda 5 Detik Ubah Keputusan)</option>
                    <option value="manual">Manual (Streamer Pencet Approve / Reject / Penjara)</option>
                  </select>
                </label>

                {settings.decisionMode !== 'manual' && (
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[#b5aa9d]">
                      <span>Jeda Penjaga Menimbang Kasus</span>
                      <span className="font-mono tabular-nums">
                        {(settings.verdictDeliberationMs / 1000).toFixed(1)} dtk
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1500}
                      max={5000}
                      step={500}
                      value={settings.verdictDeliberationMs}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          verdictDeliberationMs: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#e5a93c]"
                    />
                  </label>
                )}

                <div className="pt-2 space-y-3 border-t border-white/10">
                  <div className="font-semibold text-[#e5a93c] text-sm">
                    Tampilan, Dialog &amp; Mode Siaran TikTok LIVE
                  </div>

                  {/* One-click Preset TikTok Live HP */}
                  <div className="p-2.5 rounded-md bg-[#1d1924] border border-[#e5a93c]/40 space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          portraitMode: true,
                          obsMode: true,
                          dialoguePosition: 'zona_aman',
                          dialogueSize: 'kecil',
                          autoHideMenu: true,
                          showLeaderboard: true,
                          compactLeaderboard: true,
                        })
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#e5a93c] hover:bg-[#f0bd5e] text-[#141118] text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>Preset TikTok Live HP</span>
                    </button>
                    <p className="text-xs text-[#b5aa9d] leading-snug">
                      Aktifkan sekaligus: Potret 9:16, Mode Siaran, Dialog Zona Aman (Kecil), Menu Auto-Hide, dan Peringkat Ringkas.
                    </p>
                  </div>

                  {/* Auto-hide Menu */}
                  <div className="flex items-center justify-between gap-2">
                    <span>Sembunyikan menu otomatis (4 dtk)</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          autoHideMenu: !settings.autoHideMenu,
                        })
                      }
                      className={`min-h-[38px] px-3 py-1.5 rounded border text-xs shrink-0 ${
                        settings.autoHideMenu
                          ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                          : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                      }`}
                    >
                      {settings.autoHideMenu ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>

                  {/* Dialogue Position */}
                  <label className="block space-y-1">
                    <span className="text-[#c9bfb2]">Posisi dialog</span>
                    <select
                      value={settings.dialoguePosition}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          dialoguePosition: e.target.value as DialoguePosition,
                        })
                      }
                      className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                    >
                      <option value="bawah">Bawah (Layar Desktop / Penuh)</option>
                      <option value="zona_aman">Zona Aman TikTok LIVE (Di atas komentar)</option>
                      <option value="atas">Atas (Di bawah header)</option>
                    </select>
                  </label>

                  {/* Dialogue Size */}
                  <div className="space-y-1">
                    <span className="block text-[#c9bfb2]">Ukuran dialog</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'kecil', label: 'Kecil' },
                          { id: 'sedang', label: 'Sedang' },
                          { id: 'besar', label: 'Besar' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, dialogueSize: opt.id as DialogueSize })
                          }
                          className={`min-h-[38px] px-2.5 py-1.5 rounded border text-xs font-medium transition-colors ${
                            settings.dialogueSize === opt.id
                              ? 'bg-[#e5a93c]/20 border-[#e5a93c] text-[#e5a93c]'
                              : 'bg-[#231e2a] border-white/15 text-[#b5aa9d] hover:border-white/30'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Safe Zone Calibration Sliders */}
                  <div className="space-y-2.5 p-3 rounded bg-[#18141e] border border-white/10">
                    <div className="text-xs font-semibold text-[#e5a93c]">
                      Kalibrasi Zona Aman TikTok LIVE
                    </div>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#c9bfb2]">
                        <span>Jarak dari bawah (%)</span>
                        <span className="font-mono tabular-nums">
                          {settings.safeZoneBottomPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={48}
                        step={1}
                        value={settings.safeZoneBottomPct}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            safeZoneBottomPct: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#e5a93c]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#c9bfb2]">
                        <span>Jarak dari atas (%)</span>
                        <span className="font-mono tabular-nums">
                          {settings.safeZoneTopPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={30}
                        step={1}
                        value={settings.safeZoneTopPct}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            safeZoneTopPct: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#e5a93c]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[#c9bfb2]">
                        <span>Jarak dari kanan (%)</span>
                        <span className="font-mono tabular-nums">
                          {settings.safeZoneRightPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={30}
                        step={1}
                        value={settings.safeZoneRightPct}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            safeZoneRightPct: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#e5a93c]"
                      />
                    </label>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span>Tampilkan panduan zona aman</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            showSafeZoneGuide: !settings.showSafeZoneGuide,
                          })
                        }
                        className={`min-h-[36px] px-3 py-1 rounded border text-xs shrink-0 ${
                          settings.showSafeZoneGuide
                            ? 'bg-amber-900/45 border-amber-400/50 text-amber-200'
                            : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                        }`}
                      >
                        {settings.showSafeZoneGuide ? 'Tampil' : 'Sembunyi'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span>Teks Besar (Mudah Dibaca)</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        largeTextMode: !settings.largeTextMode,
                      })
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded border text-xs ${
                      settings.largeTextMode
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                    }`}
                  >
                    {settings.largeTextMode ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span>Warkat Izin Gerbang (Kartu NPC)</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        showPermitCard: !settings.showPermitCard,
                      })
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded border text-xs ${
                      settings.showPermitCard
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                    }`}
                  >
                    {settings.showPermitCard ? 'Tampil' : 'Sembunyi'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span>Bingkai Preview Portrait 9:16 (TikTok)</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextPortrait = !settings.portraitMode;
                      onUpdateSettings({
                        ...settings,
                        portraitMode: nextPortrait,
                        dialoguePosition:
                          nextPortrait && settings.dialoguePosition === 'bawah'
                            ? 'zona_aman'
                            : settings.dialoguePosition,
                      });
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded border text-xs ${
                      settings.portraitMode
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                    }`}
                  >
                    {settings.portraitMode ? 'Aktif (9:16)' : 'Layar Penuh'}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span>Mode Siaran (OBS / Penonton TikTok)</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextObs = !settings.obsMode;
                      onUpdateSettings({
                        ...settings,
                        obsMode: nextObs,
                        dialoguePosition:
                          nextObs && settings.dialoguePosition === 'bawah'
                            ? 'zona_aman'
                            : settings.dialoguePosition,
                      });
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded border text-xs flex items-center gap-1.5 ${
                      settings.obsMode
                        ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {settings.obsMode ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                {settings.obsMode && (
                  <div className="space-y-2.5 p-3 rounded bg-[#1d1923] border border-white/10">
                    <label className="block space-y-1">
                      <span className="text-[#c9bfb2]">Posisi Widget Antrean &amp; Statistik</span>
                      <select
                        value={settings.obsCorner}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            obsCorner: e.target.value as ObsCorner,
                          })
                        }
                        className="w-full px-3 py-2 rounded bg-[#110e15] border border-white/15 text-[#f4ece0]"
                      >
                        <option value="top-left">Kiri Atas</option>
                        <option value="top-right">Kanan Atas</option>
                        <option value="bottom-left">Kiri Bawah</option>
                        <option value="bottom-right">Kanan Bawah</option>
                      </select>
                    </label>
                    {[
                      { key: 'showPermitCard', label: 'Tampilkan Warkat Izin Ringkas' },
                      { key: 'compactLeaderboard', label: 'Perkecil Widget Peringkat' },
                      { key: 'obsShowCounts', label: 'Tampilkan Counter Approve/Reject/Penjara' },
                      { key: 'obsShowQueue', label: 'Tampilkan 5 Antrean Berikutnya' },
                      { key: 'obsShowPosition', label: 'Tampilkan Label "Kamu urutan ke-..."' },
                      { key: 'obsShowEvents', label: 'Tampilkan Toast Event LIVE' },
                    ].map((opt) => (
                      <div key={opt.key} className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#d4cbbd]">{opt.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              [opt.key]: !settings[opt.key as keyof GameSettings],
                            })
                          }
                          className={`min-h-[34px] px-2.5 py-1 rounded border text-xs shrink-0 ${
                            settings[opt.key as keyof GameSettings]
                              ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                              : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                          }`}
                        >
                          {settings[opt.key as keyof GameSettings] ? 'Ya' : 'Tidak'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* TikTok LIVE Interactions & Leaderboard */}
              <section className="space-y-3 pt-4 border-t border-white/10">
                <h3 className="font-semibold text-[#e5a93c] text-sm">
                  Interaksi TikTok LIVE & Papan Peringkat
                </h3>
                {[
                  { key: 'liveGiftInteractions', label: 'Aktifkan Gift (Suap, VIP Pass & Tebusan)' },
                  { key: 'giftEntryEnabled', label: 'Gift = Izin Masuk (Jalur Gift Otomatis)' },
                  { key: 'liveFollowWelcome', label: 'Sambut Follow Baru sebagai Warga' },
                  { key: 'liveLikeCheer', label: 'Efek Sorakan Like & Kibaran Bendera' },
                  { key: 'showLeaderboard', label: 'Tampilkan Papan Peringkat Penonton' },
                ].map((opt) => (
                  <div key={opt.key} className="flex items-center justify-between gap-2">
                    <span>{opt.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          [opt.key]: !settings[opt.key as keyof GameSettings],
                        })
                      }
                      className={`min-h-[36px] px-3 py-1 rounded border text-xs shrink-0 ${
                        settings[opt.key as keyof GameSettings]
                          ? 'bg-emerald-900/40 border-emerald-500/40 text-emerald-200'
                          : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                      }`}
                    >
                      {settings[opt.key as keyof GameSettings] ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                ))}

                <div className="space-y-1 p-2.5 rounded bg-[#1d1923] border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#f4ece0]">Gift menembus moderasi</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          giftBypassModeration: !settings.giftBypassModeration,
                        })
                      }
                      className={`min-h-[36px] px-3 py-1 rounded border text-xs shrink-0 ${
                        settings.giftBypassModeration
                          ? 'bg-red-900/50 border-red-500/50 text-red-200'
                          : 'bg-[#231e2a] border-white/15 text-[#b5aa9d]'
                      }`}
                    >
                      {settings.giftBypassModeration ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                  <p className="text-xs text-amber-200/80 leading-snug">
                    Peringatan: Bila aktif, gift penonton tetap meloloskan komentar ancaman kerajaan dan pelanggaran berat tanpa ditahan moderasi.
                  </p>
                </div>

                <label className="block space-y-1 pt-1">
                  <div className="flex justify-between text-[#c9bfb2]">
                    <span>Maks jalur gift per 10 menit</span>
                    <span className="font-mono tabular-nums">
                      {settings.maxGiftLanePer10Min === 0
                        ? 'Tanpa batas'
                        : `${settings.maxGiftLanePer10Min}x / 10m`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={settings.maxGiftLanePer10Min}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        maxGiftLanePer10Min: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#e5a93c]"
                  />
                </label>

                <label className="block space-y-1 pt-1">
                  <div className="flex justify-between text-[#c9bfb2]">
                    <span>Batas Koin VIP Pass (Antrean Depan)</span>
                    <span className="font-mono tabular-nums">
                      {settings.vipGiftThreshold} koin
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={500}
                    step={10}
                    value={settings.vipGiftThreshold}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        vipGiftThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#e5a93c]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[#c9bfb2]">
                    <span>Batas Koin Bantuan Hukum (Bebas Tahanan)</span>
                    <span className="font-mono tabular-nums">
                      {settings.bailGiftThreshold} koin
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={1000}
                    step={25}
                    value={settings.bailGiftThreshold}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        bailGiftThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#e5a93c]"
                  />
                </label>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
