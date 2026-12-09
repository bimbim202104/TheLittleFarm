export type Ease = (t: number) => number;

export const Ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inQuad: (t: number) => t * t,
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
  outElastic: (t: number) =>
    t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
};

interface Tween {
  elapsed: number;
  delay: number;
  duration: number;
  ease: Ease;
  update: (k: number, raw: number) => void;
  resolve: () => void;
  owner?: object;
}

/** Minimal frame-driven tween runner (no external deps). */
export class Tweens {
  private list: Tween[] = [];

  run(
    duration: number,
    update: (k: number, raw: number) => void,
    opts: { ease?: Ease; delay?: number; owner?: object } = {},
  ): Promise<void> {
    return new Promise((resolve) => {
      this.list.push({ elapsed: 0, delay: opts.delay ?? 0, duration, ease: opts.ease ?? Ease.outQuad, update, resolve, owner: opts.owner });
    });
  }

  wait(seconds: number): Promise<void> {
    return this.run(seconds, () => {});
  }

  /** Stop every tween registered with this owner (their promises resolve). */
  cancel(owner: object) {
    this.list = this.list.filter((t) => {
      if (t.owner !== owner) return true;
      t.resolve();
      return false;
    });
  }

  tick(dt: number) {
    const done: Tween[] = [];
    for (const t of this.list) {
      if (t.delay > 0) {
        t.delay -= dt;
        if (t.delay > 0) continue;
      }
      t.elapsed += dt;
      const raw = Math.min(1, t.elapsed / t.duration);
      t.update(t.ease(raw), raw);
      if (raw >= 1) done.push(t);
    }
    if (done.length) {
      this.list = this.list.filter((t) => !done.includes(t));
      done.forEach((t) => t.resolve());
    }
  }
}
