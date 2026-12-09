import * as THREE from 'three';
import { EventBus, GameEvents } from '../core/events';
import { UI_IMAGES, findSymbol } from '../data/symbolSets';
import { Ease, Tweens } from './tween';
import { Vec2 } from './engine';
import { circle, dispose, picture, setOpacity, text } from './shapes';

const tmp = new THREE.Vector3();
const tmpS = new THREE.Vector3();

/** Axis-aligned hit test against an object's world position/scale. `pad` makes small targets finger-friendly. */
export function hit(obj: THREE.Object3D, w: number, h: number, p: Vec2, pad = 0): boolean {
  if (!obj.parent || !obj.visible) return false;
  obj.getWorldPosition(tmp);
  obj.getWorldScale(tmpS);
  return Math.abs(p.x - tmp.x) <= (w * tmpS.x) / 2 + pad && Math.abs(p.y - tmp.y) <= (h * tmpS.y) / 2 + pad;
}

export function worldPos(obj: THREE.Object3D): THREE.Vector3 {
  return obj.getWorldPosition(new THREE.Vector3());
}

/** Round icon button (home, etc). */
export function iconButton(image: string, radius = 40, color = 0xffffff): THREE.Group {
  const g = new THREE.Group();
  const shadow = circle(radius + 4, 0x000000, 0.12);
  shadow.position.y = -5;
  g.add(shadow, circle(radius + 4, 0x7cb342), circle(radius, color));
  const pic = picture(image, radius * 1.15);
  g.add(pic);
  return g;
}

/** Bounce helper used everywhere for "juicy" feedback. */
export function pop(tweens: Tweens, obj: THREE.Object3D, amount = 0.15, duration = 0.35, owner?: object) {
  const base = obj.userData.baseScale ?? (obj.userData.baseScale = obj.scale.x);
  return tweens.run(duration, (_k, t) => obj.scale.setScalar(base * (1 + amount * Math.sin(Math.PI * t))), { ease: Ease.linear, owner });
}

/**
 * The basket shows the player's inventory total. It listens to
 * 'inventory:changed' – it never changes the inventory itself.
 */
export class BasketHud {
  readonly root = new THREE.Group();
  private countLabel: THREE.Mesh | null = null;
  private basketPic: THREE.Mesh;
  private off: () => void;

  constructor(private tweens: Tweens, bus: EventBus<GameEvents>, initialTotal: number, private owner: object) {
    const glow = circle(92, 0xffffff, 0.55);
    this.root.add(glow);
    this.basketPic = picture(UI_IMAGES.basket, 150);
    this.root.add(this.basketPic);
    this.setCount(initialTotal);
    this.off = bus.on('inventory:changed', (e) => {
      this.setCount(e.total);
      if (e.delta > 0) void pop(this.tweens, this.basketPic, 0.18, 0.4, this.owner);
      else if (e.delta < 0 && e.itemId) void this.dropItem(e.itemId);
    });
  }

  /** Where flying rewards should land (world space). */
  get target(): THREE.Vector3 {
    return worldPos(this.basketPic).add(new THREE.Vector3(0, 10, 0));
  }

  private setCount(n: number) {
    if (this.countLabel) {
      this.root.remove(this.countLabel);
      dispose(this.countLabel);
    }
    const badge = new THREE.Group();
    badge.add(circle(30, 0xffffff), circle(26, 0xff8f00));
    const t = text(String(n), { size: 30, color: '#ffffff' });
    badge.add(t);
    badge.position.set(58, -50, 0);
    this.countLabel = badge as unknown as THREE.Mesh;
    this.root.add(badge);
  }

  /** Penalty animation: one item jumps out of the basket and fades. */
  private async dropItem(itemId: string) {
    const sym = findSymbol(itemId);
    if (!sym) return;
    const pic = picture(sym.image, 70);
    pic.position.set(0, 20, 0);
    this.root.add(pic);
    void pop(this.tweens, this.basketPic, -0.1, 0.3, this.owner);
    await this.tweens.run(
      0.9,
      (k) => {
        pic.position.set(-90 * k, 20 + 120 * Math.sin(Math.PI * k) - 160 * k * k, 0);
        pic.rotation.z = k * 2;
        setOpacity(pic, 1 - k * k);
      },
      { ease: Ease.linear, owner: this.owner },
    );
    this.root.remove(pic);
    dispose(pic);
  }

  destroy() {
    this.off();
  }
}
