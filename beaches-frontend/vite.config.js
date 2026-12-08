import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Indirizzo del backend Express usato dal proxy in sviluppo.
// Si può cambiare con la variabile d'ambiente BACKEND_URL.
const backendUrl = process.env.BACKEND_URL || 'http://localhost:3001';

// Le intestazioni di sicurezza di vercel.json valgono anche per "npm run preview":
// così la build si prova in locale con le stesse regole della pubblicazione.
function intestazioniVercel() {
  const { headers } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
  const tutte = headers.find((h) => h.source === '/(.*)');
  return Object.fromEntries(tutte.headers.map(({ key, value }) => [key, value]));
}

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
  preview: {
    port: 4173,
    strictPort: true,
    headers: intestazioniVercel(),
  },
  build: {
    rollupOptions: {
      output: {
        // Librerie in file separati: cambiano di rado e restano nella cache del browser.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules[\/](react|react-dom|scheduler)[\/]/.test(id)) return 'react';
          if (/node_modules[\/](leaflet|leaflet.markercluster|react-leaflet|@react-leaflet)[\/]/.test(id)) return 'mappa';
          return 'librerie';
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
  },
});
