import { GameSettings, GuardAnimState, GuardMood, KingdomEventId } from './types';
import {
  CharacterVoiceId,
  CharacterVoiceProfile,
  VOICE_PROFILES,
  resolveCharacterVoice,
} from './voiceProfiles';

export interface SpeakOptions {
  username?: string;
  guardAnim?: GuardAnimState;
  flagged?: boolean;
  voiceId?: CharacterVoiceId;
  onPlaybackStart?: () => void;
}

const MAX_CLIENT_TTS_CACHE = 36;

interface DecodedTtsEntry {
  buffer: AudioBuffer;
  onsetSec: number;
}

function findAudioOnsetSeconds(buffer: AudioBuffer): number {
  const sampleRate = buffer.sampleRate || 24000;
  const duration = buffer.duration || 0;
  if (duration <= 0.25) return 0;

  const channels = Math.min(2, buffer.numberOfChannels);
  let firstActiveSample = -1;

  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    const limit = Math.min(
      data.length - 1,
      Math.floor(sampleRate * Math.max(0, duration - 0.15)),
    );
    for (let i = 0; i < limit; i++) {
      if (Math.abs(data[i]) >= 0.016 && Math.abs(data[i + 1]) >= 0.008) {
        if (firstActiveSample === -1 || i < firstActiveSample) {
          firstActiveSample = i;
        }
        break;
      }
    }
  }

  if (firstActiveSample <= 0) return 0;
  // Keep a tiny 12ms pre-roll so initial consonants are never clipped
  const rawSec = firstActiveSample / sampleRate - 0.012;
  return Math.max(0, Math.min(rawSec, Math.max(0, duration - 0.2)));
}

function normalizeSpeechText(text: string): string {
  return text
    .replace(/\*+/g, ' disensor ')
    .replace(/@/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  gender: 'female' | 'male',
): SpeechSynthesisVoice | undefined {
  if (!voices || voices.length === 0) return undefined;

  const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('id'));
  const pool = idVoices.length > 0 ? idVoices : voices;

  const femaleHint =
    /(female|woman|girl|gadis|wanita|perempuan|damayanti|putri|siti|irina|amelia|samantha|victoria|karen|zira|aria|jenny|sara|mei|lina)/i;
  const maleHint =
    /(male|man|pria|ardhi|andika|putra|alqis|arunachalam|david|mark|george|daniel|alex|rudi|budi|ryan|guy)/i;

  const match = pool.find((v) =>
    gender === 'female' ? femaleHint.test(v.name) : maleHint.test(v.name),
  );
  if (match) return match;

  if (idVoices.length >= 2) {
    return gender === 'female' ? idVoices[0] : idVoices[1];
  }
  return idVoices[0] ?? voices[0];
}

export class GatekeeperAudio {
  private ctx: AudioContext | null = null;
  private ambientGain: GainNode | null = null;
  private ambientRunning = false;
  private enabled = true;
  private ttsEnabled = true;
  private voiceTtsProvider: 'gemini' | 'browser' = 'gemini';
  private sfxVolume = 0.72;
  private ambientVolume = 0.25;
  private guardVoiceVolume = 0.85;
  private npcVoiceVolume = 0.75;
  private speechSeq = 0;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeSourceNode: AudioBufferSourceNode | null = null;
  private activeVoiceGain: GainNode | null = null;
  private activeVoiceSpeaker: 'GUARD' | 'NPC' | null = null;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activeHtmlAudioUrl: string | null = null;
  private activeSampleAudio: HTMLAudioElement | null = null;
  private activeResolve: (() => void) | null = null;
  private activeTimer: number | null = null;

