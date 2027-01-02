/**
 * Web Audio Chime for Nepali Tales Admin
 * Synthesizes a high-definition restaurant kitchen order chime.
 * Self-contained, works offline, zero network requests, zero external assets required.
 */

export interface AudioSettings {
  enabled: boolean;
  volume: number; // 0.0 to 1.0
  repeat: 1 | 2; // chime once or twice
}

const STORAGE_KEY = "nepali_tales_admin_audio_settings";

const DEFAULT_SETTINGS: AudioSettings = {
  enabled: true,
  volume: 0.85,
  repeat: 2,
};

class OrderSoundManager {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = DEFAULT_SETTINGS;
  private autoUnlockBound = false;
  private listeners: Array<(settings: AudioSettings) => void> = [];

  constructor() {
    if (typeof window !== "undefined") {
      this.loadSettings();
      this.setupAutoUnlock();
    }
  }

  private loadSettings() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.settings = { ...DEFAULT_SETTINGS, ...parsed, repeat: 2 };
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  public saveSettings(newSettings: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...newSettings, repeat: 2 };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // localStorage may fail in restricted/private modes
    }
    this.notifyListeners();
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public subscribe(callback: (settings: AudioSettings) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  private notifyListeners() {
    const current = this.getSettings();
    this.listeners.forEach((l) => {
      try {
        l(current);
      } catch {
        // ignore subscriber errors
      }
    });
  }

  /**
   * Lazily obtain or create an AudioContext.
   */
  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    return this.ctx;
  }

  /**
   * Automatically unlocks the AudioContext on first user interaction anywhere in the window.
   */
  private setupAutoUnlock() {
    if (typeof window === "undefined" || this.autoUnlockBound) return;
    this.autoUnlockBound = true;

    const unlockHandler = () => {
      this.unlock();
      window.removeEventListener("pointerdown", unlockHandler);
      window.removeEventListener("keydown", unlockHandler);
      window.removeEventListener("touchstart", unlockHandler);
    };

    window.addEventListener("pointerdown", unlockHandler, { once: true, passive: true });
    window.addEventListener("keydown", unlockHandler, { once: true, passive: true });
    window.addEventListener("touchstart", unlockHandler, { once: true, passive: true });
  }

  /**
   * Resume/unlock the AudioContext. Returns true if context is active.
   */
  public async unlock(): Promise<boolean> {
    const ctx = this.getContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === "running";
  }

  /**
   * Whether the AudioContext is ready to play sound.
   */
  public isUnlocked(): boolean {
    return this.ctx !== null && this.ctx.state === "running";
  }

  /**
   * Synthesize a single resonant bell strike with fundamental and harmonic overtone.
   */
  private playBellNote(
    ctx: AudioContext,
    destination: AudioNode,
    freq: number,
    startTime: number,
    duration = 0.55,
    relativeVolume = 1.0,
  ) {
    const now = startTime;

    // 1. Primary Fundamental Oscillator (pure, clean bell core)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);

    // Subtle natural acoustic bell pitch drift
    osc1.frequency.exponentialRampToValueAtTime(freq * 0.998, now + duration);

    // Exponential strike decay envelope
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.6 * relativeVolume, now + 0.004);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain1);
    gain1.connect(destination);

    // 2. Bell Harmonic Overtone (octave partial) gives brightness
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.linearRampToValueAtTime(0.22 * relativeVolume, now + 0.003);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.45);

    osc2.connect(gain2);
    gain2.connect(destination);

    // Trigger oscillator
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration);
    osc2.stop(now + duration);
  }

  private playSequence(
    notes: Array<{ freq: number; duration?: number; vol?: number; type?: OscillatorType }>,
    noteSpacing: number,
    repeatOffset: number,
    overrideSettings?: Partial<AudioSettings>,
  ): boolean {
    const current = { ...this.settings, ...overrideSettings };
    if (!current.enabled) return false;

    const ctx = this.getContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const masterGain = ctx.createGain();
    const vol = Math.max(0.05, Math.min(1.0, current.volume));
    masterGain.gain.setValueAtTime(vol, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const now = ctx.currentTime + 0.02;
    const repeats = 2; // Always play 2 chimes

    for (let r = 0; r < repeats; r++) {
      const offset = r * repeatOffset;
      notes.forEach((n, idx) => {
        const noteTime = now + offset + idx * noteSpacing;
        if (n.type && n.type !== "sine") {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const dur = n.duration ?? 0.35;
          osc.type = n.type;
          osc.frequency.setValueAtTime(n.freq, noteTime);
          gain.gain.setValueAtTime(0.0001, noteTime);
          gain.gain.linearRampToValueAtTime(0.45 * (n.vol ?? 0.9), noteTime + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(noteTime);
          osc.stop(noteTime + dur);
        } else {
          this.playBellNote(
            ctx,
            masterGain,
            n.freq,
            noteTime,
            n.duration ?? 0.45,
            n.vol ?? 0.85,
          );
        }
      });
    }

    return true;
  }

  /**
   * Bright ascending 3-tone chime (F5 -> A5 -> C6) for new incoming orders.
   */
  public async playOrderChime(overrideSettings?: Partial<AudioSettings>): Promise<boolean> {
    return this.playSequence(
      [
        { freq: 698.46, duration: 0.45, vol: 0.8 },
        { freq: 880.0, duration: 0.45, vol: 0.8 },
        { freq: 1046.5, duration: 0.75, vol: 1.0 },
      ],
      0.12,
      0.68,
      overrideSettings,
    );
  }

  /**
   * Soft 3-tone descending bell chime (G5 -> E5 -> C5) when an order is cancelled by a customer.
   */
  public async playCustomerCancelChime(overrideSettings?: Partial<AudioSettings>): Promise<boolean> {
    return this.playSequence(
      [
        { freq: 783.99, duration: 0.32, vol: 0.7 },
        { freq: 659.25, duration: 0.32, vol: 0.75 },
        { freq: 523.25, duration: 0.6, vol: 0.85 },
      ],
      0.13,
      0.72,
      overrideSettings,
    );
  }

  /**
   * Crisp double-tap bell chime (E5 -> E5) when an order is cancelled by kitchen/admin.
   */
  public async playAdminCancelChime(overrideSettings?: Partial<AudioSettings>): Promise<boolean> {
    return this.playSequence(
      [
        { freq: 659.25, duration: 0.22, vol: 0.75 },
        { freq: 659.25, duration: 0.48, vol: 0.9 },
      ],
      0.15,
      0.62,
      overrideSettings,
    );
  }

  /**
   * Preview chime when enabling sound.
   */
  public async testChime(): Promise<boolean> {
    await this.unlock();
    return this.playOrderChime();
  }
}

export const soundManager = new OrderSoundManager();
