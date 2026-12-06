import { defineConfig } from 'vite';

export default defineConfig({
  root: 'website',
  publicDir: 'public',
  build: { outDir: '../dist-site', emptyOutDir: true },
});
