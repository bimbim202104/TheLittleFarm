import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works from any sub-path (GitHub Pages, artifact hosting…).
  base: './',
  // Inline the small SVG pictures so the build is self-contained; audio stays as separate files.
  build: {
    target: 'es2020',
    assetsInlineLimit: (file: string, content: Buffer) => (file.endsWith('.mp3') ? false : content.length < 64 * 1024),
    chunkSizeWarningLimit: 1500,
  },
  test: { include: ['tests/**/*.test.ts'] },
});
