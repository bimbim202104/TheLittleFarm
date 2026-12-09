import * as THREE from 'three';
import { circle, dispose, picture, roundedRect, text } from '../../../render/shapes';

export type Side = 'left' | 'right';

export interface ScaleOptions {
  /** half the beam length */
  arm?: number;
  /** width of each pan */
  panW?: number;
  /** picture size of items on the pans */
  itemSize?: number;
  /** items per row on a pan (default: as many as fit) */
  perRow?: number;
}

/** Compact scale for clue cards and menu previews: narrow pans, big pictures, 2 per row. */
export const COMPACT_SCALE: ScaleOptions = { arm: 92, panW: 112, itemSize: 60, perRow: 2 };

const COLORS = { stand: 0x37474f, beam: 0x455a64, pan: 0xffca4f, panEdge: 0xe0a526, pivot: 0x90a4ae };
const POST_H = 70;
const PAN_POST = 22;

/**
 * A two-pan balance drawn like the workbook: a stand, a beam that rotates
 * around the pivot, and pans that sit on top of the beam ends and stay level.
 * Origin = bottom centre of the stand. tilt > 0 means the LEFT side goes down.
 */
export class ScaleView {
  readonly root = new THREE.Group();
  private beam = new THREE.Group();
  private pans: Record<Side, THREE.Group> = { left: new THREE.Group(), right: new THREE.Group() };
  private items: Record<Side, THREE.Group> = { left: new THREE.Group(), right: new THREE.Group() };
  private placeholder: THREE.Group | null = null;
  readonly arm: number;
  readonly panW: number;
  readonly itemSize: number;
  private perRow: number;
  private _tilt = 0;

  constructor(opts: ScaleOptions = {}) {
    this.arm = opts.arm ?? 165;
    this.panW = opts.panW ?? 170;
    this.itemSize = opts.itemSize ?? 52;
    this.perRow = opts.perRow ?? Math.max(1, Math.floor((this.panW + 10) / (this.itemSize * 0.82)));

    const base = roundedRect(130, 18, 9, COLORS.stand);
    base.position.y = 9;
    const post = roundedRect(22, POST_H, 6, COLORS.stand);
    post.position.y = POST_H / 2 + 10;
    this.root.add(base, post);

    const bar = roundedRect(this.arm * 2 + 20, 14, 7, COLORS.beam);
    this.beam.add(bar);
    this.beam.position.y = POST_H + 10;
    this.root.add(this.beam);

    for (const side of ['left', 'right'] as Side[]) {
      const pan = this.pans[side];
      const stem = roundedRect(10, PAN_POST, 4, COLORS.beam);
      stem.position.y = PAN_POST / 2;
      const plate = roundedRect(this.panW, 14, 7, COLORS.pan);
      plate.position.y = PAN_POST + 7;
      const lip = roundedRect(this.panW - 24, 8, 4, COLORS.panEdge);
      lip.position.y = PAN_POST + 1;
      pan.add(stem, lip, plate, this.items[side]);
      this.items[side].position.y = PAN_POST + 14;
      this.root.add(pan);
    }
    // pivot drawn on top of the beam
    const pivot = circle(12, COLORS.pivot);
    pivot.position.y = POST_H + 10;
    this.root.add(pivot);
    this.setTilt(0);
  }

  get tilt() {
    return this._tilt;
  }

  setTilt(t: number) {
    this._tilt = t;
    this.beam.rotation.z = t;
    const py = POST_H + 10;
    const dx = this.arm * Math.cos(t);
    const dy = this.arm * Math.sin(t);
    this.pans.left.position.set(-dx, py - dy, 0);
    this.pans.right.position.set(dx, py + dy, 0);
  }

  /** Put `count` copies of a picture on a pan (stacked in rows). */
  setItems(side: Side, image: string | null, count: number) {
    const g = this.items[side];
    [...g.children].forEach((c) => {
      g.remove(c);
      dispose(c);
    });
    if (!image) return;
    const s = this.itemSize;
    const perRow = this.perRow;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, count - row * perRow);
      const col = i % perRow;
      const pic = picture(image, s);
      const step = Math.min(s * 0.82, (this.panW - s * 0.2) / Math.max(1, perRow - 0.4));
      pic.position.set((col - (inRow - 1) / 2) * step, s / 2 + row * s * 0.78, 0);
      g.add(pic);
    }
  }

  /** Item meshes currently on a pan (bottom-left first). */
  itemMeshes(side: Side): THREE.Object3D[] {
    return this.items[side].children;
  }

  /** Faded picture + "?" shown on an empty pan, telling the child what to put there. */
  setPlaceholder(side: Side, image: string | null) {
    if (this.placeholder) {
      this.placeholder.parent?.remove(this.placeholder);
      dispose(this.placeholder);
      this.placeholder = null;
    }
    if (!image) return;
    const g = new THREE.Group();
    const pic = picture(image, this.itemSize * 1.1);
    pic.userData.baseOpacity = 0.3;
    pic.userData.opacity = 0.3;
    const q = text('?', { size: this.itemSize * 0.9, color: '#a33b6d', weight: 900 });
    q.position.set(this.itemSize * 0.55, this.itemSize * 0.25, 0);
    g.add(pic, q);
    g.position.y = PAN_POST + 14 + this.itemSize * 0.6;
    this.pans[side].add(g);
    this.placeholder = g;
  }

  setPlaceholderVisible(v: boolean) {
    if (this.placeholder) this.placeholder.visible = v;
  }

  /** World position of the middle of a pan's pile (for drops and flights). */
  panWorld(side: Side): THREE.Vector3 {
    return this.items[side].localToWorld(new THREE.Vector3(0, this.itemSize * 0.6, 0));
  }

  /** Bounding height above the base when a pan holds `rows` rows of items. */
  static heightFor(rows: number, itemSize: number) {
    return POST_H + 10 + PAN_POST + 14 + rows * itemSize * 0.8;
  }
}
