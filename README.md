# Beach Spotter

**Sito pubblicato:** https://project-beaches-spotter.vercel.app/ (backend: https://projectbeachesspotter.onrender.com)

### questa web app permette di monitorare il meteo, il vento e la temperatura nelle spiagge vicino a te o nei tuoi posti preferiti.
###### per configurarla avrai bisogno di incollare il link del tuo server MongoDB e la tua chiave di OpenWeather in "example.env", ed infine rinominare il file "example.env" in ".env".

## Backend

Avvio: `npm start` (porta 3001). Test: `npm test`. Le variabili d'ambiente sono descritte in `example.env`.

| Endpoint | Cosa fa | Protezione |
|---|---|---|
| `GET /beaches` | elenco delle spiagge (solo database) | limite generale |
| `GET /beaches/:id/meteo` | meteo attuale della spiaggia (OpenWeather, con cache) | limite più stretto: 30/min per IP |
| `GET /beaches/:id/previsioni` | previsioni dei prossimi 5 giorni, riassunte per giorno (cache 30 minuti) | limite più stretto: 30/min per IP |
| `POST /beaches` | aggiunge una spiaggia | password (`Authorization: Bearer …`) |
| `PATCH /beaches/:id` | modifica una spiaggia | password |
| `DELETE /beaches/:id` | cancella una spiaggia | password |
| `GET /stato` | stato del servizio e contatore delle chiamate a OpenWeather | – |
| `GET /salute` | risponde `{ "ok": true }`: controllo di salute per Render | nessun limite |
| `GET /ip` | l'IP con cui il backend vede chi chiama (per verificare `TRUST_PROXY`) | limite generale |

- **Password:** le operazioni di scrittura richiedono `WRITE_PASSWORD`; se è vuota sono disattivate.
- **Cache del meteo:** in memoria, per zona (coordinate arrotondate a 2 decimali, circa 1 km), valida 10 minuti
  per il meteo attuale e 30 minuti per le previsioni.
  Richieste simultanee per la stessa zona fanno partire una sola chiamata. Se OpenWeather risponde
  401 o 429, le chiamate vengono sospese per qualche minuto e, se disponibile, si mostra l'ultimo dato
  (fino a 6 ore) con un avviso.
- **Limiti del piano gratuito di OpenWeather** (meteo attuale e previsioni a 5 giorni): 60 chiamate/minuto, 1.000.000/mese.
  Il backend scrive nel log ogni chiamata con il conteggio del giorno, del mese e dell'ultimo minuto.

## Pubblicazione

Backend su **Render** (Web Service, piano gratuito), frontend su **Vercel**, database su **MongoDB Atlas**.
I valori delle variabili si inseriscono solo nei pannelli di Render e Vercel, mai nel repository.

### Render (backend)

| Impostazione | Valore |
|---|---|
| Root Directory | *(vuota: la radice del repository)* |
| Runtime | Node (versione da `engines` in `package.json`: 24.x) |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/salute` |

Variabili d'ambiente: `NODE_ENV` (= `production`), `DB_MONGO`, `OPEN_WEATHER`, `WRITE_PASSWORD`,
`FRONTEND_URL` (= `https://project-beaches-spotter.vercel.app`), `TRUST_PROXY` (= `3`). `PORT` la imposta Render.

In produzione il server **non parte** se `FRONTEND_URL` manca o non è un'origine `https://` senza percorso,
se manca `DB_MONGO`, se `TRUST_PROXY` non è un intero da 1 a 5 o se `WRITE_PASSWORD` ha meno di 16 caratteri.

**Verifica di `TRUST_PROXY`:** su Render davanti al backend ci sono 3 proxy (misurato a dicembre 2026: `/ip` riceve
3 indirizzi inoltrati e Render aggiunge in fondo, senza togliere quelli inviati dal client), quindi `TRUST_PROXY=3`.
Per ricontrollare apri `https://<backend>.onrender.com/ip`: `ip` deve essere
il tuo indirizzo pubblico (non quello di un proxy) e non deve cambiare se si aggiunge un `X-Forwarded-For` inventato:
`curl -H "X-Forwarded-For: 1.2.3.4" https://<backend>.onrender.com/ip`.

### Vercel (frontend)

| Impostazione | Valore |
|---|---|
| Root Directory | `beaches-frontend` |
| Framework Preset | Vite |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js Version | 24.x |

Variabile d'ambiente: `VITE_API_URL` = indirizzo del backend su Render, senza `/` finale (letta durante la build:
dopo averla cambiata serve un nuovo deploy). Le intestazioni di sicurezza (CSP ecc.) sono in `beaches-frontend/vercel.json`;
`npm run preview` le applica anche in locale.

### MongoDB Atlas

- Network Access: `0.0.0.0/0` (Render gratuito non ha IP fissi).
- Utente solo per l'app, con il solo ruolo `readWrite` sul database delle spiagge e password generata da Atlas.
- `node scripts/controllaDatabase.js --ruoli` valuta la password e i ruoli dell'utente di `DB_MONGO` senza stamparli.
