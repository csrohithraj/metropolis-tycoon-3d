/**
 * Zero-dependency Web Audio API procedural sound effects & soft ambient city bed.
 * Automatically respects mute state and volume slider, and safely handles locked audio contexts.
 */
class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.5;
  private ambientStarted = false;
  private ambientGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore autoplay rejection until user interacts
      });
    }

    return this.ctx;
  }

  public configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        this.enabled ? this.volume * 0.035 : 0,
        this.ctx.currentTime,
        0.15
      );
    }
    if (enabled) {
      this.startAmbient();
    }
  }

  public startAmbient(): void {
    if (this.ambientStarted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      // Gentle warm filtered pink-ish wind / distant city hum
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 2.2;
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const gain = ctx.createGain();
      gain.gain.value = this.enabled ? this.volume * 0.035 : 0;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.ambientGain = gain;
      this.ambientStarted = true;
    } catch {
      // Silently ignore audio errors on restricted devices
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.16,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    const level = Math.max(0.001, gainPeak * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPlace(isRoad = false): void {
    if (isRoad) {
      this.playTone(170, 120, 0.09, 'triangle', 0.14);
      this.playTone(260, 220, 0.06, 'sine', 0.08, 0.02);
    } else {
      this.playTone(220, 330, 0.1, 'triangle', 0.14);
      this.playTone(440, 520, 0.14, 'sine', 0.11, 0.05);
    }
  }

  public playDemolish(): void {
    this.playTone(180, 68, 0.22, 'sawtooth', 0.08);
    this.playTone(110, 48, 0.18, 'triangle', 0.12, 0.03);
  }

  public playClick(): void {
    this.playTone(540, 620, 0.05, 'sine', 0.07);
  }

  public playError(): void {
    this.playTone(210, 145, 0.14, 'square', 0.06);
  }

  public playMilestone(): void {
    this.playTone(523.25, 523.25, 0.16, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.13, 0.1);
    this.playTone(783.99, 783.99, 0.22, 'triangle', 0.14, 0.2);
    this.playTone(1046.5, 1046.5, 0.36, 'sine', 0.14, 0.32);
  }

  public playSave(): void {
    this.playTone(440, 587, 0.1, 'sine', 0.08, 0);
    this.playTone(587, 740, 0.14, 'sine', 0.08, 0.08);
  }
}

export const gameAudio = new GameAudioEngine();
