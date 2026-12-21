import { WeatherKind } from '../types/game';

/**
 * Rich zero-dependency Web Audio synthesizer for city ambience, rain/storm,
 * construction, demolition, upgrades, transit bells, and celebratory milestones.
 */
class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private masterVolume = 0.5;
  private sfxVolume = 0.7;
  private ambientVolume = 0.4;
  private weather: WeatherKind = 'clear';
  private ambientStarted = false;
  private cityGain: GainNode | null = null;
  private rainGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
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
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public configure(
    enabled: boolean,
    masterVolume: number,
    sfxVolume = 0.7,
    ambientVolume = 0.4,
    weather: WeatherKind = 'clear'
  ): void {
    this.enabled = enabled;
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.ambientVolume = Math.max(0, Math.min(1, ambientVolume));
    this.weather = weather;

    if (this.ctx && this.cityGain && this.rainGain) {
      const baseAmb = this.enabled ? this.masterVolume * this.ambientVolume * 0.065 : 0;
      const rainBoost = this.weather === 'storm' ? 1.85 : this.weather === 'rain' ? 1.25 : 0;
      this.cityGain.gain.setTargetAtTime(baseAmb, this.ctx.currentTime, 0.25);
      this.rainGain.gain.setTargetAtTime(baseAmb * rainBoost, this.ctx.currentTime, 0.35);
    }
    if (enabled) this.startAmbient();
  }

  public startAmbient(): void {
    if (this.ambientStarted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        out[i] = (last + 0.025 * white) / 1.025;
        last = out[i];
        out[i] *= 2.4;
      }

      // Soft warm city / distant traffic drone
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = noiseBuffer;
      citySrc.loop = true;
      const cityFilter = ctx.createBiquadFilter();
      cityFilter.type = 'lowpass';
      cityFilter.frequency.value = 300;
      const cityGain = ctx.createGain();
      cityGain.gain.value = this.enabled ? this.masterVolume * this.ambientVolume * 0.065 : 0;
      citySrc.connect(cityFilter);
      cityFilter.connect(cityGain);
      cityGain.connect(ctx.destination);
      citySrc.start();

      // Filtered rain noise layer
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.45;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(ctx.destination);
      rainSrc.start();

      this.cityGain = cityGain;
      this.rainGain = rainGain;
      this.ambientStarted = true;
    } catch {
      // Ignore locked audio devices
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
    const vol = this.masterVolume * this.sfxVolume;
    if (!ctx || vol <= 0) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    const level = Math.max(0.001, gainPeak * vol);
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
      this.playTone(165, 118, 0.085, 'triangle', 0.14);
      this.playTone(255, 210, 0.055, 'sine', 0.09, 0.02);
    } else {
      this.playTone(220, 340, 0.1, 'triangle', 0.14);
      this.playTone(440, 560, 0.15, 'sine', 0.11, 0.045);
    }
  }

  public playUpgrade(): void {
    this.playTone(392, 523.25, 0.14, 'triangle', 0.12, 0);
    this.playTone(587.33, 783.99, 0.22, 'sine', 0.13, 0.08);
  }

  public playZone(): void {
    this.playTone(330, 415, 0.07, 'sine', 0.08);
  }

  public playDemolish(): void {
    this.playTone(180, 62, 0.22, 'sawtooth', 0.08);
    this.playTone(110, 45, 0.18, 'triangle', 0.12, 0.03);
  }

  public playClick(): void {
    this.playTone(540, 640, 0.045, 'sine', 0.065);
  }

  public playError(): void {
    this.playTone(210, 140, 0.14, 'square', 0.055);
  }

  public playMilestone(): void {
    this.playTone(523.25, 523.25, 0.18, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.18, 'triangle', 0.13, 0.1);
    this.playTone(783.99, 783.99, 0.22, 'triangle', 0.14, 0.2);
    this.playTone(1046.5, 1046.5, 0.42, 'sine', 0.15, 0.32);
  }

  public playSave(): void {
    this.playTone(440, 587, 0.1, 'sine', 0.08, 0);
    this.playTone(587, 740, 0.14, 'sine', 0.08, 0.08);
  }
}

export const gameAudio = new GameAudioEngine();
