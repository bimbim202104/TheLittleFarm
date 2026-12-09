import * as THREE from 'three';
import { EventBus, GameEvents } from '../../core/events';
import { UI_IMAGES } from '../../data/symbolSets';
import { Engine, Vec2 } from '../../render/engine';
import { circle, dispose, picture, setOpacity, text } from '../../render/shapes';
import { Ease } from '../../render/tween';
import { BasketHud, hit, iconButton } from '../../render/ui';
import { Sfx } from '../../systems/sfx';
import { SoundButton } from './SoundButton';

/** Where the shared HUD pieces sit, per orientation. */
export interface HudLayout {
  home: Vec2;
  title: Vec2;
  check: Vec2;
  attempts: Vec2;
  basket: Vec2;
  basketScale: number;
}

const CHECK_R = 66;

/**
 * Everything a mini-game screen has in common: home button, title, basket,
 * Check button, the 3 attempt dots and the celebration effects. Each game
 * only draws its own board and handles its own input.
 */
export class GameHud {
  /** behind the game board */
  readonly root = new THREE.Group();
  /** above the game board (effects, banners) – add it last */
  readonly fx = new THREE.Group();
  readonly basket: BasketHud;
  readonly sound: SoundButton;
  private home: THREE.Group;
  private title: THREE.Mesh;
  private check = new THREE.Group();
  private checkFill: THREE.Mesh;
  private attempts = new THREE.Group();
  private dots: THREE.Mesh[] = [];
  private time = 0;

  constructor(
    private engine: Engine,
    bus: EventBus<GameEvents>,
    basketTotal: number,
    title: string,
    maxAttempts: number,
    private owner: object,
    private sfx: Sfx,
  ) {
    this.sound = new SoundButton(sfx, engine.tweens, owner);
    this.home = iconButton(UI_IMAGES.home, 38);
    this.title = text(title, { size: 36, color: '#3e6b23', stroke: '#ffffff', strokeWidth: 8 });
    this.basket = new BasketHud(engine.tweens, bus, basketTotal, owner);

    const shadow = circle(CHECK_R + 6, 0x000000, 0.15);
    shadow.position.y = -7;
    this.checkFill = circle(CHECK_R, 0xb0bec5);
    const tick = text('✓', { size: 86, color: '#ffffff', weight: 900 });
    tick.position.y = 4;
    this.check.add(shadow, circle(CHECK_R + 6, 0xffffff), this.checkFill, tick);

    for (let i = 0; i < maxAttempts; i++) {
      const x = (i - (maxAttempts - 1) / 2) * 38;
      const ring = circle(17, 0xffffff);
      ring.position.x = x;
      const dot = circle(13, 0x66bb6a);
      dot.position.x = x;
      this.attempts.add(ring, dot);
      this.dots.push(dot);
    }
    this.root.add(this.home, this.sound.root, this.title, this.basket.root, this.check, this.attempts);
  }

  layout(L: HudLayout) {
    this.home.position.set(L.home.x, L.home.y, 0);
    this.sound.root.position.set(L.home.x + 92, L.home.y, 0);
    this.title.position.set(L.title.x, L.title.y, 0);
    this.basket.root.position.set(L.basket.x, L.basket.y, 0);
    this.basket.root.scale.setScalar(L.basketScale);
    this.check.position.set(L.check.x, L.check.y, 0);
    this.attempts.position.set(L.attempts.x, L.attempts.y, 0);
  }

  /** Call every frame; `ready` = the Check button can be pressed (it breathes). */
  update(dt: number, ready: boolean) {
    this.time += dt;
    this.check.scale.setScalar(ready ? 1 + 0.04 * Math.sin(this.time * 4) : 1);
  }

  /** Speaker button: handled entirely here. */
  hitSound(p: Vec2) {
    return this.sound.handle(p);
  }

  hitHome(p: Vec2) {
    return hit(this.home, 90, 90, p, 10);
  }

  hitCheck(p: Vec2) {
    return hit(this.check, CHECK_R * 2, CHECK_R * 2, p, 8);
  }

  setCheckEnabled(on: boolean) {
    (this.checkFill.material as THREE.MeshBasicMaterial).color.set(on ? 0x43a047 : 0xb0bec5);
  }

  setAttemptsLeft(left: number) {
    this.dots.forEach((d, i) => (d.material as THREE.MeshBasicMaterial).color.set(i < left ? 0x66bb6a : 0xcfd8dc));
  }

  destroy() {
    this.basket.destroy();
  }

  /* ---------------- shared effects ---------------- */

  async banner(msg: string, color: string, at: Vec2) {
    const t = text(msg, { size: 64, color: '#ffffff', stroke: color, strokeWidth: 14, maxWidth: this.engine.portrait ? 680 : 820 });
    t.position.set(at.x, at.y, 0);
    this.fx.add(t);
    this.sfx.play('banner');
    const base = t.scale.x;
    const tw = this.engine.tweens;
    await tw.run(0.45, (k) => t.scale.setScalar(base * k), { ease: Ease.outBack, owner: this.owner });
    await tw.wait(0.8);
    await tw.run(0.25, (k) => setOpacity(t, 1 - k), { owner: this.owner });
    this.fx.remove(t);
    dispose(t);
  }

  /** Stars bursting out of `center` (world space). */
  async sparkles(center: THREE.Vector3, radius: number) {
    this.sfx.play('twinkle');
    const jobs: Promise<void>[] = [];
    for (let i = 0; i < 14; i++) {
      const s = picture(i % 2 ? UI_IMAGES.sparkle : UI_IMAGES.star, 34 + (i % 3) * 12);
      const a = (i / 14) * Math.PI * 2;
      s.position.copy(center);
      this.fx.add(s);
      jobs.push(
        this.engine.tweens
          .run(
            0.9,
            (k) => {
              const r = radius * (0.3 + 0.9 * k);
              s.position.set(center.x + Math.cos(a) * r, center.y + Math.sin(a) * r, 0);
              s.rotation.z = k * 3;
              setOpacity(s, k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
            },
            { delay: (i % 4) * 0.05, owner: this.owner },
          )
          .then(() => {
            this.fx.remove(s);
            dispose(s);
          }),
      );
    }
    await Promise.all(jobs);
  }

  /** A picture flies in an arc from `from` (world space) into the basket. */
  async flyToBasket(image: string, from: THREE.Vector3, size: number, delay = 0, onLand?: () => void) {
    const target = this.basket.target;
    const flyer = picture(image, size);
    flyer.position.copy(from);
    this.fx.add(flyer);
    void this.engine.tweens.wait(delay).then(() => this.sfx.play('whoosh'));
    await this.engine.tweens.run(
      0.8,
      (k) => {
        flyer.position.set(from.x + (target.x - from.x) * k, from.y + (target.y - from.y) * k + Math.sin(Math.PI * k) * 160, 0);
        flyer.scale.setScalar(1 - 0.55 * k);
        flyer.rotation.z = k * Math.PI * 2;
      },
      { ease: Ease.inOutQuad, delay, owner: this.owner },
    );
    this.fx.remove(flyer);
    dispose(flyer);
    onLand?.();
  }
}
