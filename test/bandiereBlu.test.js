const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pianificaImportazione, validaElenco, normalizza } = require('../utils/bandiereBlu');

const elenco = (spiagge, extra = {}) => ({ anno: 2026, regione: 'Sicilia', spiagge, ...extra });
const voce = (name, location, lat = 37.5, lon = 14, altro = {}) => ({ name, location, latitude: lat, longitude: lon, ...altro });

test('normalizza ignora maiuscole, accenti e punteggiatura', () => {
  assert.equal(normalizza('  Alì  Terme '), 'ali terme');
  assert.equal(normalizza('Sampieri - Pisciotto'), 'sampieri pisciotto');
});

test('aggiunge le nuove, segna quelle già presenti e lascia stare nome e posizione', () => {
  const esistenti = [
    { _id: '1', name: 'Maganuco', location: 'Modica', bandiera_blu: false, bandiera_blu_anno: null, latitude: 36.7, longitude: 14.8 },
  ];
  const piano = pianificaImportazione(esistenti, elenco([voce('MAGANUCO', 'modica', 36.71, 14.81), voce('Mazzeo', 'Taormina', 37.87, 15.3)]));
  assert.equal(piano.daSegnare.length, 1);
  assert.equal(piano.daSegnare[0].spiaggia._id, '1');
  assert.deepEqual(piano.daSegnare[0].modifiche, { bandiera_blu: true, bandiera_blu_anno: 2026 }); // niente nome né coordinate
  assert.deepEqual(piano.nuove, [
    { name: 'Mazzeo', location: 'Taormina', latitude: 37.87, longitude: 15.3, bandiera_blu: true, bandiera_blu_anno: 2026 },
  ]);
  assert.equal(piano.daTogliere.length, 0);
});

test('riconosce una spiaggia già presente con un nome alternativo (alias)', () => {
  const esistenti = [{ _id: '7', name: 'Sampieri', location: 'Scicli', bandiera_blu: true, latitude: 36.72, longitude: 14.74 }];
  const piano = pianificaImportazione(esistenti, elenco([voce('Sampieri - Pisciotto', 'Scicli', 36.72, 14.74, { alias: ['Sampieri'] })]));
  assert.equal(piano.nuove.length, 0);
  assert.equal(piano.daSegnare.length, 1); // manca l'anno
});

test('stesso nome ma altra località: è una spiaggia diversa', () => {
  const esistenti = [{ _id: '1', name: 'Lungomare', location: 'Tusa', bandiera_blu: false, latitude: 38, longitude: 14.25 }];
  const piano = pianificaImportazione(esistenti, elenco([voce('Lungomare', 'Santa Teresa di Riva', 37.95, 15.37)]));
  assert.equal(piano.nuove.length, 1);
  assert.equal(piano.daSegnare.length, 0);
});

test('toglie il badge solo alle spiagge della regione non più nell’elenco, senza cancellarle', () => {
  const esistenti = [
    { _id: 'a', name: 'San Vito lo Capo', location: 'San Vito lo Capo', bandiera_blu: true, latitude: 38.18, longitude: 12.73 },
    { _id: 'b', name: 'Spiaggia dei Conigli', location: 'Lampedusa', bandiera_blu: true, latitude: 35.5, longitude: 12.54 },
    { _id: 'c', name: 'Sabaudia', location: 'Sabaudia', bandiera_blu: true, latitude: 41.3, longitude: 13.03 }, // Lazio
    { _id: 'd', name: 'Cala Rossa', location: 'Favignana', bandiera_blu: false, latitude: 37.92, longitude: 12.36 },
  ];
  const piano = pianificaImportazione(esistenti, elenco([voce('Mazzeo', 'Taormina', 37.87, 15.3)]));
  assert.deepEqual(piano.daTogliere.map((x) => x.spiaggia._id), ['a', 'b']);
  assert.deepEqual(piano.daTogliere[0].modifiche, { bandiera_blu: false, bandiera_blu_anno: null });
});

test('già a posto: nessuna modifica (si può rilanciare senza effetti)', () => {
  const esistenti = [{ _id: '1', name: 'Mazzeo', location: 'Taormina', bandiera_blu: true, bandiera_blu_anno: 2026, latitude: 37.87, longitude: 15.3 }];
  const piano = pianificaImportazione(esistenti, elenco([voce('Mazzeo', 'Taormina', 37.87, 15.3)]));
  assert.equal(piano.giaAPosto.length, 1);
  assert.equal(piano.nuove.length + piano.daSegnare.length + piano.daTogliere.length, 0);
});

test('un elenco con errori viene rifiutato prima di toccare il database', () => {
  assert.throws(() => validaElenco(elenco([])), /vuoto/);
  assert.throws(() => validaElenco(elenco([voce('Mazzeo', 'Taormina', 45, 9)])), /fuori dalla regione/);
  assert.throws(() => validaElenco(elenco([voce('Mazzeo', 'Taormina'), voce('mazzeo', 'TAORMINA')])), /doppione/);
  assert.throws(() => validaElenco(elenco([voce('', 'Taormina')])), /name non valido/);
  assert.throws(() => validaElenco(elenco([voce('Mazzeo', 'Taormina')], { anno: 'x' })), /anno/);
});

test('il file ufficiale 2026 della Sicilia è valido: 25 spiagge in 16 comuni', () => {
  const file = path.resolve(__dirname, '..', 'data', 'bandiere-blu-2026-sicilia.json');
  const dati = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.doesNotThrow(() => validaElenco(dati));
  assert.equal(dati.spiagge.length, 25);
  assert.equal(new Set(dati.spiagge.map((s) => s.location)).size, 16);
});
