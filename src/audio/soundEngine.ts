import type { BingoLetter } from '../engine/bingo';

/**
 * Procedural Web Audio synthesizer tuned for warmth and clarity.
 * Uses rich low-to-mid frequencies (240Hz - 1050Hz) so sounds remain pleasant
 * and easier to perceive for adults with age-related hearing difficulties.
 */

const LETTER_ROOT_HZ: Record<BingoLetter, number> = {
  B: 329.63, // E4
  I: 349.23, // F4
  N: 392.0,  // G4
  G: 440.0,  // A4
  O: 493.88, // B4
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore resume errors before user gesture
      });
    }

    return this.ctx;
  }

  /**
   * Warm wooden/marimba-like click simulating balls tumbling in a bingo cage.
   */
  public playTumbleTick(step: number): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Gentle alternating pentatonic wood-block tones
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0];
    const freq = notes[step % notes.length];

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.085);
  }

  /**
   * Fun, cheerful ascending harmonic chime when a bingo ball is revealed.
   */
  public playBallPicked(letter: BingoLetter): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const root = LETTER_ROOT_HZ[letter];
    // Major triad arpeggio + warm octave bell
    const ratios = [1, 1.25, 1.5, 2];
    const offsets = [0, 0.08, 0.16, 0.25];

    ratios.forEach((ratio, idx) => {
      const start = now + offsets[idx];
      const freq = root * ratio;
      const isFinal = idx === ratios.length - 1;
      const duration = isFinal ? 0.65 : 0.32;

      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 1.5, start);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.06, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(isFinal ? 0.22 : 0.17, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + duration + 0.02);
      harmonic.stop(start + duration + 0.02);
    });
  }

  /**
   * Joyful celebratory BINGO! victory fanfare with warm chord bloom.
   */
  public playBingoFanfare(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Celebratory C-major fanfare: C4 - E4 - G4 - C5 - G4 - C5 (hold chord)
    const melody: Array<{ freq: number; time: number; dur: number; vol: number }> = [
      { freq: 261.63, time: 0.0, dur: 0.16, vol: 0.2 },
      { freq: 329.63, time: 0.13, dur: 0.16, vol: 0.21 },
      { freq: 392.0, time: 0.26, dur: 0.16, vol: 0.22 },
      { freq: 523.25, time: 0.4, dur: 0.22, vol: 0.24 },
      { freq: 392.0, time: 0.62, dur: 0.15, vol: 0.2 },
      // Final grand triad chord
      { freq: 261.63, time: 0.78, dur: 1.15, vol: 0.16 },
      { freq: 329.63, time: 0.78, dur: 1.15, vol: 0.16 },
      { freq: 392.0, time: 0.78, dur: 1.15, vol: 0.18 },
      { freq: 523.25, time: 0.78, dur: 1.25, vol: 0.24 },
      { freq: 659.25, time: 0.84, dur: 1.15, vol: 0.14 },
    ];

    melody.forEach((note) => {
      const start = now + note.time;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, start);

      sub.type = 'sine';
      sub.frequency.setValueAtTime(note.freq * 0.5, start);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.35, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(note.vol, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

      osc.connect(gain);
      sub.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      sub.start(start);
      osc.stop(start + note.dur + 0.04);
      sub.stop(start + note.dur + 0.04);
    });
  }
}
