import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CameraPreset,
  Decision,
  DecisionHistoryItem,
  DecisionSource,
  DemoScenario,
  EngineSnapshot,
  GameSettings,
  GameStats,
  GraphicsQuality,
  GuardAnimState,
  GuardMood,
  KingdomReputation,
  ActiveKingdomEvent,
  LeaderboardEntry,
  LiveConnectionState,
  NPCAnimState,
  PrisonerRecord,
  ScreenProjection,
  SessionRecap,
  VisitorNPC,
} from './types';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { buildKingdomWorld, KingdomWorld } from './worldBuilder';
import {
  animateGuardRig,
  animateNpcRig,
  CharacterRig,
  createRoyalGuardRig,
  createStrangerNpcRig,
  disposeCharacterRig,
} from './characters';
import {
  applyStepToMemory,
  buildInterrogationPlan,
  calculateSuspicion,
  fetchDynamicGuardLine,
  InterrogationStep,
} from './aiGuard';
import {
  CommentDeduplicator,
  sanitizeCommentInput,
  sanitizeUsername,
} from './moderation';
import {
  createNpcFromComment,
  DEMO_SCENARIOS,
  generateAppearance,
  SIMULATED_LIVE_FEED,
} from './scenarios';
import { GatekeeperAudio } from './audio';
import { CharacterVoiceId } from './voiceProfiles';
import {
  TikTokLiveBridge,
  IncomingCommentEvent,
  LiveBridgeEvent,
} from './tiktokLive';
import {
  DEFAULT_REPUTATION,
  DEFAULT_STATS,
  createDefaultRecap,
  loadActiveQueueState,
  loadLeaderboard,
  loadPrisoners,
  loadReputation,
  loadSettings,
  loadStats,
  saveActiveQueueState,
  saveLeaderboard,
  savePrisoners,
  saveReputation,
  saveStats,
} from './storage';
import { applyReputationChange } from './reputation';
import { rollRandomKingdomEvent } from './events';
import { requestGuardVerdict } from './verdict';
import { enrichVisitorProfileWithAi } from './profileComposer';
import {
  GiftLaneRateLimiter,
  evaluateGiftLaneModeration,
  composeGiftLaneReaction,
} from './giftLane';

const MAX_PRISON_CELLS = 4;
const GUARD_POS = new THREE.Vector3(1.85, 0, 2.25);
const OFFICER_HOME = new THREE.Vector3(4.9, 0, 1.5);
const INSPECT_POS = new THREE.Vector3(-0.35, 0, 3.2);
const SPAWN_POS = new THREE.Vector3(-0.35, 0, 16.5);
const ENTER_CITY_TARGET = new THREE.Vector3(0.0, 0, -12.0);

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  gate: {
    pos: new THREE.Vector3(1.6, 5.0, 14.4),
    target: new THREE.Vector3(-0.8, 1.85, 1.4),
  },
  guard: {
    pos: new THREE.Vector3(-3.8, 3.0, 7.6),
    target: new THREE.Vector3(0.8, 1.8, 2.6),
  },
  prison: {
    pos: new THREE.Vector3(-5.8, 4.4, 13.8),
    target: new THREE.Vector3(-10.2, 1.9, 5.2),
  },
  overview: {
    pos: new THREE.Vector3(13.5, 13.0, 21.0),
    target: new THREE.Vector3(-2.0, 2.0, 1.5),
  },
};

const _projVec = new THREE.Vector3();
const _stepVec = new THREE.Vector3();

interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
}

interface CrowdNpcAgent {
  rig: CharacterRig;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  speed: number;
  idleMode: NPCAnimState;
  lookTarget?: THREE.Vector3;
  phase: number;
}

type ActivePhase =
  | 'idle'
  | 'approaching'
  | 'interrogating'
  | 'deliberating'
  | 'veto_window'
  | 'awaiting_decision'
  | 'speaking_verdict'
  | 'approving_exit'
  | 'rejecting_launch'
  | 'arresting_escort'
  | 'cooldown';

export interface GatekeeperCallbacks {
  onSnapshot: (snap: EngineSnapshot) => void;
  onProjection: (proj: ScreenProjection | null) => void;
  onContextLost: (lost: boolean) => void;
  onInitProgress?: (pct: number, stage: string) => void;
  onInitError?: (message: string) => void;
}

export class GatekeeperEngine {
  private container: HTMLElement;
  private callbacks: GatekeeperCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextures;
  private world: KingdomWorld;
  private mainGuard: CharacterRig;
  private escortOfficer: CharacterRig;
  private audio = new GatekeeperAudio();
  private bridge: TikTokLiveBridge;
  private deduplicator = new CommentDeduplicator(15000);
  private giftLimiter = new GiftLaneRateLimiter();

  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsedTime = 0;
  private destroyed = false;

  // Game State
  private settings: GameSettings;
  private stats: GameStats;
  private queue: VisitorNPC[] = [];
  private activeNpc: VisitorNPC | null = null;
  private activeRig: CharacterRig | null = null;
  private queueRigs = new Map<string, CharacterRig>();
  private prisonerRigs = new Map<string, CharacterRig>();
  private prisoners: PrisonerRecord[] = [];
  private particles: ParticleBurst[] = [];
  private crowdNpcs: CrowdNpcAgent[] = [];

  private phase: ActivePhase = 'idle';
  private phaseTimer = 0;
  private interrogationSeq = 0;
  private interrogationBusy = false;
  private interrogationPlan: InterrogationStep[] = [];
  private interrogationIndex = 0;
  private interrogationPhaseLabel = 'Siap Menerima Pengunjung';
  private currentSpeaker: 'GUARD' | 'NPC' | 'SYSTEM' | null = null;
  private currentLine =
    'Gerbang siap dijaga nih! Pilih skenario atau kirim komentar buat mulai pemeriksaan.';
  private currentSubLine = '';
  private guardAnim: GuardAnimState = 'idle';
  private npcAnim: NPCAnimState = 'idle';
  private guardMood: GuardMood = 'suspicious';
  private gateOpenTarget = 0;
  private officerPos = OFFICER_HOME.clone();
  private officerAnim: NPCAnimState = 'idle';
  private activeNpcVel = new THREE.Vector3();
  private activeNpcSpin = new THREE.Vector3();
  private footstepTimer = 0;
  private verdictBanner: EngineSnapshot['verdictBanner'] = null;
  private verdictTimer = 0;
  private decisionToast: EngineSnapshot['decisionToast'] = null;
  private decisionToastTimer = 0;
  private verdictSeq = 1;
  private verdictSpeechDone = true;
  private autoDecisionRemainingMs: number | null = null;
  private autoDecisionTotalMs: number | null = null;
  private vetoCountdownRemainingMs: number | null = null;
  private vetoCountdownTotalMs: number | null = null;
  private pendingAiVerdict: EngineSnapshot['pendingAiVerdict'] = null;
  private pendingVetoCancelled = false;
  private decisionHistory: DecisionHistoryItem[] = [];
  private cameraShakeTimer = 0;
  private cameraShakeIntensity = 0;
  private liveState: LiveConnectionState = 'demo';
  private reconnectAttempt = 0;
  private liveError: string | null = null;
  private aiStatus: EngineSnapshot['aiStatus'] = 'siap';
  private aiStatusDetail = 'AI Siap';
  private lowFpsWarning: GraphicsQuality | null = null;
  private lowFpsDismissed = false;
  private fpsSampleFrames = 0;
  private fpsSampleElapsed = 0;
  private lowFpsStreak = 0;
  private activeNotice: string | null = null;
  private noticeTimer = 0;
  private obsEventToast: string | null = null;
  private obsEventToastTimer = 0;
  private windBoostTimer = 0;
  private likeAccumulator = 0;
  private leaderboard: LeaderboardEntry[] = [];
  private reputation: KingdomReputation = DEFAULT_REPUTATION;
  private activeEvent: ActiveKingdomEvent | null = null;
  private sessionRecap: SessionRecap = createDefaultRecap();
  private visitorsProcessedCount = 0;
  private autoSimTimer: number | null = null;
  private autoSimCursor = 0;
  private cellPrisonerTimer = 0;
  private cameraLerpActive = false;
  private camTargetPos = CAMERA_PRESETS.gate.pos.clone();
  private camTargetLook = CAMERA_PRESETS.gate.target.clone();
  private lastSnapshotTime = 0;
  private lastProjTime = 0;
  private releaseWalker: { rig: CharacterRig; pos: THREE.Vector3; timer: number }[] = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private pendingTimers = new Set<number>();
  private pendingProfileEnrichments = new Map<string, Promise<void>>();
  private onControlsStart = () => {
    this.cameraLerpActive = false;
  };

  constructor(container: HTMLElement, callbacks: GatekeeperCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = loadSettings();
    this.stats = loadStats();
    this.prisoners = loadPrisoners();
    this.leaderboard = loadLeaderboard();
    this.reputation = loadReputation();
    this.activeEvent = rollRandomKingdomEvent();
    this.sessionRecap = createDefaultRecap();
    this.aiStatusDetail =
      this.settings.aiMode === 'builtin'
        ? 'Mode Lokal'
        : `AI Siap (${this.settings.aiModel})`;

    this.callbacks.onInitProgress?.(12, 'Memeriksa dukungan WebGL...');

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      this.destroyed = true;
      const msg =
        err instanceof Error
          ? `Browser tidak dapat membuat konteks WebGL: ${err.message}`
          : 'Browser gagal memulai renderer WebGL 3D.';
      this.callbacks.onInitError?.(msg);
      throw err;
    }

