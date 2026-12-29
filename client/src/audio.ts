// client/src/audio.ts
//
// Procedural Web Audio API system for The Glass In Between.
// Every sound is synthesised with oscillators / noise buffers — no external
// audio files are required.
//
// Exports:
//   class AudioSystem  — full audio system (method list below)
//   audioSystem        — default shared instance
//   ensureAudio, playVoiceTone, playGlassCrack, playButtonClick
//     — standalone wrappers with the same names main.ts already calls, so
//     main.ts can import from this module instead of keeping local copies.
//   playLullaby, stopLullaby, playAmbience, stopAmbience, playSFX,
//   setVolume, setMuted, getVolume, isMuted, applyVoiceFilter
//
// Integration notes for main.ts:
//   - Import { ensureAudio, playVoiceTone, playGlassCrack, playButtonClick }
//     from './audio' and remove the local "Audio & Atmosphere" block
//     (module-level audio state + function definitions) from main.ts.
//   - main.ts calls setMuted(!muted) from its chat mute button and
//     playButtonClick() on UI clicks; the standalone wrappers delegate to the
//     shared AudioSystem instance, so behaviour is unchanged.
//   - All sounds route through a master gain, so setVolume()/setMuted()
//     apply globally. Volume and mute are persisted to localStorage and
//     restored on construction, so a persistence layer can read them via
//     getVolume()/isMuted() and write them via setVolume()/setMuted().
//   - AudioContext is only created on first use (ensureAudio), respecting
//     browser autoplay policy — call it in response to a user gesture.

export type SfxName =
  | 'paperShuffle'
  | 'doorCreak'
  | 'toneLow'
  | 'toneHigh'
  | 'glassCrack'
  | 'buttonClick'
  | 'notification';

const STORAGE_VOLUME_KEY = 'glass-between:volume';
const STORAGE_MUTED_KEY = 'glass-between:muted';

const DEFAULT_VOLUME = 0.5;
const DRONE_BASE_GAIN = 0.03;

// ---------------------------------------------------------------------------
// Lullaby melody — simple, slightly unsettling. Two voices per note are
// detuned a few cents against each other so it sounds like a worn music box.
// ---------------------------------------------------------------------------

interface LullabyNote {
  freq: number;
  dur: number;
}

const LULLABY_NOTES: LullabyNote[] = [
  { freq: 659.25, dur: 0.5 }, // E5
  { freq: 587.33, dur: 0.5 }, // D5
  { freq: 523.25, dur: 0.5 }, // C5
  { freq: 587.33, dur: 0.3 }, // D5
  { freq: 523.25, dur: 0.2 }, // C5
  { freq: 466.16, dur: 0.5 }, // A#4 — chromatic step, slightly unsettled
  { freq: 523.25, dur: 0.5 }, // C5
  { freq: 392.00, dur: 1.0 }, // G4 — low, unresolved
];

const LULLABY_DETUNE = 8; // cents between the two voices of a note
const LULLABY_NOTE_GAIN = 0.04;

function lullabyPhraseLength(): number {
  return LULLABY_NOTES.reduce((acc, note) => acc + note.dur, 0);
}

// ---------------------------------------------------------------------------
// AudioSystem
// ---------------------------------------------------------------------------

interface AmbienceLayer {
  osc: OscillatorNode;
  gain: GainNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  baseGain: number;
}

interface LullabyNode {
  osc: OscillatorNode;
  stopAt: number;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private started = false;

  private volume = DEFAULT_VOLUME;
  private muted = false;

  // Base drone (started by ensureAudio)
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private droneLfo: OscillatorNode | null = null;
  private droneLfoGain: GainNode | null = null;

  // Ambience layers (playAmbience / stopAmbience)
  private ambienceLayers: AmbienceLayer[] = [];
  private ambienceRunning = false;

  // Lullaby state
  private lullabyRunning = false;
  private lullabyTimer: number | null = null;
  private lullabyNodes: LullabyNode[] = [];

