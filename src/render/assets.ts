import * as THREE from 'three';

/**
 * Pictures are SVGs. Browsers rasterise SVG <img> at their tiny intrinsic size,
 * so we draw each one onto a large canvas first to stay sharp on Retina iPads.
 */
export const sharedTextures = new WeakSet<THREE.Texture>();
const cache = new Map<string, Promise<THREE.Texture>>();
const TEX_SIZE = 256;

export function loadPicture(url: string): Promise<THREE.Texture> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = TEX_SIZE;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, TEX_SIZE, TEX_SIZE);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        sharedTextures.add(tex);
        resolve(tex);
      };
      img.onerror = () => reject(new Error(`Cannot load ${url}`));
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

export function preloadPictures(urls: string[]): Promise<unknown> {
  return Promise.all(urls.map((u) => loadPicture(u).catch(() => null)));
}

