import * as THREE from 'three';
import { UI_IMAGES } from '../../data/symbolSets';
import { Vec2 } from '../../render/engine';
import { circle, picture } from '../../render/shapes';
import { Tweens } from '../../render/tween';
import { hit, pop } from '../../render/ui';
import { Sfx } from '../../systems/sfx';

/**
 * Speaker button shared by the menu and every mini-game.
 * Tap cycles: music + sounds → sounds only → silent.
 */
export class SoundButton {
  readonly root = new THREE.Group();
  private on: THREE.Mesh;
  private off: THREE.Mesh;
  private note: THREE.Group;

  constructor(private sfx: Sfx, private tweens: Tweens, private owner: object, private radius = 32) {
    const shadow = circle(radius + 4, 0x000000, 0.12);
    shadow.position.y = -5;
    this.root.add(shadow, circle(radius + 4, 0x7cb342), circle(radius, 0xffffff));
    this.on = picture(UI_IMAGES.soundOn, radius * 1.2);
    this.off = picture(UI_IMAGES.soundOff, radius * 1.2);
    this.note = new THREE.Group();
    this.note.add(circle(radius * 0.42, 0xffffff), picture(UI_IMAGES.music, radius * 0.6));
    this.note.position.set(radius * 0.78, radius * 0.72, 0);
    this.root.add(this.on, this.off, this.note);
    this.refresh();
  }

  /** Returns true when the tap was on the button (and handled). */
  handle(p: Vec2): boolean {
    if (!hit(this.root, this.radius * 2 + 16, this.radius * 2 + 16, p, 4)) return false;
    this.sfx.unlock();
    this.sfx.cycleSound();
    this.refresh();
    this.sfx.play('tap');
    void pop(this.tweens, this.root, 0.15, 0.25, this.owner);
    return true;
  }

  private refresh() {
    const mode = this.sfx.mode;
    this.on.visible = mode !== 'off';
    this.off.visible = mode === 'off';
    this.note.visible = mode === 'all';
  }
}