  constructor() {
    this.loadSettings();
  }

  // ------------------------------------------------------------------
  // Settings — persisted to localStorage so a persistence layer can
  // read via getVolume()/isMuted() and write via setVolume()/setMuted().
  // ------------------------------------------------------------------

  private loadSettings(): void {
    try {
      const raw = localStorage.getItem(STORAGE_VOLUME_KEY);
      if (raw !== null) {
        const parsed = parseFloat(raw);
        if (!isNaN(parsed)) {
          this.volume = Math.max(0, Math.min(1, parsed));
        }
      }
      const rawMuted = localStorage.getItem(STORAGE_MUTED_KEY);
      if (rawMuted !== null) {
        this.muted = rawMuted === 'true';
      }
    } catch {
      // localStorage unavailable (e.g. blocked); fall back to defaults.
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(this.volume));
      localStorage.setItem(STORAGE_MUTED_KEY, String(this.muted));
    } catch {
      // localStorage unavailable.
    }
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(
      this.muted ? 0 : this.volume,
      this.ctx.currentTime,
      0.1,
    );
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.persist();
    this.applyMasterGain();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.persist();
    this.applyMasterGain();
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (this.droneGain) {
      this.droneGain.gain.setTargetAtTime(m ? 0 : DRONE_BASE_GAIN, now, 0.2);
    }
    for (const layer of this.ambienceLayers) {
      layer.gain.gain.setTargetAtTime(m ? 0 : layer.baseGain, now, 0.2);
    }
  }

  getVolume(): number {
    return this.volume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  // ------------------------------------------------------------------
  // Initialisation
  // ------------------------------------------------------------------

  ensureAudio(): void {
    if (this.started && this.ctx) return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    if (this.ctx.state === 'suspended') {
      // Autoplay policy: resume on next user gesture. Fire-and-forget.
      void this.ctx.resume();
    }
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(
      this.muted ? 0 : this.volume,
      this.ctx.currentTime,
    );
    this.masterGain.connect(this.ctx.destination);

    this.startDrone();
    this.started = true;
  }

  private startDrone(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sine';
    this.droneOsc.frequency.setValueAtTime(110, now); // A2, low and unsettled

    this.droneLfo = this.ctx.createOscillator();
    this.droneLfo.frequency.setValueAtTime(0.06, now); // slow drift
    this.droneLfoGain = this.ctx.createGain();
    this.droneLfoGain.gain.setValueAtTime(8, now); // +/- 8 Hz detune
    this.droneLfo.connect(this.droneLfoGain);
    this.droneLfoGain.connect(this.droneOsc.frequency);

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(
      this.muted ? 0 : DRONE_BASE_GAIN,
      now,
    );
    this.droneOsc.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOsc.start(now);
    this.droneLfo.start(now);
  }

  // ------------------------------------------------------------------
  // Voice processing — bandpass filter + slight detune ("through glass")
  // ------------------------------------------------------------------

  applyVoiceFilter(oscillator: OscillatorNode): BiquadFilterNode {
    if (!this.ctx) throw new Error('AudioSystem: call ensureAudio() first');
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, this.ctx.currentTime); // voice band
    filter.Q.setValueAtTime(2, this.ctx.currentTime);
    // Slight detune makes the voice sound unnatural, like speech through glass.
    oscillator.detune.setValueAtTime(15, this.ctx.currentTime);
    oscillator.connect(filter);
    return filter;
  }

  // ------------------------------------------------------------------
  // One-shot voices / effects (backward-compatible names)
  // ------------------------------------------------------------------

  playVoiceTone(): void {
    if (!this.ctx || this.muted) return;
    this.ensureAudio();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(330, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.15);

    const filter = this.applyVoiceFilter(osc);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    filter.connect(gain);
    gain.connect(this.masterGain!);

    osc.start(now);
    osc.stop(now + 0.4);
  }

  playGlassCrack(): void {
    if (!this.ctx || this.muted) return;
    this.ensureAudio();
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-(i / bufferSize) * 6);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(gain);
    gain.connect(this.masterGain!);
    noise.start(now);
    noise.stop(now + 0.3);
  }

  playButtonClick(): void {
    if (!this.ctx || this.muted) return;
    this.ensureAudio();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(600, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  // ------------------------------------------------------------------
  // Ambience layers — extra low-frequency layers that swell and recede
  // ------------------------------------------------------------------

  playAmbience(): void {
    if (this.ambienceRunning) return;
    this.ensureAudio();
    const mutedScale = this.muted ? 0 : 1;

    this.ambienceLayers = [
      this.addAmbienceLayer(55, 0.015 * mutedScale, 0.05), // A1 sub
      this.addAmbienceLayer(110.01, 0.01 * mutedScale, 0.07), // near-unison drone
      this.addAmbienceLayer(82.41, 0.008 * mutedScale, 0.04), // E2
    ];
    this.ambienceRunning = true;
  }

  stopAmbience(): void {
    if (!this.ambienceRunning) return;
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (const layer of this.ambienceLayers) {
      try {
        layer.lfoGain.gain.cancelScheduledValues(now);
        layer.lfo.stop(now);
        layer.osc.stop(now);
      } catch {
        // Node may already be stopped.
      }
    }
    this.ambienceLayers = [];
    this.ambienceRunning = false;
  }

  private addAmbienceLayer(
    freq: number,
    baseGain: number,
    rate: number,
  ): AmbienceLayer {
    if (!this.ctx || !this.masterGain) {
      throw new Error('AudioSystem: call ensureAudio() first');
    }
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(baseGain, now);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);

    // Slow LFO on the gain parameter makes the layer swell and recede.
    const lfo = this.ctx.createOscillator();
    lfo.frequency.setValueAtTime(rate, now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(baseGain * 0.5, now);
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start(now);

    return { osc, gain, lfo, lfoGain, baseGain };
  }

  // ------------------------------------------------------------------
  // Lullaby — looping melody with gain envelopes
  // ------------------------------------------------------------------

  playLullaby(): void {
    if (this.lullabyRunning || !this.ctx) return;
    this.ensureAudio();
    this.lullabyRunning = true;

    const phraseLength = lullabyPhraseLength();
    const start = this.ctx.currentTime;

    const schedulePhrase = (phraseStart: number): void => {
      if (!this.lullabyRunning) return;
      let t = phraseStart;
      for (const note of LULLABY_NOTES) {
        this.playLullabyNote(t, note.freq, note.dur);
        t += note.dur;
      }
      const next = phraseStart + phraseLength;
      this.pruneLullabyNodes(next);
      this.lullabyTimer = window.setTimeout(
        () => schedulePhrase(next),
        (next - this.ctx!.currentTime) * 1000,
      );
    };

    schedulePhrase(start);
  }

  stopLullaby(): void {
    this.lullabyRunning = false;
    if (this.lullabyTimer !== null) {
      clearTimeout(this.lullabyTimer);
      this.lullabyTimer = null;
    }
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (const node of this.lullabyNodes) {
      try {
        if (node.stopAt > now) node.osc.stop(now);
      } catch {
        // Already stopped.
      }
    }
    this.lullabyNodes = [];
  }

  private playLullabyNote(when: number, freq: number, dur: number): void {
    if (!this.ctx || !this.masterGain) return;
    const release = 0.05;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq, when);
    osc1.detune.setValueAtTime(-LULLABY_DETUNE, when);
    osc2.detune.setValueAtTime(LULLABY_DETUNE, when);

    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(LULLABY_NOTE_GAIN, when + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    const stop = when + dur + release;
    osc1.start(when);
    osc2.start(when);
    osc1.stop(stop);
    osc2.stop(stop);

    this.lullabyNodes.push({ osc: osc1, stopAt: stop }, { osc: osc2, stopAt: stop });
  }

  private pruneLullabyNodes(beforeTime: number): void {
    this.lullabyNodes = this.lullabyNodes.filter(
      (node) => node.stopAt > beforeTime,
    );
  }

  // ------------------------------------------------------------------
  // SFX library — all procedural
  // ------------------------------------------------------------------

  playSFX(name: SfxName): void {
    if (!this.ctx || this.muted) return;
    this.ensureAudio();

    switch (name) {
      case 'buttonClick':
        this.playButtonClick();
        return;
      case 'glassCrack':
        this.playGlassCrack();
        return;
      case 'toneLow':
        this.playTone(150, 0.25, 0.05);
        return;
      case 'toneHigh':
        this.playTone(900, 0.2, 0.05);
        return;
      case 'notification':
        this.playTone(880, 0.12, 0.06);
        window.setTimeout(() => this.playTone(1320, 0.3, 0.05), 150);
        return;
      case 'doorCreak':
        this.playDoorCreak();
        return;
      case 'paperShuffle':
        this.playPaperShuffle();
        return;
      default:
        return;
    }
  }

  private playTone(freq: number, dur: number, gainValue: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur);
  }

  private playDoorCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Low groaning pitch bend.
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.7);
    osc.detune.setValueAtTime(25, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);

    // Bandpassed noise texture.
    const noise = this.createNoiseBuffer(0.8);
    const source = this.ctx.createBufferSource();
    source.buffer = noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(350, now);
    filter.Q.setValueAtTime(1.5, now);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.015, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    source.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    source.start(now);
    source.stop(now + 0.8);
  }

  private playPaperShuffle(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const grainCount = 6;

    for (let i = 0; i < grainCount; i++) {
      const grainStart = now + i * 0.05;
      const grainDur = 0.1 + Math.random() * 0.15;
      const buffer = this.createNoiseBuffer(grainDur);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(800 + Math.random() * 1600, grainStart);

      const gain = this.ctx.createGain();
      const grainGain = 0.018 * (0.5 + Math.random());
      gain.gain.setValueAtTime(0, grainStart);
      gain.gain.linearRampToValueAtTime(grainGain, grainStart + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, grainStart + grainDur);

      source.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      source.start(grainStart);
      source.stop(grainStart + grainDur);
    }
  }

  private createNoiseBuffer(duration: number): AudioBuffer {
    if (!this.ctx) throw new Error('AudioSystem: call ensureAudio() first');
    const size = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}

