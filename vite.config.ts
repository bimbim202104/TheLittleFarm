import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works from any sub-path (GitHub Pages, artifact hosting…).
  base: './',
  // Inline the small SVG pictures so the build is self-contained.
  build: { target: 'es2020', assetsInlineLimit: 64 * 1024, chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
});
