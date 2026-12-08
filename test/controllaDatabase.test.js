// Test della valutazione della password del database (scripts/controllaDatabase.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { valutaPassword } = require('../scripts/controllaDatabase');

test('password casuale lunga: robusta, nessun problema', () => {
  const v = valutaPassword('kT9vQ2mXr7LpW4zN8bHc', 'beachapp');
  assert.ok(v.bit >= 80);
  assert.deepEqual(v.problemi, []);
  assert.equal(v.lunghezza, '20–31 caratteri');
});

test('password deboli: problemi riconosciuti', () => {
  assert.ok(valutaPassword('Password1234', 'u').problemi.length >= 2);
  assert.match(valutaPassword('beachappXq7', 'beachapp').problemi.join(), /nome utente/);
  assert.match(valutaPassword('aaaXk9Lm2Pq8', 'u').problemi.join(), /ripete/);
  assert.ok(valutaPassword('abc', 'u').bit < 80);
});
