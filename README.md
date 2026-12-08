<div align="center">

# 🏖️ Beach Spotter

**La mappa delle spiagge siciliane con il meteo in tempo reale:
a colpo d'occhio, sai dove vale la pena andare al mare oggi.**

### [👉 Apri il sito](https://project-beaches-spotter.vercel.app/)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Test](https://img.shields.io/badge/test-198%20superati-success)

<img src="docs/mappa.png" alt="La mappa di Beach Spotter con la card di una spiaggia aperta" width="820">

</div>

## ✨ Cosa fa

- **🗺️ Mappa con lo stato di ogni spiaggia.** Il colore del segnaposto dice com'è oggi il mare:
  - 🟢 *Ottima per il mare*;
  - 🟡 *Vento forte* o *Fresco*;
  - 🔴 *Sconsigliata*, in caso di temporale, pioggia, neve o vento oltre Beaufort 6.
- **🌤️ Meteo attuale nella card:** temperatura, vento con direzione e scala Beaufort, umidità e temperatura percepita.
- **📅 Previsioni a 5 giorni**, con il *giorno migliore per andare in spiaggia* evidenziato.
- **🔵 Bandiere Blu 2026:** le 25 spiagge premiate in Sicilia, con badge dell'anno e filtro *Solo Bandiera Blu*.
- **⭐ Preferiti**, salvati nel browser e sempre a portata di mano.
- **🧭 Indicazioni su Google Maps** con un clic, dalla card o dalla scheda.
- **➕ Aggiungi, modifica e rimuovi spiagge** con un doppio clic sulla mappa (o una pressione lunga sul telefono). Queste operazioni sono protette da password.
- **📍 Segnaposto vicini raggruppati**, per una mappa leggibile a ogni zoom.
- **🌙 Tema chiaro e scuro, adatto al telefono e accessibile:**
  - contrasti verificati dai test;
  - uso completo da tastiera;
  - testi per i lettori di schermo.

<table>
  <tr>
    <td width="62%"><img src="docs/scheda.png" alt="Scheda di dettaglio con meteo e previsioni"></td>
    <td width="38%"><img src="docs/telefono.png" alt="Beach Spotter sul telefono in tema scuro"></td>
  </tr>
  <tr>
    <td align="center"><em>Scheda di dettaglio con le previsioni</em></td>
    <td align="center"><em>Sul telefono, in tema scuro</em></td>
  </tr>
</table>

## 🏗️ Come è fatto

```
 Browser ──► Frontend React (Vercel) ──► Backend Express (Render) ──► MongoDB Atlas
                                                  │
                                                  └──► OpenWeather (solo dal backend, con cache)
```

| Parte | Tecnologie | Dove |
|---|---|---|
| **Frontend** | React 19, Vite 7, Leaflet / react-leaflet, leaflet.markercluster, Axios | [`beaches-frontend/`](beaches-frontend) su Vercel |
| **Backend** | Node.js 24, Express 4, Mongoose 8, Helmet, express-rate-limit | radice del repository, su Render |
| **Dati** | MongoDB Atlas per le spiagge, OpenWeather per il meteo e le previsioni, OpenStreetMap per la mappa | — |

**Scelte principali:**
- **La chiave di OpenWeather resta solo nel backend:** il browser non chiama mai OpenWeather.
- **Cache del meteo in memoria per zona** (circa 1 km):
  - meteo attuale per 10 minuti, previsioni per 30;
  - richieste simultanee per la stessa zona fanno partire una sola chiamata;
  - se OpenWeather non risponde, si mostra l'ultimo dato disponibile con un avviso.
- **Si usano solo le API gratuite** (meteo attuale e previsioni a 5 giorni), con un contatore delle chiamate nei log.

## 🔒 Sicurezza

- **Modifiche protette da password** (`Authorization: Bearer …`), confrontata a tempo costante. I tentativi sono limitati a 20 ogni 15 minuti per IP.
- **Limiti di richieste per IP**, che leggono l'indirizzo reale dietro i proxy di Render (`TRUST_PROXY=3`, misurato).
- **CORS aperto solo al dominio del frontend.** In produzione il server non parte se la configurazione è sbagliata.
- **Input validati:** campi ammessi, lunghezze, coordinate, niente operatori di MongoDB, corpo delle richieste al massimo 10 kB.
- **Intestazioni di sicurezza** su backend (Helmet) e frontend (CSP, HSTS e anti-iframe in [`vercel.json`](beaches-frontend/vercel.json)).
- **Nessun segreto nel codice o nei log:**
  - le variabili sono descritte in [`example.env`](example.env);
  - gli errori al client sono generici;
  - il database ha un utente dedicato con il solo ruolo `readWrite`.

## 🚀 Avvio in locale

