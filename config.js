// Configurazione centralizzata: tutte le variabili d'ambiente vengono lette qui.
// Non stampare MAI i valori di DB_MONGO, OPEN_WEATHER o WRITE_PASSWORD.
require('dotenv').config({ quiet: true });

const LUNGHEZZA_MIN_PASSWORD = 12;
const LUNGHEZZA_MIN_PASSWORD_PRODUZIONE = 16;

// FRONTEND_URL -> elenco di origini (anche più domini separati da virgola).
// Ogni voce deve essere un'origine pura: schema + dominio (+ porta), senza percorso.
function leggiOrigini(testo, { produzione }) {
  const origini = [];
  const errori = [];
  for (const voce of (testo || '').split(',').map((o) => o.trim()).filter(Boolean)) {
    let url;
    try {
      url = new URL(voce);
    } catch {
      errori.push(`FRONTEND_URL: "${voce}" non è un indirizzo valido (esempio: https://beach-spotter.vercel.app).`);
      continue;
    }
    if (url.origin !== voce.replace(/\/$/, '')) {
      errori.push(`FRONTEND_URL: "${voce}" deve essere solo l'origine, senza percorso (esempio: ${url.origin}).`);
    } else if (produzione && url.protocol !== 'https:') {
      errori.push(`FRONTEND_URL: "${voce}" in produzione deve iniziare con https://.`);
    } else {
      origini.push(url.origin);
    }
  }
  return { origini, errori };
}

// TRUST_PROXY: numero di proxy davanti al server (su Render 3, misurato con /ip). Solo un intero da 1 a 5:
// "true" farebbe credere a qualsiasi X-Forwarded-For e il limite di richieste si aggirerebbe.
function leggiTrustProxy(testo) {
  if (testo === undefined || testo.trim() === '') return { valore: false, errore: null };
  const t = testo.trim();
  if (/^[1-5]$/.test(t)) return { valore: Number(t), errore: null };
  return { valore: false, errore: `TRUST_PROXY: deve essere un numero intero da 1 a 5 (il numero di proxy davanti al server), non "${t.slice(0, 10)}".` };
}

function creaConfig(env = process.env) {
  const produzione = env.NODE_ENV === 'production';
  // In sviluppo solo il dev server di Vite; in produzione solo quanto indicato in FRONTEND_URL.
  const { origini, errori: erroriOrigini } = produzione
    ? leggiOrigini(env.FRONTEND_URL, { produzione })
    : { origini: ['http://localhost:5173'], errori: [] };
  const trust = leggiTrustProxy(env.TRUST_PROXY);

  const config = {
    produzione,
    porta: Number(env.PORT) || 3001,
    mongoUri: env.DB_MONGO || '',
    chiaveOpenWeather: (env.OPEN_WEATHER || '').trim(),
    passwordScrittura: env.WRITE_PASSWORD || '',
    originiConsentite: origini,
    // Dietro un proxy (es. Render) serve per leggere il vero IP del client nel limite di richieste.
    trustProxy: trust.valore,
  };

  // Errori: in produzione il server non parte. Dicono COSA è sbagliato, mai i valori segreti.
  const errori = [...erroriOrigini];
  if (trust.errore) errori.push(trust.errore);
  if (produzione) {
    if (!env.FRONTEND_URL) errori.push('FRONTEND_URL non impostata: indica il dominio del frontend (es. https://beach-spotter.vercel.app).');
    if (!config.mongoUri) errori.push('DB_MONGO non impostata: il database non sarebbe disponibile.');
    if (config.passwordScrittura && config.passwordScrittura.length < LUNGHEZZA_MIN_PASSWORD_PRODUZIONE) {
      errori.push(`WRITE_PASSWORD è più corta di ${LUNGHEZZA_MIN_PASSWORD_PRODUZIONE} caratteri: in produzione usane una più lunga.`);
    }
  }

  // Avvisi: il server parte comunque.
  const avvisi = [];
  if (!config.mongoUri && !produzione) avvisi.push('DB_MONGO non impostata: il database non sarà disponibile.');
  if (!config.chiaveOpenWeather) avvisi.push('OPEN_WEATHER non impostata: il meteo non sarà disponibile.');
  if (!config.passwordScrittura) {
    avvisi.push('WRITE_PASSWORD non impostata: aggiunta, modifica e cancellazione delle spiagge sono disattivate.');
  } else if (!produzione && config.passwordScrittura.length < LUNGHEZZA_MIN_PASSWORD) {
    avvisi.push(`WRITE_PASSWORD è più corta di ${LUNGHEZZA_MIN_PASSWORD} caratteri: usane una più lunga.`);
  }
  if (produzione && env.RENDER && !config.trustProxy) {
    avvisi.push('Su Render manca TRUST_PROXY (su Render vale 3): il limite di richieste vedrebbe l\'IP del proxy, non quello dei visitatori.');
  }

  return { config, errori, avvisi };
}

const { config, errori, avvisi } = creaConfig();

const erroriConfigurazione = () => errori;
const avvisiConfigurazione = () => avvisi;

module.exports = { config, erroriConfigurazione, avvisiConfigurazione, creaConfig };
