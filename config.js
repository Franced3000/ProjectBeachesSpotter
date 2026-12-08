// Configurazione centralizzata: tutte le variabili d'ambiente vengono lette qui.
// Non stampare MAI i valori di DB_MONGO, OPEN_WEATHER o WRITE_PASSWORD.
require('dotenv').config({ quiet: true });

const produzione = process.env.NODE_ENV === 'production';

// Origini autorizzate per CORS: in produzione dal .env (anche più domini separati da virgola),
// in sviluppo solo il dev server di Vite.
const originiConsentite = produzione
  ? (process.env.FRONTEND_URL || '')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean)
  : ['http://localhost:5173'];

const config = {
  produzione,
  porta: Number(process.env.PORT) || 3001,
  mongoUri: process.env.DB_MONGO || '',
  chiaveOpenWeather: (process.env.OPEN_WEATHER || '').trim(),
  passwordScrittura: process.env.WRITE_PASSWORD || '',
  originiConsentite,
  // Dietro un proxy (es. Render) serve per leggere il vero IP del client nel limite di richieste.
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false,
};

// Avvisi all'avvio: dicono COSA manca, mai il valore.
function avvisiConfigurazione() {
  const avvisi = [];
  if (!config.mongoUri) avvisi.push('DB_MONGO non impostata: il database non sarà disponibile.');
  if (!config.chiaveOpenWeather) avvisi.push('OPEN_WEATHER non impostata: il meteo non sarà disponibile.');
  if (!config.passwordScrittura) {
    avvisi.push('WRITE_PASSWORD non impostata: aggiunta, modifica e cancellazione delle spiagge sono disattivate.');
  } else if (config.passwordScrittura.length < 12) {
    avvisi.push('WRITE_PASSWORD è più corta di 12 caratteri: usane una più lunga.');
  }
  if (produzione && config.originiConsentite.length === 0) {
    avvisi.push('FRONTEND_URL non impostata in produzione: nessun sito potrà chiamare il backend dal browser.');
  }
  return avvisi;
}

module.exports = { config, avvisiConfigurazione };
