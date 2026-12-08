const { test } = require('node:test');
const assert = require('node:assert/strict');
const { descriviVento, direzioneDaGradi, beaufort } = require('../utils/vento');

test('direzione del vento dai gradi', () => {
  assert.equal(direzioneDaGradi(0), 'N');
  assert.equal(direzioneDaGradi(22), 'N');
  assert.equal(direzioneDaGradi(23), 'NE');
  assert.equal(direzioneDaGradi(180), 'S');
  assert.equal(direzioneDaGradi(270), 'O');
  assert.equal(direzioneDaGradi(350), 'N');
  assert.equal(direzioneDaGradi(undefined), null);
});

test('scala Beaufort in km/h', () => {
  assert.equal(beaufort(0).grado, 0);
  assert.equal(beaufort(10).descrizione, 'brezza leggera');
  assert.equal(beaufort(25).grado, 4);
  assert.equal(beaufort(130).descrizione, 'uragano');
});

test('descrizione completa da m/s', () => {
  assert.deepEqual(descriviVento({ speed: 10, deg: 90, gust: 15 }), {
    velocitaKmh: 36,
    raffiche: 54,
    gradi: 90,
    direzione: 'E',
    beaufort: 5,
    descrizione: 'vento teso',
  });
  assert.equal(descriviVento({}), null);
});
