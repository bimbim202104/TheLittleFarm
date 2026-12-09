import * as THREE from 'three';
import { Tweens } from './tween';
import { circle, dispose, roundedRect } from './shapes';

/**
 * Artboard from the design brief: iPad landscape 1024×768, or 768×1024 when the
 * device is held upright. World origin is the centre, y up.
 */
export const ART_W = 1024;
export const ART_H = 768;

export interface Vec2 {
  x: number;
  y: number;
}

export interface Screen {
  root: THREE.Object3D;
  enter?(): void;
  exit?(): void;
  update?(dt: number): void;
  pointerDown?(p: Vec2, e: PointerEvent): void;
  pointerMove?(p: Vec2, e: PointerEvent): void;
  pointerUp?(p: Vec2, e: PointerEvent): void;
  pointerCancel?(e: PointerEvent): void;
  /** Called when the device turns between landscape and portrait. */
  relayout?(): void;
}

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-ART_W / 2, ART_W / 2, ART_H / 2, -ART_H / 2, -1000, 1000);
  readonly tweens = new Tweens();
  private screen: Screen | null = null;
  private last = performance.now();
  private onFirstInput: (() => void)[] = [];
  /** true when the screen is taller than wide: screens use their portrait layout */
  portrait = false;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Flat 2D game: draw in scene-graph order (painter's algorithm), later children on top.
    this.renderer.sortObjects = false;
    host.appendChild(this.renderer.domElement);
    this.scene.add(this.buildBackground());

    const canvas = this.renderer.domElement;
    // Pointer events cover mouse, touch (iPad) and Apple Pencil with one code path.
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onFirstInput.splice(0).forEach((f) => f());
      canvas.setPointerCapture?.(e.pointerId);
      this.screen?.pointerDown?.(this.toWorld(e), e);
    });
    canvas.addEventListener('pointermove', (e) => {
      e.preventDefault();
      this.screen?.pointerMove?.(this.toWorld(e), e);
    });
    canvas.addEventListener('pointerup', (e) => {
      e.preventDefault();
      this.screen?.pointerUp?.(this.toWorld(e), e);
    });
    canvas.addEventListener('pointercancel', (e) => this.screen?.pointerCancel?.(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS Safari: block pinch-zoom / double-tap zoom gestures on the game.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());

    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Run once on the first touch (browsers only allow audio after a user gesture). */
  whenUserInteracts(fn: () => void) {
    this.onFirstInput.push(fn);
  }

  setScreen(next: Screen) {
    const prev = this.screen;
    if (prev) {
      prev.exit?.();
      this.tweens.cancel(prev);
      this.scene.remove(prev.root);
      dispose(prev.root);
    }
    this.screen = next;
    this.scene.add(next.root);
    next.enter?.();
    next.relayout?.();
  }

  /** Letterbox: the 1024×768 artboard always fits; extra space shows more background. */
  private resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const portrait = h > w;
    const [artW, artH] = portrait ? [ART_H, ART_W] : [ART_W, ART_H];
    const scale = Math.min(w / artW, h / artH);
    const halfW = w / scale / 2;
    const halfH = h / scale / 2;
    Object.assign(this.camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    this.camera.updateProjectionMatrix();
    if (portrait !== this.portrait) {
      this.portrait = portrait;
      this.screen?.relayout?.();
    }
  }

  toWorld(e: { clientX: number; clientY: number }): Vec2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    return {
      x: this.camera.left + nx * (this.camera.right - this.camera.left),
      y: this.camera.top - ny * (this.camera.top - this.camera.bottom),
    };
  }

  private frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.tweens.tick(dt);
    this.screen?.update?.(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private buildBackground(): THREE.Group {
    const g = new THREE.Group();
    g.renderOrder = -100;
    const sky = roundedRect(6000, 6000, 0, 0xcdeefc);
    sky.position.y = 2600;
    g.add(sky);
    const grass = roundedRect(6000, 3000, 0, 0xa8dc84);
    grass.position.y = -1500 - 180;
    g.add(grass);
    // soft hills
    const hills: [number, number, number, number][] = [
      [-520, -420, 420, 0xb9e596],
      [80, -520, 520, 0xb2e18e],
      [640, -430, 430, 0xbde89b],
      [-1100, -480, 520, 0xb2e18e],
      [1200, -480, 520, 0xb9e596],
    ];
    for (const [x, y, r, c] of hills) {
      const h = circle(r, c);
      h.position.set(x, y + 80, 0);
      g.add(h);
    }
    // a couple of clouds
    for (const [x, y, s] of [
      [-380, 330, 1],
      [330, 350, 0.8],
      [-900, 300, 0.9],
      [900, 300, 1],
    ]) {
      const cl = new THREE.Group();
      for (const [dx, dy, r] of [
        [-40, 0, 34],
        [0, 12, 44],
        [44, 0, 32],
      ]) {
        const puff = circle(r, 0xffffff, 0.85);
        puff.position.set(dx, dy, 0);
        cl.add(puff);
      }
      cl.position.set(x, y, 0);
      cl.scale.setScalar(s);
      g.add(cl);
    }
    g.traverse((o) => (o.renderOrder = -100));
    return g;
  }
}
