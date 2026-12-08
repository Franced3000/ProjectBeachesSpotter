// Controllo della connessione a MongoDB prima della pubblicazione (Atlas aperto a 0.0.0.0/0).
// Legge DB_MONGO come il backend e stampa SOLO giudizi: mai password, utente o host.
//
//   node scripts/controllaDatabase.js            solo la password (nessuna connessione)
//   node scripts/controllaDatabase.js --ruoli    si collega e mostra i ruoli dell'utente
const mongoose = require('mongoose');
const { config } = require('../config');

const SEQUENZE = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const PAROLE_COMUNI = ['password', 'passw', 'admin', 'mongo', 'atlas', 'beach', 'spiagg', 'qwerty', 'cluster', 'test', 'ciao', 'amore'];
const RUOLI_TROPPO_AMPI = ['atlasAdmin', 'root', 'dbAdminAnyDatabase', 'readWriteAnyDatabase', 'userAdminAnyDatabase', 'clusterAdmin', 'dbOwner', 'userAdmin'];

function fasciaLunghezza(n) {
  if (n < 12) return 'meno di 12 caratteri';
  if (n < 16) return '12–15 caratteri';
  if (n < 20) return '16–19 caratteri';
  if (n < 32) return '20–31 caratteri';
  return '32 caratteri o più';
}

function valutaPassword(password, utente) {
  const tipi = {
    minuscole: /[a-z]/.test(password),
    maiuscole: /[A-Z]/.test(password),
    cifre: /[0-9]/.test(password),
    simboli: /[^a-zA-Z0-9]/.test(password),
  };
  const alfabeto = (tipi.minuscole ? 26 : 0) + (tipi.maiuscole ? 26 : 0) + (tipi.cifre ? 10 : 0) + (tipi.simboli ? 32 : 0);
  const bit = Math.round(password.length * Math.log2(Math.max(alfabeto, 2)));
  const minuscola = password.toLowerCase();
  const problemi = [];
  if (utente && minuscola.includes(utente.toLowerCase())) problemi.push('contiene il nome utente');
  if (PAROLE_COMUNI.some((p) => minuscola.includes(p))) problemi.push('contiene una parola comune');
  for (const s of SEQUENZE) {
    for (let i = 0; i + 4 <= s.length; i++) if (minuscola.includes(s.slice(i, i + 4))) problemi.push('contiene una sequenza (es. 1234, abcd, qwer)');
  }
  if (/(.)\1\1/.test(password)) problemi.push('ripete lo stesso carattere 3 volte di fila');
  if (new Set(password).size < password.length / 2) problemi.push('pochi caratteri diversi');
  return { lunghezza: fasciaLunghezza(password.length), tipi, bit, problemi: [...new Set(problemi)] };
}

async function mostraRuoli() {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  try {
    const stato = await mongoose.connection.db.admin().command({ connectionStatus: 1 });
    const ruoli = (stato.authInfo && stato.authInfo.authenticatedUserRoles) || [];
    console.log(`Ruoli dell'utente: ${ruoli.map((r) => `${r.role} su "${r.db}"`).join(', ') || 'nessuno'}`);
    const ampi = ruoli.filter((r) => RUOLI_TROPPO_AMPI.includes(r.role));
    if (ampi.length) {
      console.log(`  ✖ Ruolo troppo ampio (${ampi.map((r) => r.role).join(', ')}): crea un utente solo per l'app con "readWrite" sul solo database delle spiagge.`);
    } else {
      console.log('  ✓ Nessun ruolo da amministratore.');
    }
    console.log(`Database usato dall'app: "${mongoose.connection.db.databaseName}"`);
  } finally {
    await mongoose.disconnect();
  }
}

async function principale() {
  if (!config.mongoUri) {
    console.log('DB_MONGO non è impostata.');
    process.exitCode = 1;
    return;
  }
  let url;
  try {
    url = new URL(config.mongoUri);
  } catch {
    console.log('DB_MONGO non è un indirizzo leggibile (controlla che i caratteri speciali della password siano codificati, es. @ -> %40).');
    process.exitCode = 1;
    return;
  }
  const password = decodeURIComponent(url.password || '');
  const utente = decodeURIComponent(url.username || '');

  console.log(`Schema: ${url.protocol === 'mongodb+srv:' ? 'mongodb+srv (Atlas, TLS attivo) ✓' : `${url.protocol.replace(':', '')}: controlla che TLS sia attivo (tls=true)`}`);
  if (!password) {
    console.log('✖ Nella stringa di connessione non c\'è una password.');
    process.exitCode = 1;
    return;
  }
  const v = valutaPassword(password, utente);
  const tipi = Object.entries(v.tipi).map(([nome, c]) => `${c ? '✓' : '✗'} ${nome}`).join('  ');
  console.log(`Password: ${v.lunghezza}, circa ${v.bit} bit`);
  console.log(`  ${tipi}`);
  for (const p of v.problemi) console.log(`  ✖ ${p}`);
  const robusta = v.bit >= 80 && v.problemi.length === 0;
  console.log(robusta
    ? '  ✓ Robusta: adatta a un cluster raggiungibile da 0.0.0.0/0.'
    : '  ✖ Non abbastanza robusta per 0.0.0.0/0: su Atlas usa "Autogenerate Secure Password" (almeno 20 caratteri casuali).');
  if (!robusta) process.exitCode = 1;

  if (process.argv.includes('--ruoli')) await mostraRuoli();
}

if (require.main === module) {
  principale().catch((err) => {
    console.log(`Connessione non riuscita: ${err.name}${err.code ? ` (${err.code})` : ''}`);
    process.exitCode = 1;
  });
}

module.exports = { valutaPassword };
