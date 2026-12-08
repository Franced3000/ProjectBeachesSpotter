const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mappaConLimite } = require('../utils/concorrenza');

test('rispetta il limite di operazioni contemporanee e mantiene l\'ordine', async () => {
  let inCorso = 0;
  let massimo = 0;
  const risultati = await mappaConLimite([50, 10, 30, 5, 20, 1, 15], 3, async (ms, i) => {
    inCorso += 1;
    massimo = Math.max(massimo, inCorso);
    await new Promise((r) => setTimeout(r, ms));
    inCorso -= 1;
    return i * 10;
  });
  assert.equal(massimo, 3);
  assert.deepEqual(risultati, [0, 10, 20, 30, 40, 50, 60]);
});

test('elenco vuoto', async () => {
  assert.deepEqual(await mappaConLimite([], 4, async () => 1), []);
});