Requisiti: Node.js 24, un database MongoDB (anche Atlas gratuito) e una [chiave OpenWeather](https://home.openweathermap.org/api_keys) gratuita.

```bash
# Backend (porta 3001)
cp example.env .env          # poi compila DB_MONGO, OPEN_WEATHER e WRITE_PASSWORD
npm install
npm start

# Frontend (porta 5173), in un secondo terminale
cd beaches-frontend
npm install
npm run dev
```

Apri http://localhost:5173. In sviluppo il frontend inoltra `/api/...` al backend tramite il proxy di Vite.

**Dati iniziali:** `node scripts/importaBandiereBlu.js` mostra le spiagge Bandiera Blu che importerebbe. Le scrive nel database solo con `--scrivi`.

## 🧪 Test

| | Comando | Cosa verifica |
|---|---|---|
| **Backend** (64 test) | `npm test` | rotte, password, validazione, limiti, CORS, configurazione, meteo e cache. Usa un MongoDB in memoria e un meteo finto: non tocca mai il database vero |
| **Frontend** (134 test) | `cd beaches-frontend && npm test` | componenti, mappa, preferiti, previsioni, valutazione delle spiagge e contrasti dei colori |

## 📚 Dettagli tecnici

<details>
<summary><strong>Endpoint del backend</strong></summary>

| Endpoint | Cosa fa | Protezione |
|---|---|---|
| `GET /beaches` | elenco delle spiagge (solo database) | limite generale (300 ogni 15 min) |
| `GET /beaches/meteo` | meteo attuale di tutte le spiagge in una richiesta | limite meteo (30/min per IP) |
| `GET /beaches/:id/meteo` | meteo attuale di una spiaggia | limite meteo |
| `GET /beaches/:id/previsioni` | previsioni dei prossimi 5 giorni, riassunte per giorno | limite meteo |
| `POST /beaches` | aggiunge una spiaggia | password |
| `PATCH /beaches/:id` | modifica una spiaggia | password |
| `DELETE /beaches/:id` | cancella una spiaggia | password |
| `GET /stato` | stato del servizio e contatore delle chiamate a OpenWeather | limite generale |
| `GET /salute` | `{ "ok": true }`, controllo di salute per Render | nessun limite |
| `GET /ip` | l'IP con cui il backend vede chi chiama (per verificare `TRUST_PROXY`) | limite generale |

Se `WRITE_PASSWORD` è vuota, le operazioni di scrittura sono disattivate.

Il piano gratuito di OpenWeather permette 60 chiamate al minuto e 1.000.000 al mese.

</details>

<details>
<summary><strong>Pubblicazione: Render, Vercel e MongoDB Atlas</strong></summary>

I valori delle variabili si inseriscono solo nei pannelli di Render e Vercel, mai nel repository.

**Render (backend, Web Service)**

| Impostazione | Valore |
|---|---|
| Root Directory | *(vuota: la radice del repository)* |
| Runtime | Node (versione da `engines` in `package.json`: 24.x) |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/salute` |

**Variabili d'ambiente su Render:**
- `NODE_ENV` = `production`;
- `FRONTEND_URL` = `https://project-beaches-spotter.vercel.app`;
- `TRUST_PROXY` = `3`;
- segrete: `DB_MONGO`, `OPEN_WEATHER`, `WRITE_PASSWORD` (almeno 16 caratteri);
- `PORT` la imposta Render.

**Quando il server non parte:** in produzione si ferma se
- `FRONTEND_URL` manca o non è un'origine `https://` senza percorso;
- manca `DB_MONGO`;
- `TRUST_PROXY` non è un intero da 1 a 5;
- `WRITE_PASSWORD` ha meno di 16 caratteri.

**Verifica di `TRUST_PROXY`:** su Render davanti al backend ci sono 3 proxy. L'ho misurato a dicembre 2026: `/ip` riceve 3 indirizzi inoltrati, e Render li aggiunge in fondo senza togliere quelli inviati dal client.
- Per ricontrollare apri `https://projectbeachesspotter.onrender.com/ip`: `ip` deve essere il tuo indirizzo pubblico.
- Deve restare lo stesso anche con un indirizzo inventato: `curl -H "X-Forwarded-For: 1.2.3.4" https://projectbeachesspotter.onrender.com/ip`.

**Vercel (frontend)**

| Impostazione | Valore |
|---|---|
| Root Directory | `beaches-frontend` |
| Framework Preset | Vite |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js Version | 24.x |

**Variabile d'ambiente su Vercel:** `VITE_API_URL` = `https://projectbeachesspotter.onrender.com`, senza `/` finale.
- È letta durante la build: dopo averla cambiata serve un nuovo deploy.
- `npm run preview` applica anche in locale le intestazioni di sicurezza di `vercel.json`.

**MongoDB Atlas**
- Network Access: `0.0.0.0/0`, perché Render gratuito non ha IP fissi.
- Utente solo per l'app, con il solo ruolo `readWrite` sul database delle spiagge e password generata da Atlas.
- `node scripts/controllaDatabase.js --ruoli` valuta la password e i ruoli dell'utente di `DB_MONGO` senza stamparli.

**Piano gratuito di Render:** il servizio si spegne dopo 15 minuti senza visite, e la prima richiesta dopo una pausa può richiedere fino a un minuto.

</details>

<details>
<summary><strong>Struttura del repository</strong></summary>

```
├── index.js, app.js, config.js   avvio, app Express e configurazione
├── routes/      rotte /beaches
├── middleware/  password, limiti di richieste, validazione
├── services/    servizio meteo (unico punto che chiama OpenWeather)
├── models/      modello Mongoose della spiaggia
├── utils/       vento, concorrenza, importazione Bandiere Blu
├── scripts/     importazione Bandiere Blu e controllo del database
├── data/        elenco ufficiale Bandiere Blu 2026 della Sicilia
├── test/        test del backend (node:test)
├── docs/        schermate del README
└── beaches-frontend/
    ├── src/componenti/  card, scheda, form, preferiti, marker
    ├── src/logica/      valutazione, previsioni, preferiti, indicazioni
    └── vercel.json      intestazioni di sicurezza
```

</details>

---

<div align="center">
<sub>Dati meteo © <a href="https://openweathermap.org/">OpenWeather</a> · Mappa © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Bandiere Blu: <a href="https://www.bandierablu.org/">FEE Italia</a></sub>
</div>