  private ttsBufferCache = new Map<string, ArrayBuffer>();
  private decodedAudioCache = new Map<string, DecodedTtsEntry>();
  private ttsInFlight = new Map<string, Promise<ArrayBuffer | null>>();

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore
      }
    }
  }

  updateSettings(settings: GameSettings) {
    this.enabled = settings.audioEnabled;
    this.ttsEnabled = settings.ttsEnabled;
    this.voiceTtsProvider = settings.voiceTtsProvider === 'browser' ? 'browser' : 'gemini';
    this.sfxVolume = settings.sfxVolume;
    this.ambientVolume = settings.ambientVolume;
    this.guardVoiceVolume = settings.guardVoiceVolume;
    this.npcVoiceVolume = settings.npcVoiceVolume;

    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        this.enabled ? this.ambientVolume * 0.12 : 0,
        this.ctx.currentTime,
        0.15,
      );
    }

    if (this.activeVoiceGain && this.ctx && this.activeVoiceSpeaker) {
      const targetVol =
        this.activeVoiceSpeaker === 'GUARD' ? this.guardVoiceVolume : this.npcVoiceVolume;
      this.activeVoiceGain.gain.setTargetAtTime(
        this.enabled ? Math.max(0, Math.min(1, targetVol)) : 0,
        this.ctx.currentTime,
        0.04,
      );
    }

    if (this.activeHtmlAudio && this.activeVoiceSpeaker) {
      const targetVol =
        this.activeVoiceSpeaker === 'GUARD' ? this.guardVoiceVolume : this.npcVoiceVolume;
      this.activeHtmlAudio.volume = this.enabled ? Math.max(0, Math.min(1, targetVol)) : 0;
    }

    if (!this.enabled || !this.ttsEnabled) {
      this.stopSpeech();
    }
    if (!this.enabled) {
      this.stopVoiceSample();
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ambientRunning) {
      this.startAmbient();
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  private startAmbient() {
    if (!this.ctx || this.ambientRunning) return;
    this.ambientRunning = true;
    try {
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.5;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;

      const gain = this.ctx.createGain();
      gain.gain.value = this.enabled ? this.ambientVolume * 0.12 : 0;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start();
      this.ambientGain = gain;
    } catch {
      this.ambientRunning = false;
    }
  }

  playFootstep() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    gain.gain.setValueAtTime(0.08 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Sharp annoyed metallic thud when guard gets mad at toxic comment */
  playAngryThud() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.22);
    gain.gain.setValueAtTime(0.14 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playGateMove() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.linearRampToValueAtTime(44, now + 0.9);
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1 * this.sfxVolume, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  playApproveFanfare() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11 * this.sfxVolume, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  playRejectLaunch() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    gain.gain.setValueAtTime(0.1 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);

    const boing = ctx.createOscillator();
    const bGain = ctx.createGain();
    boing.type = 'sine';
    boing.frequency.setValueAtTime(180, now + 0.14);
    boing.frequency.exponentialRampToValueAtTime(820, now + 0.34);
    boing.frequency.exponentialRampToValueAtTime(260, now + 0.72);
    bGain.gain.setValueAtTime(0.001, now + 0.14);
    bGain.gain.linearRampToValueAtTime(0.13 * this.sfxVolume, now + 0.18);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    boing.connect(bGain);
    bGain.connect(ctx.destination);
    boing.start(now + 0.14);
    boing.stop(now + 0.8);
  }

  playArrestHorn() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const freqs = [130.81, 196.0];
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.94, now + 0.7);
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09 * this.sfxVolume, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.8);
    });
  }

  playCellDoorSlam() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.25);
    gain.gain.setValueAtTime(0.14 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playStampImpact() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    const thud = ctx.createOscillator();
    const gain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.22 * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(gain);
    gain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.17);
  }

  playHandcuffsClick() {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;
    [0, 0.085].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 1480 : 1820, now + offset);
      osc.frequency.exponentialRampToValueAtTime(720, now + offset + 0.055);
      gain.gain.setValueAtTime(0.08 * this.sfxVolume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  playKingdomEventCue(eventId: KingdomEventId) {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType,
      peakGain: number,
      endFreq?: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      const t0 = now + startOffset;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
      }
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(peakGain * this.sfxVolume, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    };

    switch (eventId) {
      case 'inspeksi_raja':
        playTone(293.66, 0, 0.25, 'triangle', 0.1);
        playTone(440.0, 0.12, 0.3, 'triangle', 0.11);
        playTone(587.33, 0.25, 0.48, 'triangle', 0.12);
        break;
      case 'kabut_tebal':
        playTone(138.59, 0, 0.9, 'sine', 0.09, 110.0);
        playTone(207.65, 0.18, 0.75, 'sine', 0.06, 174.61);
        break;
      case 'festival_kerajaan':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          playTone(f, idx * 0.075, 0.34, 'triangle', 0.09);
        });
        break;
      case 'serangan_bandit':
        playTone(196.0, 0, 0.22, 'sawtooth', 0.07, 174.61);
        playTone(196.0, 0.24, 0.36, 'sawtooth', 0.08, 164.81);
        break;
      case 'kunjungan_pedagang_kaya':
        playTone(880.0, 0, 0.24, 'sine', 0.08);
        playTone(1174.66, 0.09, 0.32, 'sine', 0.09);
        playTone(1567.98, 0.18, 0.38, 'triangle', 0.08);
        break;
      case 'malam_tanpa_bulan':
        playTone(220.0, 0, 0.65, 'sine', 0.08);
        playTone(329.63, 0.16, 0.7, 'sine', 0.06);
        break;
    }
  }

  private async fetchTtsAudioBuffer(
    safeText: string,
    voiceId: CharacterVoiceId,
  ): Promise<ArrayBuffer | null> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;

    const cacheKey = `${voiceId}:${safeText}`;
    const cached = this.ttsBufferCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const existing = this.ttsInFlight.get(cacheKey);
    if (existing) {
      return existing;
    }

    const reqPromise = (async (): Promise<ArrayBuffer | null> => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 12500);
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: safeText,
            voiceId,
          }),
        });
        window.clearTimeout(timeoutId);
        if (!resp.ok) return null;
        const buf = await resp.arrayBuffer();
        if (!buf || buf.byteLength < 64) return null;

        if (this.ttsBufferCache.size >= MAX_CLIENT_TTS_CACHE) {
          const oldest = this.ttsBufferCache.keys().next().value;
          if (oldest) this.ttsBufferCache.delete(oldest);
        }
        this.ttsBufferCache.set(cacheKey, buf);
        return buf;
      } catch {
        window.clearTimeout(timeoutId);
        return null;
      } finally {
        this.ttsInFlight.delete(cacheKey);
      }
    })();

    this.ttsInFlight.set(cacheKey, reqPromise);
    return reqPromise;
  }

  private async decodeAndCacheWav(
    cacheKey: string,
    wavBuffer: ArrayBuffer,
  ): Promise<DecodedTtsEntry | null> {
    const cachedDecoded = this.decodedAudioCache.get(cacheKey);
    if (cachedDecoded) return cachedDecoded;

    const ctx = this.ctx;
    if (!ctx) return null;

    try {
      const buffer = await ctx.decodeAudioData(wavBuffer.slice(0));
      const onsetSec = findAudioOnsetSeconds(buffer);
      const entry: DecodedTtsEntry = { buffer, onsetSec };
      if (this.decodedAudioCache.size >= MAX_CLIENT_TTS_CACHE) {
        const oldest = this.decodedAudioCache.keys().next().value;
        if (oldest) this.decodedAudioCache.delete(oldest);
      }
      this.decodedAudioCache.set(cacheKey, entry);
      return entry;
    } catch {
      return null;
    }
  }

  /** Pre-warms & pre-decodes Gemini TTS audio in background (e.g., while NPC walks up to gate) */
  prefetchSpeech(
    text: string,
    speaker: 'GUARD' | 'NPC',
    mood: GuardMood = 'suspicious',
    options?: SpeakOptions,
  ) {
    if (
      !this.enabled ||
      !this.ttsEnabled ||
      this.voiceTtsProvider !== 'gemini'
    ) {
      return;
    }
    const safeText = normalizeSpeechText(text);
    if (!safeText) return;
    const profile = resolveCharacterVoice({
      speaker,
      mood,
      guardAnim: options?.guardAnim,
      flagged: options?.flagged,
      username: options?.username,
      explicitVoiceId: options?.voiceId,
    });
    const cacheKey = `${profile.id}:${safeText}`;
    if (this.decodedAudioCache.has(cacheKey)) return;

    void this.fetchTtsAudioBuffer(safeText, profile.id).then((buf) => {
      if (buf && this.ctx) {
        void this.decodeAndCacheWav(cacheKey, buf);
      }
    });
  }

  /** Plays the attached ElevenLabs MP3 reference sample for a character voice */
  async playVoiceSample(voiceId: CharacterVoiceId): Promise<void> {
    this.stopVoiceSample();
    this.stopSpeech();
    if (!this.enabled || typeof window === 'undefined') return;
    const profile = VOICE_PROFILES[voiceId];
    if (!profile) return;

    const vol =
      voiceId === 'alqis' || voiceId === 'arunachalam'
        ? this.guardVoiceVolume
        : this.npcVoiceVolume;

    return new Promise((resolve) => {
      const audio = new Audio(profile.sampleAudioUrl);
      audio.volume = Math.max(0, Math.min(1, vol));
      this.activeSampleAudio = audio;

      const done = () => {
        if (this.activeSampleAudio === audio) {
          this.activeSampleAudio = null;
        }
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });
  }

  stopVoiceSample() {
    if (this.activeSampleAudio) {
      try {
        this.activeSampleAudio.onended = null;
        this.activeSampleAudio.onerror = null;
        this.activeSampleAudio.pause();
        this.activeSampleAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeSampleAudio = null;
    }
  }

  /**
   * Speaks a dialogue line in exact synchronization with the UI subtitle.
   * Uses Gemini TTS Voice Design mapped to Irina/Putra/Alqis/Arunachalam,
   * with automatic seamless fallback to browser SpeechSynthesis.
   */
  async speak(
    text: string,
    speaker: 'GUARD' | 'NPC',
    mood: GuardMood = 'suspicious',
    paceFallbackMs = 2200,
    options?: SpeakOptions,
  ): Promise<void> {
    this.stopSpeech();
    this.stopVoiceSample();
    const seq = ++this.speechSeq;

    let started = false;
    const notifyStart = () => {
      if (started || this.speechSeq !== seq) return;
      started = true;
      options?.onPlaybackStart?.();
    };

    const safeText = normalizeSpeechText(text);
    const wordCount = Math.max(1, safeText.split(/\s+/).length);
    const estimatedMs = Math.max(1500, Math.min(9500, wordCount * 410 + 700));

    if (!this.enabled || !this.ttsEnabled || typeof window === 'undefined' || !safeText) {
      notifyStart();
      const waitMs = Math.max(1200, Math.min(paceFallbackMs + 800, wordCount * 240 + 600));
      return this.waitReadingDelay(seq, waitMs);
    }

    const profile = resolveCharacterVoice({
      speaker,
      mood,
      guardAnim: options?.guardAnim,
      flagged: options?.flagged,
      username: options?.username,
      explicitVoiceId: options?.voiceId,
    });

    const volume = Math.max(
      0,
      Math.min(1, speaker === 'GUARD' ? this.guardVoiceVolume : this.npcVoiceVolume),
    );

    if (volume <= 0.01) {
      notifyStart();
      const waitMs = Math.max(1200, Math.min(paceFallbackMs + 800, wordCount * 240 + 600));
      return this.waitReadingDelay(seq, waitMs);
    }

    if (this.voiceTtsProvider === 'gemini') {
      const cacheKey = `${profile.id}:${safeText}`;
      const wavBuffer = await this.fetchTtsAudioBuffer(safeText, profile.id);
      if (this.speechSeq !== seq) return;

      if (wavBuffer) {
        const played = await this.playWavBuffer(
          wavBuffer,
          cacheKey,
          speaker,
          volume,
          seq,
          notifyStart,
        );
        if (played || this.speechSeq !== seq) return;
      }
    }

    if (this.speechSeq !== seq) return;
    return this.speakWithBrowserSynthesis(
      safeText,
      speaker,
      profile,
      volume,
      seq,
      estimatedMs,
      notifyStart,
    );
  }

  private waitReadingDelay(seq: number, waitMs: number): Promise<void> {
    return new Promise((resolve) => {
      this.activeResolve = resolve;
      this.activeTimer = window.setTimeout(() => {
        if (this.speechSeq === seq) {
          this.activeResolve = null;
          this.activeTimer = null;
          resolve();
        }
      }, waitMs);
    });
  }

  private async playWavBuffer(
    wavBuffer: ArrayBuffer,
    cacheKey: string,
    speaker: 'GUARD' | 'NPC',
    volume: number,
    seq: number,
    onStart?: () => void,
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await Promise.race([
            ctx.resume().catch(() => {}),
            new Promise<void>((r) => window.setTimeout(r, 300)),
          ]);
          if (this.speechSeq !== seq) return true;
        }

        const entry = await this.decodeAndCacheWav(cacheKey, wavBuffer);
        if (!entry) throw new Error('Audio decode failed');
        if (this.speechSeq !== seq) return true;

        const { buffer: decoded, onsetSec } = entry;
        const safeOnset = Math.max(0, Math.min(onsetSec, Math.max(0, decoded.duration - 0.08)));

        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            if (this.activeTimer !== null) {
              window.clearTimeout(this.activeTimer);
              this.activeTimer = null;
            }
            if (this.speechSeq === seq) {
              this.activeSourceNode = null;
              this.activeVoiceGain = null;
              this.activeVoiceSpeaker = null;
              this.activeResolve = null;
            }
            resolve(ok);
          };

          this.activeResolve = () => finish(true);

          const source = ctx.createBufferSource();
          source.buffer = decoded;
          const gain = ctx.createGain();
          gain.gain.value = volume;

          source.connect(gain);
          gain.connect(ctx.destination);

          this.activeSourceNode = source;
          this.activeVoiceGain = gain;
          this.activeVoiceSpeaker = speaker;

          source.onended = () => {
            if (this.speechSeq === seq) {
              window.setTimeout(() => finish(true), 45);
            } else {
              finish(true);
            }
          };

          const remainingSec = Math.max(0.2, decoded.duration - safeOnset);
          const maxDurationMs = Math.max(1800, Math.round(remainingSec * 1000) + 1500);
          this.activeTimer = window.setTimeout(() => finish(true), maxDurationMs);

          source.start(0, safeOnset);
          onStart?.();
        });
      } catch {
        // Fall through to HTMLAudioElement or SpeechSynthesis
      }
    }

    // HTMLAudioElement fallback if WebAudio decoding failed or context unavailable
    try {
      const blob = new Blob([wavBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      return await new Promise<boolean>((resolve) => {
        let settled = false;
        const cleanupUrl = () => {
          if (this.activeHtmlAudioUrl === url) {
            URL.revokeObjectURL(url);
            this.activeHtmlAudioUrl = null;
          } else {
            URL.revokeObjectURL(url);
          }
        };
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (this.activeTimer !== null) {
            window.clearTimeout(this.activeTimer);
            this.activeTimer = null;
          }
          cleanupUrl();
          if (this.speechSeq === seq) {
            this.activeHtmlAudio = null;
            this.activeVoiceSpeaker = null;
            this.activeResolve = null;
          }
          resolve(ok);
        };

        const el = new Audio(url);
        el.volume = volume;
        this.activeHtmlAudio = el;
        this.activeHtmlAudioUrl = url;
        this.activeVoiceSpeaker = speaker;
        this.activeResolve = () => finish(true);

        el.onplaying = () => {
          if (this.speechSeq === seq) {
            onStart?.();
          }
        };
        el.onended = () => {
          window.setTimeout(() => finish(true), 60);
        };
        el.onerror = () => finish(false);

        this.activeTimer = window.setTimeout(() => finish(true), 12000);
        el.play().catch(() => finish(false));
      });
    } catch {
      return false;
    }
  }

  private speakWithBrowserSynthesis(
    safeText: string,
    speaker: 'GUARD' | 'NPC',
    profile: CharacterVoiceProfile,
    volume: number,
    seq: number,
    estimatedMs: number,
    onStart?: () => void,
  ): Promise<void> {
    if (!('speechSynthesis' in window)) {
      onStart?.();
      return this.waitReadingDelay(seq, Math.min(3400, estimatedMs));
    }

    return new Promise((resolve) => {
      let settled = false;
      let startTimer: number | null = null;
      const fireStart = () => {
        if (startTimer !== null) {
          window.clearTimeout(startTimer);
          startTimer = null;
        }
        if (this.speechSeq === seq) {
          onStart?.();
        }
      };
      const finish = () => {
        if (settled) return;
        settled = true;
        fireStart();
        if (this.activeTimer !== null) {
          window.clearTimeout(this.activeTimer);
          this.activeTimer = null;
        }
        if (this.speechSeq === seq) {
          this.activeUtterance = null;
          this.activeResolve = null;
        }
        resolve();
      };

      this.activeResolve = finish;

      try {
        const utter = new SpeechSynthesisUtterance(safeText);
        // Keep a strong reference so Chrome garbage collection never kills onend
        this.activeUtterance = utter;

        const voices = window.speechSynthesis.getVoices();
        const chosen = pickBrowserVoice(voices, profile.browserGender);
        if (chosen) utter.voice = chosen;
        utter.lang = 'id-ID';
        utter.pitch = profile.browserPitch;
        utter.rate = profile.browserRate;
        utter.volume = speaker === 'GUARD' ? volume : volume;

        utter.onstart = () => {
          fireStart();
        };
        utter.onboundary = () => {
          fireStart();
        };
        utter.onend = () => {
          window.setTimeout(finish, 60);
        };
        utter.onerror = () => {
          finish();
        };

        // If browser TTS stalls before speaking, cancel the stalled utterance so audio never plays late after text appears
        startTimer = window.setTimeout(() => {
          if (this.speechSeq !== seq || settled) return;
          if (!window.speechSynthesis.speaking) {
            try {
              window.speechSynthesis.cancel();
            } catch {
              // Ignore
            }
            fireStart();
            if (this.activeTimer !== null) {
              window.clearTimeout(this.activeTimer);
            }
            this.activeTimer = window.setTimeout(finish, Math.min(3400, estimatedMs));
          } else {
            fireStart();
          }
        }, 1400);

        this.activeTimer = window.setTimeout(() => {
          finish();
        }, estimatedMs + 1800);

        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.speak(utter);
      } catch {
        fireStart();
        this.activeTimer = window.setTimeout(finish, estimatedMs);
      }
    });
  }

  stopSpeech() {
    this.speechSeq += 1;
    if (this.activeTimer !== null) {
      window.clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.activeSourceNode) {
      try {
        this.activeSourceNode.onended = null;
        this.activeSourceNode.stop();
        this.activeSourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.activeSourceNode = null;
    }
    if (this.activeVoiceGain) {
      try {
        this.activeVoiceGain.disconnect();
      } catch {
        // Ignore
      }
      this.activeVoiceGain = null;
    }
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.onended = null;
        this.activeHtmlAudio.onerror = null;
        this.activeHtmlAudio.pause();
      } catch {
        // Ignore
      }
      this.activeHtmlAudio = null;
    }
    if (this.activeHtmlAudioUrl) {
      try {
        URL.revokeObjectURL(this.activeHtmlAudioUrl);
      } catch {
        // Ignore
      }
      this.activeHtmlAudioUrl = null;
    }
    this.activeVoiceSpeaker = null;
    this.activeUtterance = null;
    if (this.activeResolve) {
      const res = this.activeResolve;
      this.activeResolve = null;
      res();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  dispose() {
    this.stopSpeech();
    this.stopVoiceSample();
    this.ttsBufferCache.clear();
    this.decodedAudioCache.clear();
    this.ttsInFlight.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.ambientRunning = false;
  }
}
