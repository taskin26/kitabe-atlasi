import { defineConfig } from 'vite';

// base './' sayesinde hem GitHub Pages alt klasöründe hem de Android uygulamasında çalışır
export default defineConfig({
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 }
});
