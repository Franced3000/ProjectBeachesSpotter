// Ambiente per i test delle rotte: MongoDB in memoria (mongodb-memory-server, mai il database
// vero), app costruita con creaApp() e un servizio meteo finto (nessuna chiamata a OpenWeather).
// Il server ascolta su una porta libera scelta dal sistema; le richieste partono con fetch.
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { creaApp } = require('../../app');
const { creaLimiti } = require('../../middleware/limiti');

const PASSWORD = 'password-di-prova-lunga';

// Meteo finto: ogni test può cambiare il comportamento con meteo.risposta / meteo.previsioni.
function creaMeteoFinto() {
  const finto = {
    chiamate: [],
    risposta: async (lat, lon) => ({
      origine: 'openweather',
      aggiornatoIl: '2026-12-08T10:00:00.000Z',
      meteo: { codice: 800, temperatura: 25, vento: { beaufort: 2 }, lat, lon },
    }),
    previsioni: async () => ({
      origine: 'openweather',
      aggiornatoIl: '2026-12-08T10:00:00.000Z',
      previsioni: { fusoOrarioSec: 3600, giorni: [] },
    }),
  };
  return {
    finto,
    servizio: {
      ottieniMeteo: (lat, lon) => {
        finto.chiamate.push(['meteo', lat, lon]);
        return finto.risposta(lat, lon);
      },
      ottieniPrevisioni: (lat, lon) => {
        finto.chiamate.push(['previsioni', lat, lon]);
        return finto.previsioni(lat, lon);
      },
      statistiche: () => ({ oggi: finto.chiamate.length }),
    },
  };
}

let mongo = null;

async function avviaDatabase() {
  // Al primo avvio su Windows l'antivirus controlla mongod: può servire più dei 10 s predefiniti.
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongo.getUri());
}

async function fermaDatabase() {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  mongo = null;
}

/**
 * Avvia un'app di prova. Opzioni: password (stringa, '' = scrittura disattivata),
 * massimiLimiti (es. { scrittura: 3 }), origini (CORS), chiaveMeteo, trustProxy (numero di proxy).
 * Restituisce { url, richiesta, meteo, chiudi }.
 */
async function avviaApp({ password = PASSWORD, massimiLimiti = {}, origini = ['http://localhost:5173'], chiaveMeteo = 'finta', trustProxy = false } = {}) {
  const { finto, servizio } = creaMeteoFinto();
  const config = {
    originiConsentite: origini,
    passwordScrittura: password,
    chiaveOpenWeather: chiaveMeteo,
    trustProxy,
  };
  // Limiti alti di default: i test che non li riguardano non devono inciampare nei contatori.
  const limiti = creaLimiti({ generale: 10000, meteo: 10000, scrittura: 10000, ...massimiLimiti });
  const app = creaApp({ config, servizioMeteo: servizio, limiti });
  const server = await new Promise((ok) => {
    const s = app.listen(0, '127.0.0.1', () => ok(s));
  });
  const url = `http://127.0.0.1:${server.address().port}`;

  // Richiesta JSON: { status, corpo, intestazioni }.
  async function richiesta(metodo, percorso, { corpo, password: pw, intestazioni = {}, grezzo } = {}) {
    const headers = { ...intestazioni };
    if (corpo !== undefined || grezzo !== undefined) headers['Content-Type'] = 'application/json';
    if (pw !== undefined) headers.Authorization = `Bearer ${pw}`;
    const risposta = await fetch(url + percorso, {
      method: metodo,
      headers,
      body: grezzo !== undefined ? grezzo : corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    const testo = await risposta.text();
    let json = null;
    try {
      json = testo ? JSON.parse(testo) : null;
    } catch {
      json = testo;
    }
    return { status: risposta.status, corpo: json, intestazioni: risposta.headers };
  }

  const chiudi = () => new Promise((ok) => server.close(ok));
  return { url, richiesta, meteo: finto, chiudi };
}

module.exports = { avviaDatabase, fermaDatabase, avviaApp, PASSWORD };