// ---------------------------------------------------------------------------
// Shared instance and standalone wrappers (backward-compatible names so
// main.ts can import from this module instead of defining its own copies).
// ---------------------------------------------------------------------------

export const audioSystem = new AudioSystem();

export function ensureAudio(): void {
  audioSystem.ensureAudio();
}

export function playVoiceTone(): void {
  audioSystem.playVoiceTone();
}

export function playGlassCrack(): void {
  audioSystem.playGlassCrack();
}

export function playButtonClick(): void {
  audioSystem.playButtonClick();
}

export function playLullaby(): void {
  audioSystem.playLullaby();
}

export function stopLullaby(): void {
  audioSystem.stopLullaby();
}

export function playAmbience(): void {
  audioSystem.playAmbience();
}

export function stopAmbience(): void {
  audioSystem.stopAmbience();
}

export function playSFX(name: SfxName): void {
  audioSystem.playSFX(name);
}

export function setVolume(v: number): void {
  audioSystem.setVolume(v);
}

export function setMuted(m: boolean): void {
  audioSystem.setMuted(m);
}

export function getVolume(): number {
  return audioSystem.getVolume();
}

export function isMuted(): boolean {
  return audioSystem.isMuted();
}

export function applyVoiceFilter(oscillator: OscillatorNode): BiquadFilterNode {
  return audioSystem.applyVoiceFilter(oscillator);
}
