// Importa le Bandiere Blu ufficiali di un anno nel database.
//
//   node scripts/importaBandiereBlu.js                 -> anteprima: mostra cosa cambierebbe, NON scrive
//   node scripts/importaBandiereBlu.js --scrivi        -> applica le modifiche
//   node scripts/importaBandiereBlu.js --file data/bandiere-blu-2027-sicilia.json [--scrivi]
//
// Non cancella mai spiagge: aggiunge quelle nuove, segna quelle già presenti e toglie il badge a
// quelle della regione che non sono più nell'elenco (vedi utils/bandiereBlu.js).
// Usa DB_MONGO dal file .env (il valore non viene mai stampato).
const path = require('node:path');
const fs = require('node:fs');
const mongoose = require('mongoose');
const { config } = require('../config');
const Beach = require('../models/beach');
const { pianificaImportazione } = require('../utils/bandiereBlu');

mongoose.set('strictQuery', true);

const argomenti = process.argv.slice(2);
const scrivi = argomenti.includes('--scrivi');
const iFile = argomenti.indexOf('--file');
const file = path.resolve(__dirname, '..', iFile >= 0 ? argomenti[iFile + 1] : 'data/bandiere-blu-2026-sicilia.json');

const descrivi = (s) => `${s.name} (${s.location})`;

function stampaPiano(piano) {
  console.log(`\nBandiere Blu ${piano.anno} - ${piano.regione}`);
  console.log(`\nDa aggiungere (${piano.nuove.length}):`);
  piano.nuove.forEach((s) => console.log(`  + ${descrivi(s)}  [${s.latitude}, ${s.longitude}]`));
  console.log(`\nGià presenti, da segnare Bandiera Blu ${piano.anno} (${piano.daSegnare.length}):`);
  piano.daSegnare.forEach(({ spiaggia }) => console.log(`  * ${descrivi(spiaggia)}`));
  console.log(`\nNon più nell'elenco: tolgo il badge, la spiaggia resta (${piano.daTogliere.length}):`);
  piano.daTogliere.forEach(({ spiaggia }) => console.log(`  - ${descrivi(spiaggia)}`));
  console.log(`\nGià a posto (${piano.giaAPosto.length}).`);
}

async function main() {
  if (!config.mongoUri) throw new Error('DB_MONGO non impostata nel file .env.');
  const elenco = JSON.parse(fs.readFileSync(file, 'utf8'));

  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  const esistenti = await Beach.find({}, 'name location bandiera_blu bandiera_blu_anno latitude longitude').lean();
  const piano = pianificaImportazione(esistenti, elenco);
  stampaPiano(piano);

  if (!scrivi) {
    console.log('\nSolo anteprima: nessuna modifica scritta. Per applicarle aggiungi --scrivi.');
    return;
  }

  if (piano.nuove.length) await Beach.insertMany(piano.nuove);
  for (const { spiaggia, modifiche } of [...piano.daSegnare, ...piano.daTogliere]) {
    await Beach.updateOne({ _id: spiaggia._id }, { $set: modifiche }, { runValidators: true });
  }
  console.log(
    `\nFatto: ${piano.nuove.length} aggiunte, ${piano.daSegnare.length} segnate, ${piano.daTogliere.length} senza più badge.`
  );
}

main()
  .catch((errore) => {
    // Solo il messaggio: niente stringa di connessione o altri dettagli interni.
    console.error(`Errore: ${errore.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
