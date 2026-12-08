// Limiti di richieste per indirizzo IP (express-rate-limit).
// creaLimiti() li crea nuovi a ogni chiamata: ogni app (e ogni test) ha i suoi contatori.
const { rateLimit } = require('express-rate-limit');

function limite({ finestraMs, max, messaggio }) {
  return rateLimit({
    windowMs: finestraMs,
    limit: max,
    standardHeaders: 'draft-8', // intestazione RateLimit con i dati del limite
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ codice: 'TROPPE_RICHIESTE', errore: messaggio });
    },
  });
}

const MASSIMI_PREDEFINITI = {
  generale: 300, // ogni 15 minuti, su tutto il backend
  meteo: 30, // al minuto, sugli endpoint che possono chiamare OpenWeather
  scrittura: 20, // ogni 15 minuti: limita anche i tentativi di indovinare la password
};

function creaLimiti(massimi = {}) {
  const m = { ...MASSIMI_PREDEFINITI, ...massimi };
  return {
    generale: limite({
      finestraMs: 15 * 60 * 1000,
      max: m.generale,
      messaggio: 'Troppe richieste. Riprova tra qualche minuto.',
    }),
    meteo: limite({
      finestraMs: 60 * 1000,
      max: m.meteo,
      messaggio: 'Troppe richieste di meteo. Riprova tra un minuto.',
    }),
    scrittura: limite({
      finestraMs: 15 * 60 * 1000,
      max: m.scrittura,
      messaggio: 'Troppe modifiche o tentativi di password. Riprova tra 15 minuti.',
    }),
  };
}

module.exports = { creaLimiti, MASSIMI_PREDEFINITI };