    this.callbacks.onInitProgress?.(28, 'Menyiapkan tekstur & pencahayaan kerajaan...');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 260);
    this.camera.position.copy(CAMERA_PRESETS.gate.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.gate.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 36;
    this.controls.update();

    this.controls.addEventListener('start', this.onControlsStart);

    this.callbacks.onInitProgress?.(48, 'Membangun gerbang kota, menara & penjara 3D...');
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildKingdomWorld(this.scene, this.textures, this.isSoftwareGl);
    this.world.setAtmosphereEvent(
      this.activeEvent?.id ?? null,
      this.settings.graphicsQuality === 'low',
    );

    this.callbacks.onInitProgress?.(72, 'Menempatkan penjaga & warga kerajaan...');
    this.mainGuard = createRoyalGuardRig(this.textures.contactShadow, false);
    this.mainGuard.root.position.copy(GUARD_POS);
    this.mainGuard.root.lookAt(INSPECT_POS.x, 0, INSPECT_POS.z);
    this.scene.add(this.mainGuard.root);

    this.escortOfficer = createRoyalGuardRig(this.textures.contactShadow, true);
    this.escortOfficer.root.position.copy(OFFICER_HOME);
    this.escortOfficer.root.lookAt(INSPECT_POS.x, 0, INSPECT_POS.z);
    this.scene.add(this.escortOfficer.root);

    this.restorePrisonerRigs();
    this.spawnKingdomCrowd();
    this.applyGraphicsQuality(this.settings.graphicsQuality);

    this.bridge = new TikTokLiveBridge(
      (evt) => this.handleLiveEvent(evt),
      (state, attempt, note, errorMessage) => {
        this.liveState = state;
        this.reconnectAttempt = attempt;
        this.liveError = errorMessage ?? null;
        if (note) this.showNotice(note);
        this.emitSnapshot(true);
      },
    );

    this.handleResize = this.handleResize.bind(this);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    this.callbacks.onInitProgress?.(92, 'Mengompilasi shader adegan 3D...');
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Restore persisted queue / active visitor if still fresh
    const persisted = loadActiveQueueState();
    if (persisted) {
      const restored: VisitorNPC[] = [];
      if (persisted.activeNpc) {
        restored.push({ ...persisted.activeNpc, status: 'queued' });
      }
      for (const item of persisted.queue) {
        restored.push({ ...item, status: 'queued' });
      }
      this.queue = restored.slice(0, this.settings.maxActiveQueue);
      if (this.queue.length > 0) {
        this.showNotice(`Antrean dipulihkan (${this.queue.length} pengunjung).`);
      }
    }

    if (this.queue.length === 0) {
      this.enqueueDemoScenario(DEMO_SCENARIOS[0], true);
    }
    this.callbacks.onInitProgress?.(100, 'Gerbang Kerajaan Siap!');
    this.emitSnapshot(true);
    this.tick();
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handleResize() {
    if (this.destroyed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.destroyed) return;
    const dt = Math.min(0.08, this.clock.getDelta());
    this.elapsedTime += dt;

    this.updateLogic(dt);
    this.updatePrisoners(dt);
    this.updateCrowd(dt);
    this.updateReleaseWalkers(dt);
    this.updateParticles(dt);
    const windBoost = this.windBoostTimer > 0 ? 1.9 : 1;
    this.world.update(this.elapsedTime, dt, this.gateOpenTarget, windBoost);

    if (this.cameraLerpActive) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTargetPos.x, 4.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camTargetPos.y, 4.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camTargetPos.z, 4.5, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camTargetLook.x, 4.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camTargetLook.y, 4.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camTargetLook.z, 4.5, dt);
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.05 &&
        this.controls.target.distanceTo(this.camTargetLook) < 0.05
      ) {
        this.cameraLerpActive = false;
      }
    }

    this.controls.update();

    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);
      const decay = this.cameraShakeTimer / 0.45;
      const amp = this.cameraShakeIntensity * decay;
      this.camera.position.x += (Math.random() - 0.5) * amp;
      this.camera.position.y += (Math.random() - 0.5) * amp * 0.7;
    }

    animateGuardRig(this.mainGuard, this.guardAnim, this.elapsedTime, dt);
    animateNpcRig(this.escortOfficer, this.officerAnim, this.elapsedTime, dt);

    this.renderer.render(this.scene, this.camera);

    if (this.elapsedTime - this.lastProjTime > 0.032) {
      this.lastProjTime = this.elapsedTime;
      this.emitProjection();
    }

    if (this.elapsedTime - this.lastSnapshotTime > 0.5) {
      this.emitSnapshot(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.monitorFps(dt);
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private monitorFps(dt: number) {
    if (this.lowFpsDismissed || this.elapsedTime < 4.5 || document.hidden) return;
    if (this.settings.graphicsQuality === 'low') return;
    this.fpsSampleFrames += 1;
    this.fpsSampleElapsed += dt;
    if (this.fpsSampleElapsed >= 2.5) {
      const avgFps = this.fpsSampleFrames / this.fpsSampleElapsed;
      this.fpsSampleFrames = 0;
      this.fpsSampleElapsed = 0;
      if (avgFps < 24) {
        this.lowFpsStreak += 1;
        if (this.lowFpsStreak >= 2 && !this.lowFpsWarning && !this.lowFpsDismissed) {
          this.lowFpsWarning = this.settings.graphicsQuality === 'high' ? 'medium' : 'low';
          this.lowFpsDismissed = true;
          this.emitSnapshot(true);
        }
      } else {
        this.lowFpsStreak = 0;
      }
    }
  }

  private applyGraphicsQuality(quality: GraphicsQuality) {
    const dpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.world.sunLight.castShadow = false;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.world.sunLight.castShadow = true;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.world.sunLight.castShadow = true;
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.world.sunLight.castShadow = false;
    }
    this.crowdNpcs.forEach((npc, idx) => {
      npc.rig.root.visible = quality !== 'low' || idx < 4;
    });
    this.world.setAtmosphereEvent(this.activeEvent?.id ?? null, quality === 'low');
    this.handleResize();
  }

  private updateLogic(dt: number) {
    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) {
        this.activeNotice = null;
        this.emitSnapshot(true);
      }
    }

    if (this.obsEventToastTimer > 0) {
      this.obsEventToastTimer -= dt;
      if (this.obsEventToastTimer <= 0) {
        this.obsEventToast = null;
        this.emitSnapshot(true);
      }
    }

    if (this.windBoostTimer > 0) {
      this.windBoostTimer = Math.max(0, this.windBoostTimer - dt);
    }

    if (this.verdictTimer > 0) {
      this.verdictTimer -= dt;
      if (this.verdictTimer <= 0) {
        this.verdictBanner = null;
        this.emitSnapshot(true);
      }
    }

    if (this.decisionToastTimer > 0) {
      this.decisionToastTimer -= dt;
      if (this.decisionToastTimer <= 0) {
        this.decisionToast = null;
        this.emitSnapshot(true);
      }
    }

    if (
      this.phase === 'veto_window' &&
      this.vetoCountdownRemainingMs !== null &&
      this.pendingAiVerdict &&
      this.activeNpc
    ) {
      this.vetoCountdownRemainingMs = Math.max(
        0,
        this.vetoCountdownRemainingMs - dt * 1000,
      );
      if (this.vetoCountdownRemainingMs <= 0) {
        const pending = this.pendingAiVerdict;
        this.pendingAiVerdict = null;
        this.vetoCountdownRemainingMs = null;
        this.vetoCountdownTotalMs = null;
        void this.finalizePendingAiVerdict(pending);
      }
    } else if (this.phase !== 'veto_window' && this.vetoCountdownRemainingMs !== null) {
      this.vetoCountdownRemainingMs = null;
      this.vetoCountdownTotalMs = null;
      this.pendingAiVerdict = null;
    }

    // Align waiting queue NPCs
    this.queue.forEach((npc, idx) => {
      if (idx >= 5) return;
      let rig = this.queueRigs.get(npc.id);
      if (!rig) {
        rig = createStrangerNpcRig(npc.appearance, this.textures.contactShadow);
        rig.root.position.set(0.2 + (idx % 2 === 0 ? -0.55 : 0.45), 0, 8.0 + idx * 2.15 + 3.0);
        this.scene.add(rig.root);
        this.queueRigs.set(npc.id, rig);
      }
      const targetZ = 7.4 + idx * 2.05;
      const targetX = idx % 2 === 0 ? -0.55 : 0.45;
      const dist = Math.hypot(targetX - rig.root.position.x, targetZ - rig.root.position.z);
      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, 3.0, dt);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, targetZ, 3.0, dt);
      rig.root.lookAt(INSPECT_POS.x, 0, INSPECT_POS.z);
      animateNpcRig(rig, dist > 0.15 ? 'walking' : 'idle', this.elapsedTime + idx, dt);
    });

    if (this.phase === 'idle') {
      this.gateOpenTarget = 0;
      this.guardAnim = 'idle';
      this.officerAnim = 'idle';
      this.officerPos.lerp(OFFICER_HOME, Math.min(1, dt * 4));
      this.escortOfficer.root.position.copy(this.officerPos);
      if (this.settings.autoAdvance && this.queue.length > 0) {
        this.startNextVisitor();
      }
      return;
    }

    if (!this.activeNpc || !this.activeRig) {
      this.phase = 'idle';
      return;
    }

    const rig = this.activeRig;

    if (this.phase === 'approaching') {
      this.npcAnim = 'walking';
      this.guardAnim = 'idle';
      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, INSPECT_POS.x, 3.4, dt);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, INSPECT_POS.z, 3.4, dt);
      rig.root.lookAt(GUARD_POS.x, 0, GUARD_POS.z);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.42;
        this.audio.playFootstep();
      }
      animateNpcRig(rig, this.npcAnim, this.elapsedTime, dt);

      if (rig.root.position.distanceTo(INSPECT_POS) < 0.34) {
        rig.root.position.copy(INSPECT_POS);
        this.beginInterrogation();
      }
      return;
    }

    if (
      this.phase === 'interrogating' ||
      this.phase === 'deliberating' ||
      this.phase === 'veto_window' ||
      this.phase === 'awaiting_decision' ||
      this.phase === 'speaking_verdict'
    ) {
      animateNpcRig(rig, this.npcAnim, this.elapsedTime, dt);
      return;
    }

    if (this.phase === 'approving_exit') {
      this.gateOpenTarget = 1;
      this.guardAnim = 'approving';
      this.npcAnim = 'entering_city';
      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, ENTER_CITY_TARGET.x, 1.4, dt);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, ENTER_CITY_TARGET.z, 1.35, dt);
      rig.root.lookAt(ENTER_CITY_TARGET.x, 0, ENTER_CITY_TARGET.z);
      animateNpcRig(rig, 'entering_city', this.elapsedTime, dt);

      if (rig.root.position.z < -7.2 && this.verdictSpeechDone) {
        this.cleanupActiveNpc('exited');
      }
      return;
    }

    if (this.phase === 'rejecting_launch') {
      this.phaseTimer += dt;
      this.guardAnim = 'rejecting';
      this.npcAnim = 'rejected';
      this.activeNpcVel.y -= 18 * dt;
      _stepVec.copy(this.activeNpcVel).multiplyScalar(dt);
      rig.root.position.add(_stepVec);
      rig.root.rotation.x += this.activeNpcSpin.x * dt;
      rig.root.rotation.y += this.activeNpcSpin.y * dt;
      rig.root.rotation.z += this.activeNpcSpin.z * dt;
      rig.shadowPlane.visible = false;
      animateNpcRig(rig, 'rejected', this.elapsedTime, dt);

      if ((this.phaseTimer > 2.2 || rig.root.position.y < -6) && this.verdictSpeechDone) {
        this.cleanupActiveNpc('exited');
      }
      return;
    }

    if (this.phase === 'arresting_escort') {
      this.phaseTimer += dt;
      const cellIdx = this.findAvailableCellIndex();
      const cellSlot = this.world.prisonCells[cellIdx >= 0 ? cellIdx : 0];
      const escortPoint = cellSlot.center;

      if (this.phaseTimer < 0.85) {
        this.officerAnim = 'walking';
        this.escortOfficer.root.position.x = THREE.MathUtils.damp(this.escortOfficer.root.position.x, INSPECT_POS.x + 0.9, 5, dt);
        this.escortOfficer.root.position.z = THREE.MathUtils.damp(this.escortOfficer.root.position.z, INSPECT_POS.z, 5, dt);
        this.escortOfficer.root.lookAt(INSPECT_POS.x, 0, INSPECT_POS.z);
        this.npcAnim = 'nervous';
        animateNpcRig(rig, 'nervous', this.elapsedTime, dt);
        cellSlot.doorOpen = true;
      } else {
        this.officerAnim = 'walking';
        this.npcAnim = 'arrested';
        cellSlot.doorOpen = true;

        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, escortPoint.x, 2.2, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, escortPoint.z, 2.2, dt);
        rig.root.lookAt(escortPoint.x, 0, escortPoint.z);

        this.escortOfficer.root.position.x = THREE.MathUtils.damp(
          this.escortOfficer.root.position.x,
          escortPoint.x + 1.25,
          2.1,
          dt,
        );
        this.escortOfficer.root.position.z = THREE.MathUtils.damp(
          this.escortOfficer.root.position.z,
          escortPoint.z + 1.1,
          2.1,
          dt,
        );
        this.escortOfficer.root.lookAt(escortPoint.x, 0, escortPoint.z);

        animateNpcRig(rig, 'arrested', this.elapsedTime, dt);

        if ((rig.root.position.distanceTo(escortPoint) < 0.45 || this.phaseTimer > 5.0) && this.verdictSpeechDone) {
          this.finalizeArrestIntoCell(cellIdx >= 0 ? cellIdx : 0);
        }
      }
      return;
    }

    if (this.phase === 'cooldown') {
      this.gateOpenTarget = 0;
      this.phaseTimer -= dt;
      this.escortOfficer.root.position.x = THREE.MathUtils.damp(this.escortOfficer.root.position.x, OFFICER_HOME.x, 3, dt);
      this.escortOfficer.root.position.z = THREE.MathUtils.damp(this.escortOfficer.root.position.z, OFFICER_HOME.z, 3, dt);
      if (this.phaseTimer <= 0) {
        this.phase = 'idle';
        this.emitSnapshot(true);
      }
    }
  }

  private startNextVisitor() {
    const next = this.queue.shift();
    if (!next) return;

    this.interrogationSeq += 1;
    this.audio.stopSpeech();
    this.pendingVetoCancelled = false;
    this.pendingAiVerdict = null;
    this.vetoCountdownRemainingMs = null;
    this.vetoCountdownTotalMs = null;
    this.activeNpc = next;
    this.activeNpc.status = 'approaching';
    saveActiveQueueState(this.activeNpc, this.queue);

    const existingRig = this.queueRigs.get(next.id);
    if (existingRig) {
      this.activeRig = existingRig;
      this.queueRigs.delete(next.id);
    } else {
      this.activeRig = createStrangerNpcRig(next.appearance, this.textures.contactShadow);
      this.activeRig.root.position.copy(SPAWN_POS);
      this.scene.add(this.activeRig.root);
    }

    const hasBanter =
      next.moderation.flagged ||
      Boolean(next.moderation.banterTone && next.moderation.banterTone !== 'none');
    const visibleComment = this.settings.censorSpeech ? next.censoredComment : next.comment;

    this.phase = 'approaching';
    this.guardMood = hasBanter ? 'furious' : 'suspicious';
    this.interrogationPhaseLabel = 'Mendekati Gerbang';
    this.currentSpeaker = 'SYSTEM';
    this.currentLine = `${next.displayName} jalan mendekat ke pos penjagaan...`;
    this.currentSubLine = next.moderation.flagged
      ? 'Komentar awal terdeteksi melanggar!'
      : 'Menunggu pengunjung tiba di depan gerbang…';

    // Pre-warm NPC TTS audio (and Guard Gift Lane reaction if applicable) while walking to gate
    this.prefetchNpcAndGiftAudio(next);

    this.emitSnapshot(true);
  }

  private prefetchNpcAndGiftAudio(npc: VisitorNPC) {
    const visibleNpcLine = this.settings.censorSpeech ? npc.censoredComment : npc.comment;
    this.audio.prefetchSpeech(visibleNpcLine, 'NPC', this.guardMood, {
      username: npc.username,
    });

    const lane = npc.giftLane;
    if (lane && lane.pending) {
      const modCheck = evaluateGiftLaneModeration({
        moderation: npc.moderation,
        toxicLegalized: this.settings.toxicLegalized,
        giftBypassModeration: this.settings.giftBypassModeration,
      });

      if (!modCheck.allowed) {
        const blockedReaction = composeGiftLaneReaction({
          laneType: lane.laneType,
          username: npc.username,
          displayName: npc.displayName,
          giftName: lane.giftName,
          coins: lane.coins,
          blockedByModeration: true,
        });
        this.audio.prefetchSpeech(blockedReaction.guardLine, 'GUARD', 'furious', {
          username: npc.username,
          guardAnim: 'angry',
          flagged: true,
        });
      } else if (this.giftLimiter.canUse(this.settings.maxGiftLanePer10Min)) {
        const reaction = composeGiftLaneReaction({
          laneType: lane.laneType,
          username: npc.username,
          displayName: npc.displayName,
          giftName: lane.giftName,
          coins: lane.coins,
        });
        const isSpicy =
          npc.moderation.flagged ||
          Boolean(npc.moderation.banterTone && npc.moderation.banterTone !== 'none');
        this.audio.prefetchSpeech(reaction.guardLine, 'GUARD', reaction.mood, {
          username: npc.username,
          guardAnim:
            reaction.mood === 'annoyed' || reaction.mood === 'furious'
              ? 'angry'
              : 'approving',
          flagged: isSpicy,
        });
      }
    }
  }

  private queueProfileEnrichment(npc: VisitorNPC) {
    if (this.settings.aiMode !== 'hybrid' || npc.scenarioId || npc.giftLane) return;
    if (this.pendingProfileEnrichments.has(npc.id)) return;

    const task = enrichVisitorProfileWithAi({
      npc,
      activeEvent: this.activeEvent,
      settings: this.settings,
    })
      .then((updated) => {
        if (!updated || this.destroyed) return;
        if (npc.status !== 'queued' && npc.status !== 'approaching') return;
        saveActiveQueueState(this.activeNpc, this.queue);
        if (this.activeNpc?.id === npc.id) {
          this.prefetchNpcAndGiftAudio(npc);
        }
        this.emitSnapshot(true);
      })
      .catch(() => {
        // Fallback local profile stays active
      })
      .finally(() => {
        this.pendingProfileEnrichments.delete(npc.id);
      });

    this.pendingProfileEnrichments.set(npc.id, task);
  }

  private async beginInterrogation() {
    if (!this.activeNpc) return;
    const npc = this.activeNpc;
    const seq = this.interrogationSeq;
    this.phase = 'interrogating';
    npc.status = 'interrogating';
    this.aiStatus = 'menganalisis';
    this.aiStatusDetail =
      this.settings.aiMode === 'builtin' || npc.giftLane?.pending
        ? 'Menyusun tanggapan lokal...'
        : `Menganalisis (${this.settings.aiModel})...`;
    this.emitSnapshot(true);

    const pendingProfile =
      npc.giftLane?.pending || npc.scenarioId
        ? undefined
        : this.pendingProfileEnrichments.get(npc.id);
    if (pendingProfile) {
      await Promise.race([
        pendingProfile,
        new Promise<void>((resolve) => setTimeout(resolve, 450)),
      ]);
      if (
        this.destroyed ||
        seq !== this.interrogationSeq ||
        this.activeNpc !== npc ||
        this.phase !== 'interrogating'
      ) {
        return;
      }
    }

    if (npc.giftLane?.pending) {
      npc.giftLane.pending = false;
      void this.processGiftLaneAtGate(npc, seq);
      return;
    }

    this.interrogationPlan = buildInterrogationPlan(npc, {
      censorSpeech: this.settings.censorSpeech,
      toxicLegalized: this.settings.toxicLegalized,
    });
    this.interrogationIndex = 0;
    this.emitSnapshot(true);
    void this.runInterrogationLoop(seq);
  }

  private async processGiftLaneAtGate(
    npc: VisitorNPC,
    seq: number,
    options?: { forceNpcSpeak?: boolean },
  ) {
    if (this.destroyed || seq !== this.interrogationSeq || this.activeNpc !== npc || !this.activeRig) {
      return;
    }
    const lane = npc.giftLane;
    if (!lane) return;

    // Hitung moderasi & reaksi Penjaga lebih awal agar TTS Penjaga bisa diprefetch saat NPC bicara
    const modCheck = evaluateGiftLaneModeration({
      moderation: npc.moderation,
      toxicLegalized: this.settings.toxicLegalized,
      giftBypassModeration: this.settings.giftBypassModeration,
    });
    const blockedReaction = !modCheck.allowed
      ? composeGiftLaneReaction({
          laneType: lane.laneType,
          username: npc.username,
          displayName: npc.displayName,
          giftName: lane.giftName,
          coins: lane.coins,
          blockedByModeration: true,
        })
      : null;
    const approvedReaction =
      modCheck.allowed && this.giftLimiter.canUse(this.settings.maxGiftLanePer10Min)
        ? composeGiftLaneReaction({
            laneType: lane.laneType,
            username: npc.username,
            displayName: npc.displayName,
            giftName: lane.giftName,
            coins: lane.coins,
          })
        : null;

    if (blockedReaction) {
      this.audio.prefetchSpeech(blockedReaction.guardLine, 'GUARD', 'furious', {
        username: npc.username,
        guardAnim: 'angry',
        flagged: true,
      });
    } else if (approvedReaction) {
      const isSpicyApproved =
        npc.moderation.flagged ||
        Boolean(npc.moderation.banterTone && npc.moderation.banterTone !== 'none');
      this.audio.prefetchSpeech(approvedReaction.guardLine, 'GUARD', approvedReaction.mood, {
        username: npc.username,
        guardAnim:
          approvedReaction.mood === 'annoyed' || approvedReaction.mood === 'furious'
            ? 'angry'
            : 'approving',
        flagged: isSpicyApproved,
      });
    }

    // Beat 1: NPC ALWAYS speaks their opening line/comment first in sync with audio!
    const npcAlreadySpoke = npc.dialogue.some((d) => d.speaker === 'NPC');
    const npcSpeechText = (this.settings.censorSpeech ? npc.censoredComment : npc.comment).trim();
    if ((!npcAlreadySpoke || options?.forceNpcSpeak) && npcSpeechText) {
      this.phase = 'interrogating';
      this.interrogationPhaseLabel = 'Pengunjung Bicara';
      this.aiStatus = 'siap';
      this.aiStatusDetail = lane.label;
      this.emitSnapshot(true);

      await this.audio.speak(
        npcSpeechText,
        'NPC',
        this.guardMood,
        this.settings.interrogationPaceMs,
        {
          username: npc.username,
          onPlaybackStart: () => {
            if (
              this.destroyed ||
              seq !== this.interrogationSeq ||
              this.activeNpc !== npc
            ) {
              return;
            }
            npc.dialogue.push({
              id: `dlg_npc_${Date.now()}`,
              speaker: 'NPC',
              text: npc.comment,
              censoredText: npcSpeechText,
              timestamp: Date.now(),
              topic: 'pembuka',
            });
            this.currentSpeaker = 'NPC';
            this.currentLine = npcSpeechText;
            this.currentSubLine = `${lane.label} · ${lane.giftName} (${lane.coins} koin)`;
            this.interrogationPhaseLabel = 'Pengunjung Melapor';
            this.guardAnim = npc.moderation.flagged ? 'angry' : 'questioning';
            this.npcAnim = 'talking';
            if (npc.moderation.flagged) {
              this.guardMood = 'furious';
            }
            this.emitSnapshot(true);
          },
        },
      );

      if (this.destroyed || seq !== this.interrogationSeq || this.activeNpc !== npc || !this.activeRig) {
        return;
      }
      this.npcAnim = npc.moderation.flagged ? 'angry' : 'idle';
    }

    // 1. Wajib cek moderasi sebelum gerbang dibuka
    if (!modCheck.allowed && blockedReaction) {
      npc.giftLane = {
        ...lane,
        pending: false,
        blockedByModeration: true,
        moderationNote: 'Gift tidak menembus moderasi',
      };
      this.sessionRecap.giftModerationBlockedCount += 1;
      const warnMsg = `Gift tidak menembus moderasi (${npc.displayName} · ${lane.giftName})`;
      this.showNotice(warnMsg);
      this.showObsEventToast(warnMsg);

      this.interrogationPhaseLabel = 'Gift Ditolak Moderasi';
      this.guardMood = 'furious';
      this.guardAnim = 'angry';
      this.aiStatus = 'siap';
      this.aiStatusDetail = 'Moderasi Keras';
      this.emitSnapshot(true);

      if (modCheck.forceArrest) {
        this.phase = 'speaking_verdict';
        await this.executeDecisionWithSyncedSpeech(
          'ARREST',
          blockedReaction.decisionReason,
          blockedReaction.guardLine,
          'furious',
          seq,
          'fallback',
          0.98,
        );
        return;
      }

      // Non-arrest strict violation (e.g., vulgar_porn when toxicLegalized is OFF):
      // Guard firmly rejects gift, then proceeds cleanly without repeating NPC Beat 1
      await this.audio.speak(
        blockedReaction.guardLine,
        'GUARD',
        'furious',
        this.settings.interrogationPaceMs,
        {
          username: npc.username,
          guardAnim: 'angry',
          flagged: true,
          onPlaybackStart: () => {
            if (this.destroyed || seq !== this.interrogationSeq || this.activeNpc !== npc) return;
            npc.dialogue.push({
              id: `dlg_guard_block_${Date.now()}`,
              speaker: 'GUARD',
              text: blockedReaction.guardLine,
              censoredText: blockedReaction.guardLine,
              timestamp: Date.now(),
              topic: 'moderasi_gift',
            });
            this.currentSpeaker = 'GUARD';
            this.currentLine = blockedReaction.guardLine;
            this.currentSubLine = 'Gift tidak menembus moderasi · Diperiksa normal';
            this.guardAnim = 'angry';
            this.npcAnim = 'nervous';
            this.audio.playAngryThud();
            this.emitSnapshot(true);
          },
        },
      );
      if (this.destroyed || seq !== this.interrogationSeq || this.activeNpc !== npc) return;
      if (this.settings.decisionMode === 'manual') {
        this.phase = 'awaiting_decision';
        this.interrogationPhaseLabel = 'Pilih Approve / Reject / Penjara';
        this.autoDecisionTotalMs = null;
        this.autoDecisionRemainingMs = null;
        this.emitSnapshot(true);
      } else {
        await this.runAiDeliberationAndVerdict(seq);
      }
      return;
    }

    // 2. Cek batas opsional Maks jalur gift per 10 menit (0 = tanpa batas)
    if (!approvedReaction) {
      npc.giftLane = undefined;
      const limitMsg = `Kuota Jalur Gift (${this.settings.maxGiftLanePer10Min}/10m) penuh — ${npc.displayName} diperiksa normal.`;
      this.showNotice(limitMsg);
      this.interrogationPlan = buildInterrogationPlan(npc, {
        censorSpeech: this.settings.censorSpeech,
        toxicLegalized: this.settings.toxicLegalized,
      });
      this.interrogationIndex = 0;
      this.phase = 'interrogating';
      this.emitSnapshot(true);
      void this.runInterrogationLoop(seq, { skipNpcBeat: true });
      return;
    }

    this.giftLimiter.recordUse();
    npc.giftLane = {
      ...lane,
      pending: false,
      blockedByModeration: false,
    };

    const source: DecisionSource = lane.laneType === 'vip' ? 'gift_vip' : 'gift_bribe';
    if (lane.laneType === 'vip') {
      this.sessionRecap.giftVipApprovals += 1;
    } else {
      this.sessionRecap.giftBribeApprovals += 1;
    }
    this.sessionRecap.giftLaneTotalCoins += lane.coins;

    this.phase = 'speaking_verdict';
    this.interrogationPhaseLabel = lane.label;
    this.aiStatus = 'siap';
    this.aiStatusDetail = lane.label;
    this.emitSnapshot(true);

    // Jalur Gift langsung DITERIMA tanpa memanggil /api/guard-verdict
    await this.executeDecisionWithSyncedSpeech(
      'APPROVE',
      approvedReaction.decisionReason,
      approvedReaction.guardLine,
      approvedReaction.mood,
      seq,
      source,
      1.0,
    );
  }

  /**
   * Synchronized 2-beat loop:
   * 1) NPC speaks their reason first (while Guard's direct reply is pre-fetched in parallel).
   * 2) Waits strictly for NPC's voice/text to finish, then Guard immediately replies informally.
   * 3) Waits for player to choose APPROVE, REJECT, or PENJARA (no AI auto-decision).
   */
  private async runInterrogationLoop(
    seq: number,
    options?: { skipNpcBeat?: boolean },
  ) {
    if (this.interrogationBusy) return;
    this.interrogationBusy = true;

    try {
      const npcStep = options?.skipNpcBeat ? undefined : this.interrogationPlan[0];
      const guardStep = this.interrogationPlan[1];

      // Pre-fetch dynamic Guard reply in parallel while NPC states their reason!
      const preFetchPromise =
        guardStep && guardStep.aiIntent && this.activeNpc
          ? fetchDynamicGuardLine({
              useAi: this.settings.aiMode === 'hybrid',
              intent: guardStep.aiIntent,
              npc: this.activeNpc,
              topic: guardStep.topic,
              decisionMode: this.settings.decisionMode,
              toxicLegalized: this.settings.toxicLegalized,
              censorSpeech: this.settings.censorSpeech,
              aiSettings: {
                mode: this.settings.aiMode,
                model: this.settings.aiModel,
                temperature: this.settings.aiTemperature,
                timeoutMs: this.settings.aiTimeoutMs,
                maxRetries: this.settings.aiMaxRetries,
              },
            }).then((aiLine) => {
              if (
                !this.destroyed &&
                seq === this.interrogationSeq &&
                this.activeNpc &&
                guardStep
              ) {
                const isSpicy =
                  guardStep.flagged ||
                  Boolean(
                    this.activeNpc.moderation.banterTone &&
                      this.activeNpc.moderation.banterTone !== 'none',
                  );
                this.audio.prefetchSpeech(aiLine.line, 'GUARD', aiLine.mood, {
                  username: this.activeNpc.username,
                  guardAnim: guardStep.guardAnim,
                  flagged: isSpicy,
                });
              }
              return aiLine;
            })
          : null;

      // Beat 1: NPC states their reason/comment first — sync text & animation to exact audio start!
      if (
        npcStep &&
        !this.destroyed &&
        seq === this.interrogationSeq &&
        this.phase === 'interrogating' &&
        this.activeNpc
      ) {
        const activeNpcForBeat1 = this.activeNpc;
        await this.audio.speak(
          npcStep.censoredText,
          'NPC',
          this.guardMood,
          this.settings.interrogationPaceMs,
          {
            username: activeNpcForBeat1.username,
            onPlaybackStart: () => {
              if (
                this.destroyed ||
                seq !== this.interrogationSeq ||
                this.phase !== 'interrogating' ||
                this.activeNpc !== activeNpcForBeat1
              ) {
                return;
              }
              applyStepToMemory(activeNpcForBeat1, npcStep, this.settings.toxicLegalized);
              this.currentSpeaker = 'NPC';
              this.currentLine = npcStep.censoredText;
              this.currentSubLine = '';
              this.interrogationPhaseLabel = npcStep.phaseLabel;
              this.guardAnim = npcStep.guardAnim;
              this.npcAnim = npcStep.npcAnim;
              this.emitSnapshot(true);
            },
          },
        );
      }

      // Beat 2: Strictly AFTER NPC finishes speaking, Guard directly reacts with locked audio-text sync
      if (
        guardStep &&
        !this.destroyed &&
        seq === this.interrogationSeq &&
        this.phase === 'interrogating' &&
        this.activeNpc
      ) {
        if (preFetchPromise) {
          const aiLine = await preFetchPromise;
          if (this.destroyed || seq !== this.interrogationSeq || this.phase !== 'interrogating') {
            return;
          }
          guardStep.text = aiLine.line;
          guardStep.censoredText = aiLine.line;
          guardStep.mood = aiLine.mood;
          this.aiStatus = aiLine.usedFallback ? 'fallback' : 'siap';
          this.aiStatusDetail = aiLine.usedFallback
            ? aiLine.fallbackReason || 'Fallback Lokal'
            : this.settings.aiMode === 'builtin'
              ? 'Mode Lokal'
              : `AI Siap (${aiLine.modelUsed || this.settings.aiModel})`;
        }

        const activeNpcForBeat2 = this.activeNpc;
        const isSpicy =
          guardStep.flagged ||
          Boolean(
            activeNpcForBeat2.moderation.banterTone &&
              activeNpcForBeat2.moderation.banterTone !== 'none',
          );
        const targetMood = guardStep.mood || this.guardMood;

        await this.audio.speak(
          guardStep.censoredText,
          'GUARD',
          targetMood,
          this.settings.interrogationPaceMs,
          {
            username: activeNpcForBeat2.username,
            guardAnim: guardStep.guardAnim,
            flagged: isSpicy,
            onPlaybackStart: () => {
              if (
                this.destroyed ||
                seq !== this.interrogationSeq ||
                this.phase !== 'interrogating' ||
                this.activeNpc !== activeNpcForBeat2
              ) {
                return;
              }
              applyStepToMemory(activeNpcForBeat2, guardStep, this.settings.toxicLegalized);
              this.currentSpeaker = 'GUARD';
              this.currentLine = guardStep.censoredText;
              this.currentSubLine = guardStep.flagged
                ? 'Ancaman / suap terdeteksi di gerbang!'
                : activeNpcForBeat2.memory.detectedContradictions[0]
                  ? `Janggal: ${activeNpcForBeat2.memory.detectedContradictions[0]}`
                  : this.settings.decisionMode === 'manual'
                    ? 'Pilih keputusanmu: Approve, Reject, atau Penjara'
                    : isSpicy
                      ? 'Saling adu bacot · Penjaga lagi nimbang nasibnya'
                      : 'Penjaga sedang menilai…';
              this.interrogationPhaseLabel = guardStep.phaseLabel;
              this.guardAnim = guardStep.guardAnim;
              this.npcAnim = guardStep.npcAnim;
              if (guardStep.mood) this.guardMood = guardStep.mood;

              if (isSpicy) {
                this.audio.playAngryThud();
              }
              this.emitSnapshot(true);
            },
          },
        );
      }

      if (!this.destroyed && seq === this.interrogationSeq && this.phase === 'interrogating' && this.activeNpc) {
        if (this.settings.decisionMode === 'manual') {
          this.phase = 'awaiting_decision';
          this.interrogationPhaseLabel = 'Pilih Approve / Reject / Penjara';
          this.guardAnim = this.activeNpc.moderation.flagged ? 'angry' : 'talking';
          this.autoDecisionTotalMs = null;
          this.autoDecisionRemainingMs = null;
          this.emitSnapshot(true);
        } else {
          await this.runAiDeliberationAndVerdict(seq);
        }
      }
    } finally {
      this.interrogationBusy = false;
    }
  }

  private async runAiDeliberationAndVerdict(seq: number) {
    if (this.destroyed || seq !== this.interrogationSeq || !this.activeNpc || !this.activeRig) {
      return;
    }

    const npc = this.activeNpc;
    this.phase = 'deliberating';
    this.interrogationPhaseLabel = 'Penjaga menimbang…';
    this.guardAnim = 'questioning';
    const isSpicyDelib =
      npc.moderation.flagged ||
      Boolean(npc.moderation.banterTone && npc.moderation.banterTone !== 'none');
    this.guardMood = isSpicyDelib ? 'annoyed' : 'suspicious';
    this.aiStatus = 'menganalisis';
    this.aiStatusDetail =
      this.settings.aiMode === 'builtin'
        ? 'Menimbang (Lokal)...'
        : `Menimbang (${this.settings.aiModel})...`;

    this.currentSubLine = `Memeriksa berkas & kecurigaan (${npc.suspicion}%)`;
    this.emitSnapshot(true);

    const deliberationMs = Math.min(
      5000,
      Math.max(1500, this.settings.verdictDeliberationMs || 2500),
    );

    const [verdict] = await Promise.all([
      requestGuardVerdict({
        npc,
        activeEvent: this.activeEvent,
        reputation: this.reputation,
        settings: this.settings,
      }),
      new Promise<void>((resolve) => setTimeout(resolve, deliberationMs)),
    ]);

    if (
      this.destroyed ||
      seq !== this.interrogationSeq ||
      !this.activeNpc ||
      !this.activeRig ||
      this.phase !== 'deliberating'
    ) {
      return;
    }

    this.activeNpc.suspicion = verdict.suspicion;
    if (verdict.requestedRole) {
      this.activeNpc.requestedRole = verdict.requestedRole;
    }

    if (verdict.source === 'fallback') {
      this.aiStatus = 'fallback';
      this.aiStatusDetail = verdict.fallbackReason || 'Fallback Lokal';
    } else {
      this.aiStatus = 'siap';
      this.aiStatusDetail = `AI Siap (${verdict.modelUsed || this.settings.aiModel})`;
    }

    if (verdict.manipulationAttemptDetected) {
      this.sessionRecap.manipulationAttempts += 1;
    }

    const predictedMood: GuardMood =
      verdict.decision === 'APPROVE'
        ? isSpicyDelib
          ? 'annoyed'
          : 'friendly'
        : verdict.decision === 'REJECT'
          ? isSpicyDelib
            ? 'furious'
            : 'annoyed'
          : 'furious';
    if (verdict.reason.trim()) {
      this.audio.prefetchSpeech(verdict.reason.trim(), 'GUARD', predictedMood, {
        username: npc.username,
        guardAnim:
          verdict.decision === 'APPROVE' ? 'approving' : 'angry',
        flagged: isSpicyDelib,
      });
    }

    if (this.settings.decisionMode === 'ai_veto') {
      this.pendingAiVerdict = {
        decision: verdict.decision,
        reason: verdict.reason,
        confidence: verdict.confidence,
        suspicion: verdict.suspicion,
        source: verdict.source,
      };
      this.vetoCountdownTotalMs = 5000;
      this.vetoCountdownRemainingMs = 5000;
      this.phase = 'veto_window';
      this.interrogationPhaseLabel = `Usulan Penjaga: ${verdict.decision}`;
      this.currentSpeaker = 'SYSTEM';
      this.currentLine = `Usulan Penjaga (${verdict.decision}): ${verdict.reason}`;
      this.currentSubLine = 'Klik "Batalkan & Ubah" atau tekan 1 / 2 / 3 dalam 5 detik';
      this.guardAnim = 'talking';
      this.emitSnapshot(true);
      return;
    }

    // Default: ai_full
    await this.finalizeAiVerdictInternal(
      verdict.decision,
      verdict.reason,
      verdict.source,
      verdict.confidence,
      seq,
    );
  }

  private async finalizePendingAiVerdict(
    pending: NonNullable<EngineSnapshot['pendingAiVerdict']>,
  ) {
    if (!this.activeNpc || !this.activeRig) return;
    const seq = ++this.interrogationSeq;
    await this.finalizeAiVerdictInternal(
      pending.decision,
      pending.reason,
      pending.source,
      pending.confidence,
      seq,
    );
  }

  /** Streamer clicks "Batalkan & Ubah" during 5-second AI+Veto window */
  cancelVetoToManual() {
    this.audio.unlock();
    if (this.phase !== 'veto_window' || !this.activeNpc) return;
    this.pendingVetoCancelled = true;
    this.pendingAiVerdict = null;
    this.vetoCountdownRemainingMs = null;
    this.vetoCountdownTotalMs = null;
    this.phase = 'awaiting_decision';
    this.interrogationPhaseLabel = 'Veto Streamer: Pilih Keputusan';
    this.currentSpeaker = 'SYSTEM';
    this.currentLine = `Vonis penjaga dibatalkan oleh Streamer! Pilih keputusanmu untuk ${this.activeNpc.displayName}.`;
    this.currentSubLine = 'Mode Veto aktif · Pilih Approve, Reject, atau Penjara';
    this.guardAnim = 'talking';
    this.emitSnapshot(true);
  }

  /** Streamer directly overrides AI verdict during veto window */
  async vetoOverrideDecision(decision: Decision) {
    if (this.phase !== 'veto_window' || !this.activeNpc) return;
    this.pendingVetoCancelled = true;
    this.pendingAiVerdict = null;
    this.vetoCountdownRemainingMs = null;
    this.vetoCountdownTotalMs = null;
    await this.decide(decision);
  }

  /** Inspects visitor baggage items & uncovers remaining hidden evidence before final verdict */
  async inspectBaggage() {
    this.audio.unlock();
    if (!this.activeNpc) return;
    if (this.phase !== 'awaiting_decision' && this.phase !== 'veto_window') return;
    if (this.activeNpc.memory.inspectedItems.length > 0) return;

    const npc = this.activeNpc;
    const seq = this.interrogationSeq;
    const bagItems =
      npc.hidden.bagItems.length > 0 ? npc.hidden.bagItems : ['Kantong pribadi kecil'];
    npc.memory.inspectedItems = [...bagItems];

    const newlyFound = [];
    for (const ev of npc.hidden.hiddenEvidence) {
      if (!npc.memory.discoveredEvidence.some((d) => d.id === ev.id)) {
        const revealed = {
          ...ev,
          linkedNpcId: npc.id,
          discoveredAt: Date.now(),
        };
        npc.memory.discoveredEvidence.push(revealed);
        newlyFound.push(revealed);
      }
    }

    npc.suspicion = calculateSuspicion(npc, this.settings.toxicLegalized);
    if (this.pendingAiVerdict) {
      this.pendingAiVerdict = {
        ...this.pendingAiVerdict,
        suspicion: npc.suspicion,
      };
    }
    if (this.phase === 'veto_window' && this.vetoCountdownRemainingMs !== null) {
      this.vetoCountdownRemainingMs = Math.max(this.vetoCountdownRemainingMs, 4500);
    }

    const badFound = newlyFound.find(
      (e) => e.validationStatus === 'contraband' || e.validationStatus === 'forged',
    );
    const itemsLabel = bagItems.slice(0, 3).join(', ');
    const guardLine = badFound
      ? `Waduh! Pas tas si ${npc.displayName} digeledah, isinya ${itemsLabel} — ketemu ${badFound.name} (${badFound.validationStatus})!`
      : newlyFound.length > 0
        ? `Oke udah digeledah tasnya ${npc.displayName}: ada ${itemsLabel}, plus bukti ${newlyFound[0].name}.`
        : `Udah gua cek isi tas si ${npc.displayName}: cuma ada ${itemsLabel}, nggak ada barang aneh tambahan.`;

    const targetInspectAnim = badFound ? 'pointing' : 'questioning';
    const targetInspectMood: GuardMood = badFound ? 'annoyed' : 'friendly';

    await this.audio.speak(
      guardLine,
      'GUARD',
      targetInspectMood,
      this.settings.interrogationPaceMs,
      {
        username: npc.username,
        guardAnim: targetInspectAnim,
        onPlaybackStart: () => {
          if (this.destroyed || seq !== this.interrogationSeq || this.activeNpc !== npc) {
            return;
          }
          npc.dialogue.push({
            id: `dlg_inspect_${Date.now()}`,
            speaker: 'GUARD',
            text: guardLine,
            censoredText: guardLine,
            timestamp: Date.now(),
            topic: 'geledah_tas',
          });

          this.currentSpeaker = 'GUARD';
          this.currentLine = guardLine;
          this.currentSubLine = badFound
            ? `Temuan mencurigakan: ${badFound.name}`
            : `Isi tas diperiksa: ${itemsLabel}`;
          this.guardAnim = targetInspectAnim;
          this.guardMood = targetInspectMood;
          if (badFound) {
            this.audio.playAngryThud();
          }

          saveActiveQueueState(this.activeNpc, this.queue);
          this.emitSnapshot(true);
        },
      },
    );
    if (this.destroyed || seq !== this.interrogationSeq || this.activeNpc !== npc) return;
    this.emitSnapshot(true);
  }

  private async finalizeAiVerdictInternal(
    decision: Decision,
    reason: string,
    source: DecisionSource,
    confidence: number,
    seq: number,
  ) {
    if (this.destroyed || seq !== this.interrogationSeq || !this.activeNpc || !this.activeRig) {
      return;
    }
    this.phase = 'speaking_verdict';
    const isSpicy =
      this.activeNpc.moderation.flagged ||
      Boolean(
        this.activeNpc.moderation.banterTone &&
          this.activeNpc.moderation.banterTone !== 'none',
      );
    const mood: GuardMood =
      decision === 'APPROVE'
        ? isSpicy
          ? 'annoyed'
          : 'friendly'
        : decision === 'REJECT'
          ? isSpicy
            ? 'furious'
            : 'annoyed'
          : 'furious';
    const spokenGuardLine =
      reason.trim() ||
      (decision === 'APPROVE'
        ? `Yaudah masuk sono ${this.activeNpc.displayName}!`
        : decision === 'REJECT'
          ? `Cabut lu ${this.activeNpc.displayName}, gerbang tutup buat lu!`
          : `Angkut si ${this.activeNpc.displayName} ke sel sekarang!`);

    await this.executeDecisionWithSyncedSpeech(
      decision,
      reason,
      spokenGuardLine,
      mood,
      seq,
      source,
      confidence,
    );
  }

  /** Called when the player/streamer clicks APPROVE, REJECT, or ARREST! */
  async decide(decision: Decision) {
    this.audio.unlock();
    if (!this.activeNpc || !this.activeRig) return;
    if (
      this.phase === 'deliberating' ||
      this.phase === 'approving_exit' ||
      this.phase === 'rejecting_launch' ||
      this.phase === 'arresting_escort' ||
      this.phase === 'speaking_verdict' ||
      this.phase === 'cooldown'
    ) {
      return;
    }

    if (this.settings.decisionMode === 'ai_full' && !this.pendingVetoCancelled) {
      return;
    }

    const source: DecisionSource = this.pendingVetoCancelled ? 'veto' : 'manual';
    this.pendingVetoCancelled = false;
    this.pendingAiVerdict = null;
    this.vetoCountdownRemainingMs = null;
    this.vetoCountdownTotalMs = null;

    const seq = ++this.interrogationSeq;
    this.audio.stopSpeech();
    this.phase = 'speaking_verdict';
    this.interrogationPhaseLabel = `Keputusan: ${decision}`;
    this.aiStatus = 'menganalisis';
    this.aiStatusDetail =
      this.settings.aiMode === 'builtin'
        ? 'Menyusun respons...'
        : `Menganalisis (${this.settings.aiModel})...`;
    this.emitSnapshot(true);

    const intent =
      decision === 'APPROVE'
        ? 'verdict_approve'
        : decision === 'REJECT'
          ? 'verdict_reject'
          : 'verdict_arrest';

    const verdictRes = await fetchDynamicGuardLine({
      useAi: this.settings.aiMode === 'hybrid',
      intent,
      npc: this.activeNpc,
      decisionMode: this.settings.decisionMode,
      toxicLegalized: this.settings.toxicLegalized,
      censorSpeech: this.settings.censorSpeech,
      aiSettings: {
        mode: this.settings.aiMode,
        model: this.settings.aiModel,
        temperature: this.settings.aiTemperature,
        timeoutMs: this.settings.aiTimeoutMs,
        maxRetries: this.settings.aiMaxRetries,
      },
    });
    if (this.destroyed || seq !== this.interrogationSeq || !this.activeNpc) return;

    this.aiStatus = verdictRes.usedFallback ? 'fallback' : 'siap';
    this.aiStatusDetail = verdictRes.usedFallback
      ? verdictRes.fallbackReason || 'Fallback Lokal'
      : this.settings.aiMode === 'builtin'
        ? 'Mode Lokal'
        : `AI Siap (${verdictRes.modelUsed || this.settings.aiModel})`;

    // Determine fair/accurate reason based on discovered context
    const reason =
      source === 'veto'
        ? `Keputusan diubah oleh Streamer menjadi ${decision}.`
        : this.activeNpc.moderation.flagged
          ? this.activeNpc.moderation.reason
          : this.activeNpc.hidden.hasViolation
            ? this.activeNpc.hidden.expectedReason
            : decision === 'APPROVE'
              ? 'Diizinkan masuk oleh Penjaga Gerbang.'
              : decision === 'REJECT'
                ? 'Ditolak masuk atas pertimbangan Penjaga Gerbang.'
                : 'Ditahan untuk pemeriksaan lebih lanjut di penjara kerajaan.';

    const resolvedVerdictMood: GuardMood =
      decision === 'ARREST'
        ? 'furious'
        : decision === 'REJECT'
          ? verdictRes.mood === 'furious'
            ? 'furious'
            : 'annoyed'
          : verdictRes.mood === 'triumphant'
            ? 'triumphant'
            : 'friendly';

    await this.executeDecisionWithSyncedSpeech(
      decision,
      reason,
      verdictRes.line,
      resolvedVerdictMood,
      seq,
      source,
      1.0,
    );
  }

  private async executeDecisionWithSyncedSpeech(
    decision: Decision,
    reason: string,
    guardLine: string,
    mood: GuardMood,
    seq: number,
    source: DecisionSource = 'manual',
    confidence = 1.0,
  ) {
    if (!this.activeNpc || !this.activeRig) return;
    const npcRef = this.activeNpc;

    this.autoDecisionRemainingMs = null;
    this.autoDecisionTotalMs = null;
    this.vetoCountdownRemainingMs = null;
    this.vetoCountdownTotalMs = null;
    this.pendingAiVerdict = null;
    this.pendingVetoCancelled = false;
    this.verdictSpeechDone = false;

    const targetGuardAnim: GuardAnimState =
      decision === 'APPROVE'
        ? mood === 'annoyed' || mood === 'furious'
          ? 'angry'
          : 'approving'
        : 'angry';
    const isSpicyVerdict =
      npcRef.moderation.flagged ||
      Boolean(
        npcRef.moderation.banterTone &&
          npcRef.moderation.banterTone !== 'none',
      );

    let presented = false;
    const triggerVerdictPresentation = () => {
      if (
        presented ||
        this.destroyed ||
        seq !== this.interrogationSeq ||
        this.activeNpc !== npcRef ||
        !this.activeRig
      ) {
        return;
      }
      presented = true;

      npcRef.decision = decision;
      npcRef.decisionReason = reason;
      npcRef.status = 'decided';
      if (source === 'manual' || source === 'veto') {
        npcRef.suspicion = calculateSuspicion(npcRef, this.settings.toxicLegalized);
      }
      npcRef.dialogue.push({
        id: `dlg_verdict_${Date.now()}`,
        speaker: 'GUARD',
        text: guardLine,
        censoredText: guardLine,
        timestamp: Date.now(),
        topic: 'keputusan_akhir',
      });

      const sourceTag =
        source === 'gift_vip'
          ? 'Jalur Gift (VIP)'
          : source === 'gift_bribe'
            ? 'Jalur Gift (Suap)'
            : source === 'ai'
              ? 'Vonis AI Guard'
              : source === 'veto'
                ? 'Veto Streamer'
                : source === 'manual'
                  ? 'Vonis Manual'
                  : 'Vonis Penjaga';
      const flaggedEv = npcRef.memory.discoveredEvidence.find(
        (e) => e.validationStatus === 'contraband' || e.validationStatus === 'forged',
      );
      const compactMeta =
        npcRef.giftLane && !npcRef.giftLane.blockedByModeration
          ? `${sourceTag} · ${npcRef.giftLane.giftName} (${npcRef.giftLane.coins} koin)`
          : npcRef.giftLane?.blockedByModeration
            ? `${sourceTag} · Gift tidak menembus moderasi`
            : flaggedEv
              ? `${sourceTag} · Bukti: ${flaggedEv.name}`
              : npcRef.requestedRole
                ? `${sourceTag} · ${npcRef.requestedRole}`
                : sourceTag;

      this.currentSpeaker = 'GUARD';
      this.currentLine = guardLine;
      this.currentSubLine = compactMeta;
      this.guardMood = mood;
      this.guardAnim = targetGuardAnim;
      this.interrogationPhaseLabel = `Keputusan: ${decision}`;

      this.stats.totalVisitors += 1;
      this.visitorsProcessedCount += 1;

      const historyItem: DecisionHistoryItem = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        username: npcRef.username,
        displayName: npcRef.displayName,
        avatarUrl: npcRef.avatarUrl,
        avatarFallbackBg: npcRef.appearance.avatarFallbackBg,
        requestedRole: npcRef.requestedRole || 'Pengunjung',
        comment: this.settings.censorSpeech
          ? npcRef.censoredComment || npcRef.comment
          : npcRef.comment,
        decision,
        reason,
        confidence,
        suspicion: npcRef.suspicion,
        source,
        giftName: npcRef.giftLane?.giftName,
        giftCoins: npcRef.giftLane?.coins,
        gifterName: npcRef.giftLane?.gifter,
        giftModerationNote: npcRef.giftLane?.moderationNote,
        scenarioId: npcRef.scenarioId,
        scenarioTitle: npcRef.scenarioLabel,
        expectedOutcome: npcRef.scenarioId ? npcRef.hidden.expectedDecision : undefined,
        isMatchScenario: npcRef.scenarioId
          ? npcRef.hidden.expectedDecision === decision
          : undefined,
      };
      this.decisionHistory.unshift(historyItem);
      if (this.decisionHistory.length > 100) {
        this.decisionHistory.pop();
      }

      if (source === 'ai' || source === 'fallback') {
        this.sessionRecap.totalAiDecisions += 1;
      }
      if (source === 'fallback') {
        this.sessionRecap.fallbackDecisions += 1;
      }
      if (source === 'veto') {
        this.sessionRecap.vetoDecisions += 1;
      }
      if (
        (source === 'ai' || source === 'fallback') &&
        (!this.sessionRecap.mostControversialDecision ||
          confidence < this.sessionRecap.mostControversialDecision.confidence)
      ) {
        this.sessionRecap.mostControversialDecision = {
          username: npcRef.username,
          decision,
          reason,
          confidence,
          source,
        };
      }

      const outcome = applyReputationChange(
        this.reputation,
        decision,
        npcRef,
        this.activeEvent,
      );
      this.reputation = outcome.next;
      saveReputation(this.reputation);

      if (outcome.note) {
        this.showNotice(outcome.note);
      }
      if (outcome.crisisTriggered) {
        this.audio.playArrestHorn();
      }

      if (!this.sessionRecap.funniestVisitor && npcRef.comment.length > 10) {
        this.sessionRecap.funniestVisitor = {
          username: npcRef.username,
          comment: npcRef.comment,
          scenarioTitle: npcRef.scenarioLabel,
        };
      }
      if (
        !this.sessionRecap.sneakiestCriminal &&
        npcRef.hidden.hasViolation &&
        decision !== 'ARREST'
      ) {
        this.sessionRecap.sneakiestCriminal = {
          username: npcRef.username,
          reason: npcRef.hidden.expectedReason,
        };
      }
      if (outcome.wasWrongApproval) this.sessionRecap.wrongApprovals += 1;
      if (outcome.wasWrongReject) this.sessionRecap.wrongRejects += 1;

      if (this.activeEvent) {
        this.activeEvent.remainingVisitors -= 1;
        if (this.activeEvent.remainingVisitors <= 0) {
          this.activeEvent = rollRandomKingdomEvent(this.activeEvent.id);
          this.world.setAtmosphereEvent(
            this.activeEvent.id,
            this.settings.graphicsQuality === 'low',
          );
          this.audio.playKingdomEventCue(this.activeEvent.id);
          this.showNotice(`Event Kerajaan Baru: ${this.activeEvent.title}!`);
          this.showObsEventToast(`Event Kerajaan: ${this.activeEvent.title}`);
        }
      } else {
        this.activeEvent = rollRandomKingdomEvent();
        this.world.setAtmosphereEvent(
          this.activeEvent.id,
          this.settings.graphicsQuality === 'low',
        );
      }

      if (decision === 'APPROVE') {
        this.stats.totalApproved += 1;
        this.recordLeaderboard(npcRef.username, { approvals: 1 });
      }
      if (decision === 'REJECT') this.stats.totalRejected += 1;
      if (decision === 'ARREST') {
        this.stats.totalArrested += 1;
        this.recordLeaderboard(npcRef.username, { arrests: 1 });
      }
      saveStats(this.stats);

      const bannerKey = this.verdictSeq++;
      this.verdictBanner = {
        decision,
        username: npcRef.displayName,
        reason,
        key: bannerKey,
      };
      this.verdictTimer = 2.8;
      this.decisionToast = {
        key: bannerKey,
        decision,
        username: npcRef.displayName,
        reason,
      };
      this.decisionToastTimer = 5.0;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      this.audio.playStampImpact();

      if (decision === 'APPROVE') {
        this.audio.playApproveFanfare();
        this.audio.playGateMove();
        this.spawnBurst(INSPECT_POS.x, 2.0, INSPECT_POS.z, 0xf2c14e, 34);
        this.phase = 'approving_exit';
        this.gateOpenTarget = 1;
      } else if (decision === 'REJECT') {
        this.audio.playRejectLaunch();
        this.spawnBurst(INSPECT_POS.x, 1.5, INSPECT_POS.z, 0xe8dfd1, 28);
        this.activeNpcVel.set(-3.2, 12.2, 11.5);
        this.activeNpcSpin.set(7.5, 5.2, 6.4);
        this.phase = 'rejecting_launch';
        this.phaseTimer = 0;
      } else {
        this.audio.playArrestHorn();
        this.audio.playHandcuffsClick();
        if (!prefersReducedMotion) {
          this.cameraShakeTimer = 0.45;
          this.cameraShakeIntensity = 0.24;
        }
        this.spawnBurst(INSPECT_POS.x, 1.8, INSPECT_POS.z, 0xdc2626, 32);
        this.phase = 'arresting_escort';
        this.phaseTimer = 0;
      }

      this.emitSnapshot(true);
    };

    // Wait for audio readiness so voice, subtitle, stamp banner, SFX, and 3D animation fire together!
    await this.audio.speak(
      guardLine,
      'GUARD',
      mood,
      this.settings.interrogationPaceMs,
      {
        username: npcRef.username,
        guardAnim: targetGuardAnim,
        flagged: isSpicyVerdict,
        onPlaybackStart: triggerVerdictPresentation,
      },
    );
    if (seq === this.interrogationSeq && !this.destroyed) {
      if (!presented) {
        triggerVerdictPresentation();
      }
      this.verdictSpeechDone = true;
    }
  }

  private findAvailableCellIndex(): number {
    const used = new Set(this.prisoners.filter((p) => !p.released).map((p) => p.cellIndex));
    for (let i = 0; i < MAX_PRISON_CELLS; i++) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  private finalizeArrestIntoCell(cellIndex: number) {
    if (!this.activeNpc || !this.activeRig) return;

    const npc = this.activeNpc;
    const cell = this.world.prisonCells[cellIndex];
    cell.doorOpen = false;
    this.audio.playCellDoorSlam();

    const existing = this.prisoners.find((p) => !p.released && p.cellIndex === cellIndex);
    if (existing) {
      this.releasePrisonerInternal(existing.id, false);
    }

    const record: PrisonerRecord = {
      id: `pris_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      npcId: npc.id,
      username: npc.username,
      displayName: npc.displayName,
      avatarUrl: npc.avatarUrl,
      appearance: npc.appearance,
      reason: npc.decisionReason || 'Pelanggaran berat terhadap hukum kerajaan.',
      evidenceSummary: '',
      cellIndex,
      arrestedAt: Date.now(),
      sentenceSeconds: 180,
      remainingSeconds: 180,
      released: false,
    };

    this.activeRig.root.position.copy(cell.center);
    this.activeRig.root.rotation.set(0, 0.62, 0);
    this.activeRig.shadowPlane.visible = true;
    this.prisonerRigs.set(record.id, this.activeRig);
    this.prisoners.push(record);
    savePrisoners(this.prisoners);

    this.activeRig = null;
    this.activeNpc = null;
    saveActiveQueueState(null, this.queue);
    this.phase = 'cooldown';
    this.phaseTimer = 0.85;
    this.showNotice(`${record.displayName} dijebloskan ke Sel #${cellIndex + 1}.`);
    this.emitSnapshot(true);
  }

  private cleanupActiveNpc(status: VisitorNPC['status']) {
    if (this.activeNpc) {
      this.activeNpc.status = status;
    }
    if (this.activeRig) {
      this.scene.remove(this.activeRig.root);
      disposeCharacterRig(this.activeRig);
      this.activeRig = null;
    }
    this.activeNpc = null;
    saveActiveQueueState(null, this.queue);
    this.phase = 'cooldown';
    this.phaseTimer = 0.65;
    this.emitSnapshot(true);
  }

  private restorePrisonerRigs() {
    this.prisoners.forEach((p) => {
      if (p.released) return;
      const cell = this.world.prisonCells[p.cellIndex % MAX_PRISON_CELLS];
      const rig = createStrangerNpcRig(p.appearance, this.textures.contactShadow);
      rig.root.position.copy(cell.center);
      rig.root.rotation.set(0, 0.62, 0);
      this.scene.add(rig.root);
      this.prisonerRigs.set(p.id, rig);
    });
  }

  private updatePrisoners(dt: number) {
    this.cellPrisonerTimer += dt;
    let changed = false;

    for (const p of this.prisoners) {
      if (p.released) continue;
      const rig = this.prisonerRigs.get(p.id);
      if (rig) {
        const cell = this.world.prisonCells[p.cellIndex % MAX_PRISON_CELLS];
        rig.root.position.x = cell.center.x + Math.sin(this.elapsedTime * 0.6 + p.cellIndex) * 0.3;
        animateNpcRig(rig, 'imprisoned', this.elapsedTime + p.cellIndex * 2, dt);
      }

      if (this.cellPrisonerTimer >= 1) {
        p.remainingSeconds = Math.max(0, p.remainingSeconds - 1);
        if (p.remainingSeconds === 0) {
          this.releasePrisonerInternal(p.id, true);
          changed = true;
        }
      }
    }

    if (this.cellPrisonerTimer >= 1) {
      this.cellPrisonerTimer = 0;
      if (changed) savePrisoners(this.prisoners);
    }
  }

  private updateReleaseWalkers(dt: number) {
    for (let i = this.releaseWalker.length - 1; i >= 0; i--) {
      const w = this.releaseWalker[i];
      w.timer += dt;
      w.pos.z += dt * 3.0;
      w.pos.x += dt * 1.1;
      w.rig.root.position.copy(w.pos);
      w.rig.root.lookAt(w.pos.x + 1, 0, w.pos.z + 3);
      animateNpcRig(w.rig, 'walking', this.elapsedTime, dt);
      if (w.timer > 4.5) {
        this.scene.remove(w.rig.root);
        disposeCharacterRig(w.rig);
        this.releaseWalker.splice(i, 1);
      }
    }
  }

  private spawnKingdomCrowd() {
    const walkerRoutes: { seed: string; speed: number; pts: [number, number][] }[] = [
      {
        seed: 'warga_pasar_1',
        speed: 1.55,
        pts: [
          [-3.2, -9.2],
          [-6.4, -14.2],
          [-2.6, -18.2],
          [2.4, -15.4],
        ],
      },
      {
        seed: 'warga_pasar_2',
        speed: 1.4,
        pts: [
          [3.6, -10.0],
          [7.8, -14.5],
          [3.4, -19.2],
          [-2.2, -13.5],
        ],
      },
      {
        seed: 'warga_jalan_3',
        speed: 1.75,
        pts: [
          [-9.5, -15.8],
          [0.8, -16.8],
          [9.2, -16.2],
          [0.2, -12.6],
        ],
      },
      {
        seed: 'warga_jalan_4',
        speed: 1.5,
        pts: [
          [8.6, -19.0],
          [0.4, -20.2],
          [-8.8, -19.4],
          [-1.5, -14.8],
        ],
      },
      {
        seed: 'warga_timur_5',
        speed: 1.65,
        pts: [
          [4.2, -8.8],
          [9.4, -10.5],
          [9.8, -17.2],
          [4.5, -16.8],
        ],
      },
      {
        seed: 'warga_barat_6',
        speed: 1.45,
        pts: [
          [-4.2, -8.5],
          [-9.6, -10.2],
          [-9.2, -15.0],
          [-4.0, -13.8],
        ],
      },
      {
        seed: 'warga_istana_7',
        speed: 1.6,
        pts: [
          [-1.6, -12.2],
          [2.6, -12.4],
          [1.8, -19.6],
          [-2.2, -19.0],
        ],
      },
      {
        seed: 'warga_istana_8',
        speed: 1.35,
        pts: [
          [5.5, -13.6],
          [-3.2, -11.4],
          [-5.6, -15.6],
          [2.8, -18.2],
        ],
      },
    ];

    walkerRoutes.forEach((route, idx) => {
      const rig = createStrangerNpcRig(generateAppearance(route.seed), this.textures.contactShadow);
      const waypoints = route.pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
      rig.root.position.copy(waypoints[0]);
      rig.root.lookAt(waypoints[1]);
      this.scene.add(rig.root);
      this.crowdNpcs.push({
        rig,
        waypoints,
        wpIndex: 1,
        speed: route.speed,
        idleMode: 'walking',
        phase: idx * 1.3,
      });
    });

    // Stationary/chatting citizen clusters around market stalls & town well
    const clusters: {
      seed: string;
      pos: [number, number];
      look: [number, number];
      anim: NPCAnimState;
    }[] = [
      { seed: 'pedagang_kiri', pos: [-5.5, -10.6], look: [-6.4, -11.2], anim: 'talking' },
      { seed: 'pembeli_kiri', pos: [-6.3, -12.6], look: [-5.5, -10.6], anim: 'idle' },
      { seed: 'pedagang_kanan', pos: [5.5, -11.0], look: [6.4, -11.6], anim: 'talking' },
      { seed: 'pembeli_kanan', pos: [6.2, -13.0], look: [5.5, -11.0], anim: 'happy' },
      { seed: 'warga_sumur_1', pos: [-3.6, -16.7], look: [-4.6, -17.6], anim: 'talking' },
      { seed: 'warga_sumur_2', pos: [-4.5, -18.7], look: [-3.6, -16.7], anim: 'idle' },
    ];

    clusters.forEach((c, idx) => {
      const rig = createStrangerNpcRig(generateAppearance(c.seed), this.textures.contactShadow);
      rig.root.position.set(c.pos[0], 0, c.pos[1]);
      rig.root.lookAt(c.look[0], 0, c.look[1]);
      this.scene.add(rig.root);
      this.crowdNpcs.push({
        rig,
        waypoints: [],
        wpIndex: 0,
        speed: 0,
        idleMode: c.anim,
        lookTarget: new THREE.Vector3(c.look[0], 0, c.look[1]),
        phase: idx * 1.7 + 0.5,
      });
    });
  }

  private updateCrowd(dt: number) {
    for (const npc of this.crowdNpcs) {
      if (npc.waypoints.length >= 2) {
        const target = npc.waypoints[npc.wpIndex];
        const dx = target.x - npc.rig.root.position.x;
        const dz = target.z - npc.rig.root.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.35) {
          npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
        } else {
          const step = Math.min(dist, npc.speed * dt);
          npc.rig.root.position.x += (dx / dist) * step;
          npc.rig.root.position.z += (dz / dist) * step;
          npc.rig.root.lookAt(target.x, 0, target.z);
        }
        animateNpcRig(npc.rig, 'walking', this.elapsedTime + npc.phase, dt);
      } else {
        if (npc.lookTarget) {
          npc.rig.root.lookAt(npc.lookTarget);
        }
        animateNpcRig(npc.rig, npc.idleMode, this.elapsedTime + npc.phase, dt);
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number) {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = x + (Math.random() - 0.5) * 0.5;
      positions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.5;
      positions[i * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      velocities[i * 3] = (Math.random() - 0.5) * 7.5;
      velocities[i * 3 + 1] = Math.random() * 6.5 + 1.5;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 7.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.28,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.particles.push({ points, velocities, age: 0, maxAge: 1.25 });
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.points);
        p.points.geometry.dispose();
        (p.points.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const attr = p.points.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let j = 0; j < attr.count; j++) {
        arr[j * 3] += p.velocities[j * 3] * dt;
        arr[j * 3 + 1] += p.velocities[j * 3 + 1] * dt;
        arr[j * 3 + 2] += p.velocities[j * 3 + 2] * dt;
        p.velocities[j * 3 + 1] -= 9.8 * dt;
      }
      attr.needsUpdate = true;
      (p.points.material as THREE.PointsMaterial).opacity = 1 - p.age / p.maxAge;
    }
  }

  private emitProjection() {
    if (!this.activeNpc || !this.activeRig) {
      this.callbacks.onProjection(null);
      return;
    }
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    _projVec.copy(this.activeRig.root.position);
    _projVec.y += this.activeRig.headWorldHeight + 0.48;
    _projVec.project(this.camera);

    if (_projVec.z > 1 || _projVec.z < -1) {
      this.callbacks.onProjection(null);
      return;
    }

    const x = (_projVec.x * 0.5 + 0.5) * w;
    const y = (-_projVec.y * 0.5 + 0.5) * h;

    this.callbacks.onProjection({
      visible: x > -60 && x < w + 60 && y > -40 && y < h + 40,
      x,
      y,
      username: this.activeNpc.displayName,
      avatarUrl: this.activeNpc.avatarUrl,
      avatarFallbackBg: this.activeNpc.appearance.avatarFallbackBg,
      statusText:
        this.phase === 'approaching'
          ? 'Mendekat'
          : this.phase === 'deliberating'
            ? 'Menimbang…'
            : this.phase === 'veto_window'
              ? `Usul: ${this.pendingAiVerdict?.decision || ''}`
              : this.phase === 'awaiting_decision'
                ? 'Tunggu Keputusanmu'
                : this.phase === 'interrogating'
                  ? this.interrogationPhaseLabel
                  : this.activeNpc.decision ?? '',
    });
  }

  private emitSnapshot(force: boolean) {
    if (!force && this.elapsedTime - this.lastSnapshotTime < 0.45) return;
    this.lastSnapshotTime = this.elapsedTime;
    this.callbacks.onSnapshot({
      activeNpc: this.activeNpc
        ? {
            ...this.activeNpc,
            memory: { ...this.activeNpc.memory },
            dialogue: [...this.activeNpc.dialogue],
          }
        : null,
      queue: [...this.queue],
      prisoners: this.prisoners.filter((p) => !p.released).map((p) => ({ ...p })),
      prisonCapacity: MAX_PRISON_CELLS,
      stats: { ...this.stats },
      leaderboard: this.leaderboard.map((entry) => ({ ...entry })),
      reputation: { ...this.reputation },
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      canInspectMore: false,
      sessionRecap: { ...this.sessionRecap },
      decisionHistory: [...this.decisionHistory],
      currentSpeaker: this.currentSpeaker,
      currentLine: this.currentLine,
      currentSubLine: this.currentSubLine,
      interrogationPhase: this.interrogationPhaseLabel,
      awaitingDecision:
        this.phase === 'awaiting_decision' ||
        (this.phase === 'interrogating' && this.settings.decisionMode === 'manual'),
      autoDecisionRemainingMs: this.autoDecisionRemainingMs,
      autoDecisionTotalMs: this.autoDecisionTotalMs,
      vetoCountdownRemainingMs: this.vetoCountdownRemainingMs,
      vetoCountdownTotalMs: this.vetoCountdownTotalMs,
      pendingAiVerdict: this.pendingAiVerdict ? { ...this.pendingAiVerdict } : null,
      guardMood: this.guardMood,
      verdictBanner: this.verdictBanner,
      decisionToast: this.decisionToast,
      liveState: this.liveState,
      reconnectAttempt: this.reconnectAttempt,
      liveError: this.liveError,
      aiStatus: this.aiStatus,
      aiStatusDetail: this.aiStatusDetail,
      lowFpsWarning: this.lowFpsWarning,
      activeNotice: this.activeNotice,
      obsEventToast: this.obsEventToast,
    });
  }

  private showNotice(msg: string) {
    this.activeNotice = msg;
    this.noticeTimer = 3.8;
  }

  private showObsEventToast(msg: string) {
    this.obsEventToast = msg;
    this.obsEventToastTimer = 5.0;
  }

  private recordLeaderboard(
    rawUsername: string,
    delta: { approvals?: number; arrests?: number; giftCoins?: number },
  ) {
    const clean = sanitizeUsername(rawUsername);
    const existing = this.leaderboard.find(
      (e) => e.username.toLowerCase() === clean.toLowerCase(),
    );
    if (existing) {
      existing.approvals += delta.approvals ?? 0;
      existing.arrests += delta.arrests ?? 0;
      existing.giftCoins += delta.giftCoins ?? 0;
    } else {
      this.leaderboard.push({
        username: clean,
        approvals: delta.approvals ?? 0,
        arrests: delta.arrests ?? 0,
        giftCoins: delta.giftCoins ?? 0,
      });
    }
    if (this.leaderboard.length > 80) {
      this.leaderboard.sort(
        (a, b) =>
          b.giftCoins + b.arrests * 10 + b.approvals * 5 -
          (a.giftCoins + a.arrests * 10 + a.approvals * 5),
      );
      this.leaderboard = this.leaderboard.slice(0, 80);
    }
    saveLeaderboard(this.leaderboard);
  }

  // ===== PUBLIC API =====

  unlockAudio() {
    this.audio.unlock();
  }

  private speakSideGuardReaction(
    guardLine: string,
    subLine: string,
    mood: GuardMood,
    guardAnim: GuardAnimState,
    username?: string,
  ) {
    const seq = this.interrogationSeq;
    const expectedPhase = this.phase;
    void this.audio.speak(guardLine, 'GUARD', mood, this.settings.interrogationPaceMs, {
      username,
      guardAnim,
      onPlaybackStart: () => {
        if (this.destroyed || seq !== this.interrogationSeq || this.phase !== expectedPhase) {
          return;
        }
        this.currentSpeaker = 'GUARD';
        this.currentLine = guardLine;
        this.currentSubLine = subLine;
        this.guardMood = mood;
        this.guardAnim = guardAnim;
        this.emitSnapshot(true);
      },
    });
  }

  handleLiveEvent(evt: LiveBridgeEvent) {
    if (evt.source === 'manual') {
      this.audio.unlock();
    }
    if (evt.type === 'comment') {
      this.handleIncomingComment({
        username: evt.username,
        comment: evt.comment,
        avatarUrl: evt.avatarUrl,
        source: evt.source,
      });
      return;
    }

    const cleanUser = sanitizeUsername(evt.username);

    if (evt.type === 'gift') {
      if (!this.settings.liveGiftInteractions) return;
      const cleanGift = evt.giftName.replace(/[\r\n<>]/g, '').slice(0, 32) || 'Hadiah';
      const totalCoins = Math.max(1, Math.round(evt.coins));
      this.recordLeaderboard(cleanUser, { giftCoins: totalCoins });

      const isBailGift =
        this.prisoners.length > 0 &&
        (totalCoins >= this.settings.bailGiftThreshold ||
          /galaxy|lion|universe|castle/i.test(cleanGift));

      if (isBailGift) {
        const freed = this.prisoners[0];
        this.releasePrisonerInternal(freed.id, false);
        savePrisoners(this.prisoners);
        this.audio.playApproveFanfare();
        this.spawnBurst(INSPECT_POS.x, 2.2, INSPECT_POS.z, 0xf2c14e, 26);
        this.spawnBurst(-9.5, 2.2, 5.2, 0x38bdf8, 26);
        const msg = `Bantuan Hukum! @${cleanUser} kirim ${cleanGift} (${totalCoins} koin), ${freed.displayName} bebas!`;
        this.showNotice(msg);
        this.showObsEventToast(msg);
        if (this.phase === 'idle' || this.phase === 'awaiting_decision') {
          this.speakSideGuardReaction(
            `Widih @${cleanUser} ngirim ${cleanGift}! Tebusan sah diterima, tahanan ${freed.displayName} resmi bebas hari ini!`,
            'Bantuan hukum dari gift penonton',
            'triumphant',
            'approving',
            cleanUser,
          );
        }
        this.emitSnapshot(true);
        return;
      }

      const modConfig = {
        enabled: this.settings.moderationEnabled,
        strictness: this.settings.moderationStrictness,
        censorSpeech: this.settings.censorSpeech,
        toxicLegalized: this.settings.toxicLegalized,
        customBlockedWords: this.settings.customBlockedWords,
        allowedExceptions: this.settings.allowedExceptions,
      };

      // Bila Gift = Izin Masuk (giftEntryEnabled) aktif -> Jalur Gift otomatis (suap / VIP)
      if (this.settings.giftEntryEnabled) {
        const laneType: 'suap' | 'vip' =
          totalCoins >= this.settings.vipGiftThreshold ? 'vip' : 'suap';
        const giftLaneInfo = {
          laneType,
          label: (laneType === 'vip' ? 'Jalur Gift (VIP)' : 'Jalur Gift (suap)') as
            | 'Jalur Gift (VIP)'
            | 'Jalur Gift (suap)',
          giftName: cleanGift,
          coins: totalCoins,
          gifter: cleanUser,
          pending: true,
        };

        // Cek batas opsional per 10 menit
        if (!this.giftLimiter.canUse(this.settings.maxGiftLanePer10Min)) {
          const limitNotice = `Batas Jalur Gift (${this.settings.maxGiftLanePer10Min} per 10 menit) penuh! @${cleanUser} diproses normal.`;
          this.showNotice(limitNotice);
          this.showObsEventToast(limitNotice);
          // Fallback ke efek komedi/antrean jika kuota habis
        } else {
          // 1) Jika pemberi gift sedang aktif di gerbang
          const canInterceptActive =
            this.activeNpc &&
            this.activeNpc.username.toLowerCase() === cleanUser.toLowerCase() &&
            this.activeNpc.status !== 'decided' &&
            this.activeNpc.status !== 'exited' &&
            this.activeNpc.status !== 'imprisoned' &&
            this.phase !== 'approving_exit' &&
            this.phase !== 'rejecting_launch' &&
            this.phase !== 'arresting_escort' &&
            this.phase !== 'speaking_verdict' &&
            this.phase !== 'cooldown';

          if (canInterceptActive && this.activeNpc) {
            let hadCustomComment = false;
            if (evt.comment && evt.comment.trim()) {
              const refreshed = createNpcFromComment({
                username: cleanUser,
                comment: evt.comment.trim(),
                source: evt.source,
                avatarUrl: evt.avatarUrl,
                moderationConfig: modConfig,
              });
              this.activeNpc.comment = refreshed.comment;
              this.activeNpc.censoredComment = refreshed.censoredComment;
              this.activeNpc.moderation = refreshed.moderation;
              hadCustomComment = true;
            }
            this.activeNpc.giftLane = giftLaneInfo;
            this.prefetchNpcAndGiftAudio(this.activeNpc);
            this.spawnBurst(INSPECT_POS.x, 2.1, INSPECT_POS.z, 0xfbbf24, 24);
            if (this.phase === 'approaching') {
              const msg = `${giftLaneInfo.label}! @${cleanUser} kirim ${cleanGift} (${totalCoins} koin).`;
              this.showNotice(msg);
              this.showObsEventToast(msg);
              this.emitSnapshot(true);
              return;
            }
            const seq = ++this.interrogationSeq;
            this.interrogationBusy = false;
            this.audio.stopSpeech();
            this.pendingVetoCancelled = true;
            this.pendingAiVerdict = null;
            this.vetoCountdownRemainingMs = null;
            this.vetoCountdownTotalMs = null;
            this.autoDecisionRemainingMs = null;
            this.autoDecisionTotalMs = null;
            void this.processGiftLaneAtGate(this.activeNpc, seq, {
              forceNpcSpeak: hadCustomComment,
            });
            return;
          }

          // 2) Jika ada di antrean atau buat NPC baru dari komentarnya
          const qIdx = this.queue.findIndex(
            (n) => n.username.toLowerCase() === cleanUser.toLowerCase(),
          );
          let targetNpc: VisitorNPC;
          if (qIdx >= 0) {
            const [existing] = this.queue.splice(qIdx, 1);
            targetNpc = existing;
            targetNpc.giftLane = giftLaneInfo;
            targetNpc.scenarioLabel =
              laneType === 'vip' ? `VIP Pass (${cleanGift})` : `Gift (${cleanGift})`;
            if (evt.comment) {
              targetNpc = createNpcFromComment({
                username: cleanUser,
                comment: evt.comment,
                source: evt.source,
                avatarUrl: evt.avatarUrl,
                moderationConfig: modConfig,
              });
              targetNpc.giftLane = giftLaneInfo;
              targetNpc.scenarioLabel =
                laneType === 'vip' ? `VIP Pass (${cleanGift})` : `Gift (${cleanGift})`;
            }
          } else {
            const defaultComment =
              evt.comment ||
              (laneType === 'vip'
                ? `Permisi penjaga, saya bawa jalur prioritas ${cleanGift} nih, izin lewat!`
                : `Permisi Bang Penjaga, titip ${cleanGift} (${totalCoins} koin) buat jaga gerbang.`);
            targetNpc = createNpcFromComment({
              username: cleanUser,
              comment: defaultComment,
              source: evt.source,
              avatarUrl: evt.avatarUrl,
              moderationConfig: modConfig,
            });
            targetNpc.giftLane = giftLaneInfo;
            targetNpc.scenarioLabel =
              laneType === 'vip' ? `VIP Pass (${cleanGift})` : `Gift (${cleanGift})`;
            this.stats.totalNpcsCreated += 1;
            saveStats(this.stats);
          }

          // VIP Pass dimajukan ke depan antrean; suap lewat Jalur Gift juga diprioritaskan
          if (this.queue.length >= this.settings.maxActiveQueue && this.queue.length > 0) {
            this.queue.pop();
          }
          this.queue.unshift(targetNpc);
          saveActiveQueueState(this.activeNpc, this.queue);
          this.prefetchNpcAndGiftAudio(targetNpc);

          const modCheck = evaluateGiftLaneModeration({
            moderation: targetNpc.moderation,
            toxicLegalized: this.settings.toxicLegalized,
            giftBypassModeration: this.settings.giftBypassModeration,
          });
          this.spawnBurst(
            laneType === 'vip' ? INSPECT_POS.x : GUARD_POS.x,
            2.1,
            laneType === 'vip' ? INSPECT_POS.z : GUARD_POS.z,
            modCheck.allowed ? 0xfbbf24 : 0xdc2626,
            24,
          );
          const toastMsg = modCheck.allowed
            ? `${giftLaneInfo.label}! @${cleanUser} (${cleanGift} · ${totalCoins} koin) segera meluncur masuk!`
            : `Peringatan: @${cleanUser} kirim ${cleanGift}, tetapi komentarnya diawasi moderasi!`;
          this.showNotice(toastMsg);
          this.showObsEventToast(toastMsg);
          this.emitSnapshot(true);
          return;
        }
      }

      // Legacy behavior (ketika "Gift = Izin Masuk" nonaktif atau kuota 10 menit habis)
      if (totalCoins >= this.settings.vipGiftThreshold) {
        this.audio.playApproveFanfare();
        this.spawnBurst(INSPECT_POS.x, 2.1, INSPECT_POS.z, 0xfbbf24, 24);
        const qIdx = this.queue.findIndex(
          (n) => n.username.toLowerCase() === cleanUser.toLowerCase(),
        );
        if (qIdx > 0) {
          const [vipNpc] = this.queue.splice(qIdx, 1);
          vipNpc.scenarioLabel = `VIP Pass (${cleanGift})`;
          this.queue.unshift(vipNpc);
          saveActiveQueueState(this.activeNpc, this.queue);
          this.prefetchNpcAndGiftAudio(vipNpc);
        } else if (qIdx === -1 && this.queue.length < this.settings.maxActiveQueue) {
          const vipNpc = createNpcFromComment({
            username: cleanUser,
            comment:
              evt.comment ||
              `Permisi penjaga, saya membawa jalur prioritas (${cleanGift}) untuk melapor ke gerbang.`,
            source: evt.source,
            avatarUrl: evt.avatarUrl,
            moderationConfig: modConfig,
          });
          vipNpc.scenarioLabel = `VIP Pass (${cleanGift})`;
          this.stats.totalNpcsCreated += 1;
          saveStats(this.stats);
          this.queue.unshift(vipNpc);
          saveActiveQueueState(this.activeNpc, this.queue);
          this.prefetchNpcAndGiftAudio(vipNpc);
          this.queueProfileEnrichment(vipNpc);
        }
        const msg = `VIP Pass! @${cleanUser} (${cleanGift} · ${totalCoins} koin) maju ke antrean terdepan!`;
        this.showNotice(msg);
        this.showObsEventToast(msg);
        if (this.phase === 'awaiting_decision') {
          this.speakSideGuardReaction(
            `Wah ada jalur VIP dari @${cleanUser} bawa ${cleanGift}! Oke masuk antrean paling depan, tapi tetep gue periksa ya!`,
            'VIP Pass memajukan antrean · Keputusan akhir tetap di Bos',
            'friendly',
            'approving',
            cleanUser,
          );
        }
        this.emitSnapshot(true);
        return;
      }

      // Low/medium gift = "suap" lucu ke penjaga (tidak bypass keputusan)
      this.spawnBurst(GUARD_POS.x, 2.0, GUARD_POS.z, 0xe5a93c, 22);
      const bribeMsg = `@${cleanUser} kirim ${cleanGift} (${totalCoins} koin) buat merayu penjaga!`;
      this.showNotice(bribeMsg);
      this.showObsEventToast(bribeMsg);
      if (this.phase === 'idle' || this.phase === 'awaiting_decision') {
        const tempted = Math.random() > 0.45;
        const guardLine = tempted
          ? `Eh buset @${cleanUser} ngirim ${cleanGift} segala, lumayan nih buat beli kopi jaga malam... eh tapi tetep Bos yang pencet 1/2/3!`
          : `Heh @${cleanUser}! Dikira gue bisa disogok pakai ${cleanGift} doang?! Enak aja, keputusan tetap di tangan Bos!`;
        this.speakSideGuardReaction(
          guardLine,
          'Upaya suap dari gift penonton',
          tempted ? 'friendly' : 'annoyed',
          tempted ? 'talking' : 'angry',
          cleanUser,
        );
      }
      this.emitSnapshot(true);
      return;
    }

    if (evt.type === 'follow') {
      if (!this.settings.liveFollowWelcome) return;
      const msg = `Pengikut baru @${cleanUser} disambut sebagai Warga Baru di gerbang!`;
      this.showNotice(msg);
      this.showObsEventToast(msg);
      if (
        this.queue.length < this.settings.maxActiveQueue &&
        !this.queue.some((n) => n.username.toLowerCase() === cleanUser.toLowerCase()) &&
        !this.prisoners.some((p) => !p.released && p.username.toLowerCase() === cleanUser.toLowerCase())
      ) {
        const newcomer = createNpcFromComment({
          username: cleanUser,
          comment: 'Halo Penjaga! Saya warga baru yang baru saja mengikuti siaran dan ingin melihat isi kota.',
          source: evt.source,
          avatarUrl: evt.avatarUrl,
          moderationConfig: {
            enabled: this.settings.moderationEnabled,
            strictness: this.settings.moderationStrictness,
            censorSpeech: this.settings.censorSpeech,
            toxicLegalized: this.settings.toxicLegalized,
            customBlockedWords: this.settings.customBlockedWords,
            allowedExceptions: this.settings.allowedExceptions,
          },
        });
        newcomer.scenarioLabel = 'Warga Baru (Follow)';
        this.stats.totalNpcsCreated += 1;
        saveStats(this.stats);
        this.queue.push(newcomer);
        saveActiveQueueState(this.activeNpc, this.queue);
        this.queueProfileEnrichment(newcomer);
      }
      this.emitSnapshot(true);
      return;
    }

    if (evt.type === 'like') {
      if (!this.settings.liveLikeCheer) return;
      this.likeAccumulator += Math.max(1, evt.likeCount);
      if (this.likeAccumulator >= 15) {
        const milestone = this.likeAccumulator;
        this.likeAccumulator = 0;
        this.windBoostTimer = 4.8;
        this.spawnBurst(-3.5, 4.5, 1.5, 0xf2c14e, 20);
        this.spawnBurst(3.5, 4.5, 1.5, 0xf2c14e, 20);
        const msg = `Sorakan ${milestone} Like dari penonton (@${cleanUser})! Bendera kerajaan berkibar kencang!`;
        this.showNotice(msg);
        this.showObsEventToast(msg);
        this.emitSnapshot(true);
      }
      return;
    }

    if (evt.type === 'share') {
      const msg = `@${cleanUser} membagikan siaran LIVE ke warga sekitar!`;
      this.showNotice(msg);
      this.showObsEventToast(msg);
      this.emitSnapshot(true);
      return;
    }

    if (evt.type === 'join') {
      const msg = `@${cleanUser} baru tiba di luar tembok kerajaan.`;
      this.showObsEventToast(msg);
      if (!this.activeNotice) {
        this.showNotice(msg);
      }
      this.emitSnapshot(true);
    }
  }

  handleIncomingComment(evt: IncomingCommentEvent) {
    if (evt.source === 'manual') {
      this.audio.unlock();
    }
    const cleanUser = sanitizeUsername(evt.username);
    const sanitized = sanitizeCommentInput(evt.comment);
    if (!sanitized.text) {
      if (evt.source === 'manual' && sanitized.rejectedReason) {
        this.showNotice(sanitized.rejectedReason);
        this.emitSnapshot(true);
      }
      return;
    }
    const cleanComment = sanitized.text;

    this.stats.totalCommentsReceived += 1;

    if (!this.deduplicator.checkAndMark(cleanUser, cleanComment)) {
      this.stats.totalDuplicatesBlocked += 1;
      saveStats(this.stats);
      this.showNotice(`Komentar duplikat dari @${cleanUser} diabaikan.`);
      this.emitSnapshot(true);
      return;
    }

    if (this.queue.length >= this.settings.maxActiveQueue) {
      this.showNotice(`Antrean penuh (${this.settings.maxActiveQueue}). Tunggu giliran berikutnya.`);
      this.emitSnapshot(true);
      return;
    }

    if (this.prisoners.some((p) => !p.released && p.username.toLowerCase() === cleanUser.toLowerCase())) {
      this.showNotice(`@${cleanUser} masih di sel penjara kerajaan.`);
      this.emitSnapshot(true);
      return;
    }

    const npc = createNpcFromComment({
      username: cleanUser,
      comment: cleanComment,
      source: evt.source,
      avatarUrl: evt.avatarUrl,
      moderationConfig: {
        enabled: this.settings.moderationEnabled,
        strictness: this.settings.moderationStrictness,
        censorSpeech: this.settings.censorSpeech,
        toxicLegalized: this.settings.toxicLegalized,
        customBlockedWords: this.settings.customBlockedWords,
        allowedExceptions: this.settings.allowedExceptions,
      },
    });

    if (npc.moderation.flagged) {
      this.stats.totalCommentsFiltered += 1;
      this.stats.totalLanguageViolations += 1;
    }
    this.stats.totalNpcsCreated += 1;
    saveStats(this.stats);

    this.queue.push(npc);
    saveActiveQueueState(this.activeNpc, this.queue);
    if (this.queue.length <= 2) {
      this.prefetchNpcAndGiftAudio(npc);
    }
    this.queueProfileEnrichment(npc);
    this.showNotice(`${npc.displayName} masuk ke antrean gerbang.`);
    this.emitSnapshot(true);
  }

  enqueueDemoScenario(scenario: DemoScenario, silent = false) {
    this.audio.unlock();
    const npc = createNpcFromComment({
      username: scenario.username,
      comment: scenario.comment,
      source: 'demo',
      scenario,
      moderationConfig: {
        enabled: this.settings.moderationEnabled,
        strictness: this.settings.moderationStrictness,
        censorSpeech: this.settings.censorSpeech,
        toxicLegalized: this.settings.toxicLegalized,
        customBlockedWords: this.settings.customBlockedWords,
        allowedExceptions: this.settings.allowedExceptions,
      },
    });

    if (npc.moderation.flagged) {
      this.stats.totalCommentsFiltered += 1;
      this.stats.totalLanguageViolations += 1;
    }
    this.stats.totalCommentsReceived += 1;
    this.stats.totalNpcsCreated += 1;
    saveStats(this.stats);

    if (silent) {
      this.queue.push(npc);
    } else {
      this.queue.unshift(npc);
      this.showNotice(`Skenario #${scenario.number}: ${scenario.title} disiapkan.`);
    }
    if (!silent || this.queue.length <= 2) {
      this.prefetchNpcAndGiftAudio(npc);
    }
    saveActiveQueueState(this.activeNpc, this.queue);
    this.emitSnapshot(true);
  }

  releasePrisoner(prisonerId: string) {
    this.audio.unlock();
    this.releasePrisonerInternal(prisonerId, true);
    savePrisoners(this.prisoners);
    this.emitSnapshot(true);
  }

  releaseAllPrisoners() {
    this.audio.unlock();
    const ids = this.prisoners.map((p) => p.id);
    ids.forEach((id) => this.releasePrisonerInternal(id, false));
    savePrisoners(this.prisoners);
    if (ids.length > 0) {
      this.audio.playCellDoorSlam();
      this.showNotice(`Seluruh ${ids.length} tahanan dibebaskan.`);
    }
    this.emitSnapshot(true);
  }

  resize() {
    this.handleResize();
  }

  private releasePrisonerInternal(prisonerId: string, withNotice: boolean) {
    const idx = this.prisoners.findIndex((p) => p.id === prisonerId);
    if (idx === -1) return;
    const rec = this.prisoners[idx];
    rec.released = true;

    const cell = this.world.prisonCells[rec.cellIndex % MAX_PRISON_CELLS];
    cell.doorOpen = true;
    const timerId = window.setTimeout(() => {
      this.pendingTimers.delete(timerId);
      if (!this.destroyed) cell.doorOpen = false;
    }, 2400);
    this.pendingTimers.add(timerId);

    const rig = this.prisonerRigs.get(prisonerId);
    if (rig) {
      this.prisonerRigs.delete(prisonerId);
      this.releaseWalker.push({ rig, pos: rig.root.position.clone(), timer: 0 });
    }
    this.prisoners.splice(idx, 1);

    if (withNotice) {
      this.audio.playCellDoorSlam();
      this.showNotice(`${rec.displayName} bebas dari Sel #${rec.cellIndex + 1}.`);
    }
  }

  setCameraPreset(preset: CameraPreset) {
    const p = CAMERA_PRESETS[preset];
    this.camTargetPos.copy(p.pos);
    this.camTargetLook.copy(p.target);
    this.cameraLerpActive = true;
  }

  updateSettings(next: GameSettings) {
    const prevQuality = this.settings.graphicsQuality;
    this.settings = { ...next };
    this.audio.updateSettings(this.settings);
    if (prevQuality !== this.settings.graphicsQuality) {
      this.applyGraphicsQuality(this.settings.graphicsQuality);
      this.lowFpsWarning = null;
      this.lowFpsDismissed = true;
      this.lowFpsStreak = 0;
    }
    if (this.settings.aiMode === 'builtin') {
      this.aiStatus = 'siap';
      this.aiStatusDetail = 'Mode Lokal';
    } else if (this.aiStatus !== 'menganalisis') {
      this.aiStatusDetail = `AI Siap (${this.settings.aiModel})`;
    }
    this.emitSnapshot(true);
  }

  dismissLowFpsWarning() {
    this.lowFpsWarning = null;
    this.lowFpsDismissed = true;
    this.emitSnapshot(true);
  }

  resetStats() {
    this.stats = { ...DEFAULT_STATS };
    this.leaderboard = [];
    this.reputation = { ...DEFAULT_REPUTATION };
    this.sessionRecap = createDefaultRecap();
    this.decisionHistory = [];
    saveStats(this.stats);
    saveLeaderboard(this.leaderboard);
    saveReputation(this.reputation);
    this.emitSnapshot(true);
  }

  connectTikTok(wsUrl: string) {
    this.audio.unlock();
    this.stopAutoSimulator();
    this.bridge.connect(wsUrl);
  }

  retryTikTok() {
    this.audio.unlock();
    this.stopAutoSimulator();
    this.bridge.retry();
  }

  disconnectTikTok() {
    this.bridge.disconnect();
  }

  startAutoSimulator() {
    this.audio.unlock();
    if (this.autoSimTimer !== null) return;
    this.showNotice('Simulasi otomatis komentar TikTok LIVE aktif.');
    const pushOne = () => {
      const item = SIMULATED_LIVE_FEED[this.autoSimCursor % SIMULATED_LIVE_FEED.length];
      this.autoSimCursor += 1;
      this.handleIncomingComment({
        username: `${item.username}_${Math.floor(Math.random() * 90 + 10)}`,
        comment: item.comment,
        source: 'auto_sim',
      });
    };
    pushOne();
    this.autoSimTimer = window.setInterval(pushOne, 9500);
  }

  stopAutoSimulator() {
    if (this.autoSimTimer !== null) {
      window.clearInterval(this.autoSimTimer);
      this.autoSimTimer = null;
      this.showNotice('Simulasi otomatis dihentikan.');
      this.emitSnapshot(true);
    }
  }

  isAutoSimulatorRunning() {
    return this.autoSimTimer !== null;
  }

  async playVoiceSample(voiceId: CharacterVoiceId) {
    this.audio.unlock();
    await this.audio.playVoiceSample(voiceId);
  }

  stopVoiceSample() {
    this.audio.stopVoiceSample();
  }

  async testCharacterVoice(voiceId: CharacterVoiceId) {
    this.audio.unlock();
    const samples: Record<CharacterVoiceId, { text: string; speaker: 'GUARD' | 'NPC'; mood: GuardMood }> = {
      irina: {
        text: 'Permisi Tuan Penjaga! Saya mau masuk buat anter barang ke pasar kota nih!',
        speaker: 'NPC',
        mood: 'friendly',
      },
      putra: {
        text: 'Selamat siang penjaga, izin masuk untuk mengunjungi saudara saya di dalam kota.',
        speaker: 'NPC',
        mood: 'friendly',
      },
      alqis: {
        text: 'Halo Bos! Tamu yang ini alasannya kelihatan masuk akal nih, tinggal Bos bukain gerbangnya!',
        speaker: 'GUARD',
        mood: 'friendly',
      },
      arunachalam: {
        text: 'Kurang ajar bener mulut lu di gerbang! Bos, jangan dikasih ampun, lempar keluar atau masukin sel!',
        speaker: 'GUARD',
        mood: 'furious',
      },
    };
    const item = samples[voiceId];
    await this.audio.speak(item.text, item.speaker, item.mood, 2200, { voiceId });
  }

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.pendingTimers.forEach((id) => window.clearTimeout(id));
    this.pendingTimers.clear();
    this.pendingProfileEnrichments.clear();
    this.stopAutoSimulator();
    this.bridge.dispose();
    this.audio.dispose();
    this.controls.removeEventListener('start', this.onControlsStart);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (this.activeRig) disposeCharacterRig(this.activeRig);
    this.queueRigs.forEach((r) => disposeCharacterRig(r));
    this.queueRigs.clear();
    this.prisonerRigs.forEach((r) => disposeCharacterRig(r));
    this.prisonerRigs.clear();
    this.crowdNpcs.forEach((c) => disposeCharacterRig(c.rig));
    this.crowdNpcs = [];
    this.releaseWalker.forEach((w) => disposeCharacterRig(w.rig));
    this.releaseWalker = [];
    disposeCharacterRig(this.mainGuard);
    disposeCharacterRig(this.escortOfficer);

    this.particles.forEach((p) => {
      p.points.geometry.dispose();
      (p.points.material as THREE.Material).dispose();
    });
    this.particles = [];

    this.scene.environment = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.controls.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}
