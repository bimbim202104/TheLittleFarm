/**
 * Tiny synthesized sound effects (Web Audio) – no audio files needed for the
 * prototype. Replace with real recordings later by changing only this module.
 */
export type SfxName = 'pick' | 'drop' | 'tap' | 'correct' | 'wrong' | 'fail' | 'reward' | 'lose';

export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  /** Call from a user gesture (iOS requirement). */
  unlock() {
    try {
      this.ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  play(name: SfxName) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'pick':
        return this.tone(520, 0.08, t, 'sine', 0.18, 700);
      case 'drop':
        return this.tone(700, 0.1, t, 'sine', 0.22, 420);
      case 'tap':
        return this.tone(880, 0.06, t, 'triangle', 0.12);
      case 'correct':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, t + i * 0.09, 'triangle', 0.22));
        return;
      case 'wrong':
        this.tone(330, 0.14, t, 'sine', 0.2, 260);
        return this.tone(262, 0.18, t + 0.14, 'sine', 0.2, 220);
      case 'fail':
        [392, 330, 262].forEach((f, i) => this.tone(f, 0.2, t + i * 0.15, 'sine', 0.2));
        return;
      case 'reward':
        return this.tone(1175, 0.15, t, 'triangle', 0.18, 1568);
      case 'lose':
        return this.tone(440, 0.25, t, 'sine', 0.15, 200);
    }
  }

  private tone(freq: number, dur: number, at: number, type: OscillatorType, vol: number, slideTo?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }
}
