// Avvio del backend: configurazione dal .env, connessione a MongoDB e server in ascolto.
// L'app vera e propria è in app.js (così i test la possono costruire senza avviarla).
const mongoose = require('mongoose');
const { config, erroriConfigurazione, avvisiConfigurazione } = require('./config');
const { creaServizioMeteo } = require('./services/meteo');
const { creaApp } = require('./app');

// Configurazione sbagliata: meglio non partire che partire aperti a tutti o senza database.
const errori = erroriConfigurazione();
if (errori.length) {
  for (const errore of errori) console.error(`[config] ${errore}`);
  console.error("[config] Server non avviato: correggi le variabili d'ambiente.");
  process.exit(1);
}

const servizioMeteo = creaServizioMeteo({ chiave: config.chiaveOpenWeather });
const app = creaApp({ config, servizioMeteo });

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
