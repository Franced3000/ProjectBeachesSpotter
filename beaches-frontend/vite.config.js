import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Indirizzo del backend Express usato dal proxy in sviluppo.
// Si può cambiare con la variabile d'ambiente BACKEND_URL.
const backendUrl = process.env.BACKEND_URL || 'http://localhost:3001';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // Le chiamate a /api/... vengono inoltrate al backend togliendo il prefisso:
      // /api/ -> http://localhost:3001/
      '/api': {
        target: backendUrl,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
  },
});
