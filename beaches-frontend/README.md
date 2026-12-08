# Beach Spotter – frontend

Frontend React con mappa Leaflet, costruito con [Vite](https://vite.dev/).

## Comandi

| Comando           | Cosa fa                                                     |
|-------------------|-------------------------------------------------------------|
| `npm run dev`     | avvia il server di sviluppo su http://localhost:3000        |
| `npm run build`   | crea la build di produzione nella cartella `dist/`          |
| `npm run preview` | serve in locale la build di produzione, per provarla        |
| `npm test`        | esegue i test con Vitest                                    |

Il backend (`node index.js` nella cartella principale) deve essere avviato sulla porta 3001.

## Collegamento al backend

Il frontend chiama il backend all'indirizzo `/api`. In sviluppo il proxy di Vite
(vedi `vite.config.js`) inoltra `/api/...` a `http://localhost:3001/...`.

- Per usare un backend su un'altra porta o macchina durante lo sviluppo:
  variabile d'ambiente `BACKEND_URL` (es. `BACKEND_URL=http://localhost:4000`).
- Per la build di produzione, se il backend non è servito sotto `/api` dallo stesso dominio:
  variabile `VITE_API_URL` (es. in un file `.env.production`: `VITE_API_URL=https://api.esempio.it`).

## Nota: versioni WebAssembly di Rollup ed esbuild

In `package.json` la sezione `overrides` sostituisce `rollup` ed `esbuild` (usati da Vite)
con le loro versioni WebAssembly (`@rollup/wasm-node` ed `esbuild-wasm`).

Motivo: su questo PC è attivo **Smart App Control** di Windows 11, che blocca i binari
nativi non firmati di questi strumenti. Le versioni WebAssembly girano dentro Node e
funzionano senza disattivare la protezione; in cambio sono un po' più lente.

Per lo stesso motivo il progetto usa **Vite 7** e non Vite 8: Vite 8 usa Rolldown, la cui
versione WebAssembly al momento non gestisce i percorsi di Windows (`C:\...`).
Quando quel problema sarà risolto si potrà passare a Vite 8 e togliere gli `overrides`.
