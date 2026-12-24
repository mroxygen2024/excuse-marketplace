import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => ({
  root: 'web',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../dist/web', emptyOutDir: true },
  server: { port: 5173, strictPort: true, proxy: { '/api': loadEnv(mode, 'web', 'BACKEND_').BACKEND_URL || 'http://127.0.0.1:4000' } },
}));
