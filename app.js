// Costruisce l'app Express senza avviarla: la usano index.js (server vero) e i test
// (con un database in memoria e un servizio meteo finto).
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const { creaRichiediPassword } = require('./middleware/password');
const { creaLimiti } = require('./middleware/limiti');
const { creaRouterSpiagge } = require('./routes/beaches');

// Protezione dalle injection nei filtri delle query (es. { "$ne": null }).
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

/**
 * @param {object} opzioni
 * @param {object} opzioni.config         vedi config.js (originiConsentite, passwordScrittura, chiaveOpenWeather, trustProxy)
 * @param {object} opzioni.servizioMeteo  vedi services/meteo.js (ottieniMeteo, ottieniPrevisioni, statistiche)
 * @param {object} [opzioni.limiti]       vedi middleware/limiti.js; di norma quelli predefiniti
 */
function creaApp({ config, servizioMeteo, limiti = creaLimiti() }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmet());

  // Controllo di salute per Render (Health Check Path): leggero, senza database né limiti.
  app.get('/salute', (req, res) => res.json({ ok: true }));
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
  app.use(limiti.generale);
  app.use(express.json({ limit: '10kb' }));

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

  // L'IP con cui il backend vede chi chiama (quello usato dal limite di richieste): serve per
  // verificare TRUST_PROXY dopo la pubblicazione. Mostra a ciascuno solo il proprio indirizzo.
  app.get('/ip', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      ip: req.ip,
      proxyFidati: config.trustProxy || 0,
      indirizziInoltrati: (req.get('x-forwarded-for') || '').split(',').filter((v) => v.trim()).length,
    });
  });

  app.use('/beaches', creaRouterSpiagge({ servizioMeteo, richiediPassword, limiti }));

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

  return app;
}

module.exports = { creaApp };
