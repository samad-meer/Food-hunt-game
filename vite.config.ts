import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// "artifact" mode builds a browser-only copy for claude.ai: Phaser from cdnjs,
// Fredoka from Google Fonts, Capacitor stubbed out, unminified.
const artifactHead = (): Plugin => ({
  name: 'artifact-head',
  transformIndexHtml: html => html.replace('</title>', `</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap">
  <script src="https://cdnjs.cloudflare.com/ajax/libs/phaser/3.90.0/phaser.min.js"></script>`),
});

// base './' so the build also works from file:// inside the Android WebView.
export default defineConfig(({ mode }) => mode === 'artifact'
  ? {
    base: './',
    plugins: [artifactHead()],
    resolve: {
      alias: [
        { find: /^phaser$/, replacement: here('./src/web/phaser-global.ts') },
        { find: /^@capacitor\/(core|app)$/, replacement: here('./src/web/capacitor-stub.ts') },
        { find: /^@fontsource\/fredoka\/.*\.css$/, replacement: here('./src/web/empty.css') },
      ],
    },
    build: { outDir: 'dist-artifact', target: 'es2020', minify: false, cssCodeSplit: false, assetsInlineLimit: 0 },
  }
  : {
    base: './',
    build: { target: 'es2020', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
    server: { host: true },
  });
