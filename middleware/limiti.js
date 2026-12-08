// Limiti di richieste per indirizzo IP (express-rate-limit).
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

// Limite generale su tutto il backend.
const limiteGenerale = limite({
  finestraMs: 15 * 60 * 1000,
  max: 300,
  messaggio: 'Troppe richieste. Riprova tra qualche minuto.',
});

// Più stretto sugli endpoint che possono chiamare OpenWeather.
const limiteMeteo = limite({
  finestraMs: 60 * 1000,
  max: 30,
  messaggio: 'Troppe richieste di meteo. Riprova tra un minuto.',
});

// Operazioni di scrittura: limita anche i tentativi di indovinare la password.
const limiteScrittura = limite({
  finestraMs: 15 * 60 * 1000,
  max: 20,
  messaggio: 'Troppe modifiche o tentativi di password. Riprova tra 15 minuti.',
});

module.exports = { limiteGenerale, limiteMeteo, limiteScrittura };
