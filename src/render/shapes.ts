import * as THREE from 'three';
import { loadPicture, sharedTextures } from './assets';

/* Small helpers to build flat 2D pieces in an orthographic world (1 unit ≈ 1 px of the 1024×768 artboard). */

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function basicMat(color: THREE.ColorRepresentation, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
}

export function roundedRect(w: number, h: number, r: number, color: THREE.ColorRepresentation, opacity = 1): THREE.Mesh {
  return new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(w, h, r), 12), basicMat(color, opacity));
}

/** Rounded panel with a border and a soft drop shadow. */
export function panel(
  w: number,
  h: number,
  r: number,
  fill: THREE.ColorRepresentation,
  border: THREE.ColorRepresentation,
  borderWidth = 6,
  shadow = true,
): THREE.Group {
  const g = new THREE.Group();
  if (shadow) {
    const s = roundedRect(w + borderWidth * 2, h + borderWidth * 2, r + borderWidth, 0x000000, 0.12);
    s.position.set(0, -8, 0);
    s.name = 'shadow';
    g.add(s);
  }
  const b = roundedRect(w + borderWidth * 2, h + borderWidth * 2, r + borderWidth, border);
  b.name = 'border';
  g.add(b);
  const f = roundedRect(w, h, r, fill);
  f.name = 'fill';
  g.add(f);
  return g;
}

export function circle(radius: number, color: THREE.ColorRepresentation, opacity = 1): THREE.Mesh {
  return new THREE.Mesh(new THREE.CircleGeometry(radius, 48), basicMat(color, opacity));
}

/** A square picture plane; the texture streams in when loaded. */
export function picture(url: string, size: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.userData.isPicture = true;
  mesh.userData.baseOpacity = 1;
  loadPicture(url).then((tex) => {
    mat.map = tex;
    mat.opacity = mesh.userData.opacity ?? 1;
    mat.needsUpdate = true;
  });
  return mesh;
}

export interface TextOptions {
  size?: number;
  color?: string;
  weight?: number | string;
  stroke?: string;
  strokeWidth?: number;
  font?: string;
  maxWidth?: number;
}

const FONT = '"Nunito", "Baloo 2", "Arial Rounded MT Bold", system-ui, -apple-system, "Segoe UI", sans-serif';

/** Text rendered to a canvas texture (crisp at up to 3× zoom). */
export function text(str: string, opts: TextOptions = {}): THREE.Mesh {
  const size = opts.size ?? 32;
  const res = 3;
  const font = `${opts.weight ?? 800} ${size * res}px ${opts.font ?? FONT}`;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  const sw = (opts.strokeWidth ?? (opts.stroke ? 6 : 0)) * res;
  const w = Math.ceil(ctx.measureText(str).width + sw * 2 + 8 * res);
  const h = Math.ceil(size * 1.45 * res + sw * 2);
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (opts.stroke && sw) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = sw;
    ctx.strokeText(str, w / 2, h / 2);
  }
  ctx.fillStyle = opts.color ?? '#3d5a2a';
  ctx.fillText(str, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w / res, h / res),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }),
  );
  if (opts.maxWidth && w / res > opts.maxWidth) mesh.scale.setScalar(opts.maxWidth / (w / res));
  return mesh;
}

/** Fade everything below an object; each mesh keeps its own base opacity. */
export function setOpacity(obj: THREE.Object3D, k: number) {
  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (!m || Array.isArray(m)) return;
    const base = (o.userData.baseOpacity ??= m.opacity);
    o.userData.opacity = base * k;
    if (o.userData.isPicture && !m.map) return; // still loading; applied on load
    m.opacity = base * k;
  });
}

/** Release GPU memory of everything under `obj` (cached picture textures are kept). */
export function dispose(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const m = mesh.material as THREE.MeshBasicMaterial | undefined;
    if (m && !Array.isArray(m)) {
      if (m.map && !sharedTextures.has(m.map)) m.map.dispose();
      m.dispose();
    }
  });
}
