const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const { config, avvisiConfigurazione } = require('./config');
const { creaServizioMeteo } = require('./services/meteo');
const { creaRichiediPassword } = require('./middleware/password');
const { limiteGenerale } = require('./middleware/limiti');
const { creaRouterSpiagge } = require('./routes/beaches');

// Protezione dalle injection nei filtri delle query (es. { "$ne": null }).
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);

app.use(helmet());
app.use(
  cors({
    origin: (origine, callback) => {
      // Richieste senza Origin (curl, proxy di Vite, server-to-server): consentite.
      // Origini non in elenco: nessuna intestazione CORS, il browser blocca la risposta.
      callback(null, !origine || config.originiConsentite.includes(origine));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  })
);
app.use(limiteGenerale);
app.use(express.json({ limit: '10kb' }));

const servizioMeteo = creaServizioMeteo({ chiave: config.chiaveOpenWeather });
const richiediPassword = creaRichiediPassword(config.passwordScrittura);

// Stato del servizio e contatore delle chiamate a OpenWeather (nessun dato sensibile).
app.get('/stato', (req, res) => {
  res.json({
    database: mongoose.connection.readyState === 1 ? 'connesso' : 'non connesso',
    meteo: config.chiaveOpenWeather ? 'configurato' : 'non configurato',
    scrittura: config.passwordScrittura ? 'protetta da password' : 'disattivata',
    openWeather: servizioMeteo.statistiche(),
  });
});

app.use('/beaches', creaRouterSpiagge({ servizioMeteo, richiediPassword }));

app.use((req, res) => {
  res.status(404).json({ codice: 'NON_TROVATO', errore: 'Percorso non trovato.' });
});

// Gestore centrale degli errori: al client solo un messaggio generico, nei log solo nome e codice.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ codice: 'JSON_NON_VALIDO', errore: 'Il corpo della richiesta non è JSON valido.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ codice: 'RICHIESTA_TROPPO_GRANDE', errore: 'Richiesta troppo grande.' });
  }
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ codice: 'DATI_NON_VALIDI', errore: 'Dati non validi.' });
  }
  console.error(`[errore] ${req.method} ${req.path}: ${err.name || 'Error'}${err.code ? ` (${err.code})` : ''}`);
  res.status(500).json({ codice: 'ERRORE_INTERNO', errore: 'Errore interno del server.' });
});

for (const avviso of avvisiConfigurazione()) console.warn(`[config] ${avviso}`);

// Connessione a MongoDB: nei log mai la stringa di connessione né il messaggio completo
// (alcuni driver vi includono host o parametri).
if (config.mongoUri) {
  mongoose
    .connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 })
    .then(() => console.log('MongoDB connesso'))
    .catch((err) => {
      console.error(
        `[MongoDB] connessione non riuscita: ${err.name}${err.code ? ` (${err.code})` : ''}. ` +
          'Controlla DB_MONGO nel file .env e l\'accesso di rete al cluster.'
      );
    });
}
mongoose.connection.on('error', (err) => {
  console.error(`[MongoDB] errore di connessione: ${err.name}${err.code ? ` (${err.code})` : ''}`);
});

app.listen(config.porta, () => {
  console.log(`Server in ascolto sulla porta ${config.porta} (${config.produzione ? 'produzione' : 'sviluppo'})`);
  console.log(`CORS consentito per: ${config.originiConsentite.join(', ') || 'nessuna origine'}`);
});
