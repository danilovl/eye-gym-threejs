import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  server: { port: 5173, open: true },
  build: {
    outDir: 'dist', chunkSizeWarningLimit: 900,
    target: 'es2022',
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), iris: resolve(__dirname, 'iris.html') },
      output: { manualChunks: id => (id.includes('node_modules/three/build/') ? 'three' : undefined) }
    }
  }
});
