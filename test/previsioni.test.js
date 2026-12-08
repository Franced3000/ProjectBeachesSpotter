// Test delle previsioni con dati finti: nessuna chiamata reale a OpenWeather.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { creaServizioMeteo, trasformaPrevisioni } = require('../services/meteo');

const logMuto = { info() {}, warn() {} };
const sec = (iso) => Date.parse(iso) / 1000;

// Spiaggia in Italia d'inverno: fuso UTC+1 (3600 secondi).
const PREVISIONI = {
  city: { timezone: 3600 },
  list: [
    // 8 dicembre, 22:00 locali
    { dt: sec('2026-12-08T21:00:00Z'), main: { temp_min: 12, temp_max: 13 }, weather: [{ description: 'cielo sereno', icon: '01n' }], wind: { speed: 3, deg: 0 }, pop: 0 },
    // 9 dicembre, 00:00 locali (in UTC è ancora l'8: verifica l'uso del fuso orario)
    { dt: sec('2026-12-08T23:00:00Z'), main: { temp_min: 9.5, temp_max: 10 }, weather: [{ description: 'cielo sereno', icon: '01n' }], wind: { speed: 2, deg: 10 }, pop: 0 },
    // 9 dicembre, 10:00 locali
    { dt: sec('2026-12-09T09:00:00Z'), main: { temp_min: 14, temp_max: 15 }, weather: [{ description: 'nubi sparse', icon: '03d' }], wind: { speed: 6, deg: 90, gust: 9 }, pop: 0.2 },
    // 9 dicembre, 13:00 locali: il più vicino a mezzogiorno e il più ventoso
    { dt: sec('2026-12-09T12:00:00Z'), main: { temp_min: 16, temp_max: 17.5 }, weather: [{ id: 500, description: 'pioggia leggera', icon: '10d' }], wind: { speed: 8, deg: 180, gust: 12 }, pop: 0.65, rain: { '3h': 1.2 } },
    // 9 dicembre, 16:00 locali
    { dt: sec('2026-12-09T15:00:00Z'), main: { temp_min: 15, temp_max: 16 }, weather: [{ description: 'pioggia leggera', icon: '10d' }], wind: { speed: 4, deg: 200 }, pop: 0.3, rain: { '3h': 0.4 } },
  ],
};

test('le previsioni ogni 3 ore vengono riassunte per giorno locale', () => {
  const { giorni, fusoOrarioSec } = trasformaPrevisioni(PREVISIONI);
  assert.equal(fusoOrarioSec, 3600);
  assert.deepEqual(giorni.map((g) => g.data), ['2026-12-08', '2026-12-09']);

  const [primo, secondo] = giorni;
  assert.equal(primo.fasceOrarie, 1);
  assert.equal(primo.pioggiaMm, 0);

  assert.equal(secondo.fasceOrarie, 4);
  assert.equal(secondo.minima, 9.5);
  assert.equal(secondo.massima, 17.5);
  assert.equal(secondo.descrizione, 'pioggia leggera'); // fascia delle 13:00, la più vicina a mezzogiorno
  assert.equal(secondo.icona, '10d');
  assert.equal(secondo.codice, 500);
  assert.equal(secondo.probabilitaPioggia, 65);
  assert.equal(secondo.pioggiaMm, 1.6);
  assert.deepEqual(secondo.ventoMassimo, {
    velocitaKmh: 28.8,
    raffiche: 43.2, // raffica massima della giornata
    gradi: 180,
    direzione: 'S',
    beaufort: 4,
    descrizione: 'vento moderato',
  });
});

test('risposta vuota o incompleta: nessun errore', () => {
  assert.deepEqual(trasformaPrevisioni({}), { giorni: [], fusoOrarioSec: 0 });
  const { giorni } = trasformaPrevisioni({ list: [{ dt: sec('2026-12-09T12:00:00Z') }] });
  assert.equal(giorni.length, 1);
  assert.equal(giorni[0].minima, null);
  assert.equal(giorni[0].ventoMassimo, null);
  assert.equal(giorni[0].probabilitaPioggia, null);
});

function fetchPerTipo() {
  const f = async (url) => {
    const tipo = url.includes('/forecast?') ? 'previsioni' : 'attuale';
    f.chiamate[tipo] += 1;
    const corpo = tipo === 'previsioni' ? PREVISIONI : { weather: [{ description: 'sereno' }], main: { temp: 20 }, wind: { speed: 1 } };
    return { status: 200, ok: true, json: async () => corpo };
  };
  f.chiamate = { attuale: 0, previsioni: 0 };
  return f;
}

test('previsioni e meteo attuale hanno cache separate; previsioni valide 30 minuti', async () => {
  let t = Date.parse('2026-12-08T10:00:00Z');
  const ora = () => t;
  const fetchFn = fetchPerTipo();
  const meteo = creaServizioMeteo({ chiave: 'k', fetchFn, ora, log: logMuto });

  const attuale = await meteo.ottieniMeteo(37.5, 15.1);
  const prev = await meteo.ottieniPrevisioni(37.5, 15.1);
  assert.equal(attuale.meteo.descrizione, 'sereno');
  assert.equal(prev.previsioni.giorni.length, 2);
  assert.deepEqual(fetchFn.chiamate, { attuale: 1, previsioni: 1 });

  t += 20 * 60 * 1000; // 20 minuti: meteo attuale scaduto, previsioni ancora valide
  assert.equal((await meteo.ottieniPrevisioni(37.5, 15.1)).origine, 'cache');
  assert.equal((await meteo.ottieniMeteo(37.5, 15.1)).origine, 'openweather');
  assert.deepEqual(fetchFn.chiamate, { attuale: 2, previsioni: 1 });

  t += 11 * 60 * 1000; // 31 minuti: anche le previsioni vanno aggiornate
  assert.equal((await meteo.ottieniPrevisioni(37.5, 15.1)).origine, 'openweather');
  assert.deepEqual(fetchFn.chiamate, { attuale: 2, previsioni: 2 });
  assert.deepEqual(meteo.statistiche().chiamatePerTipo, { attuale: 2, previsioni: 2 });
});

test('richieste simultanee di previsioni: una sola chiamata', async () => {
  const fetchFn = fetchPerTipo();
  const meteo = creaServizioMeteo({ chiave: 'k', fetchFn, log: logMuto });
  await Promise.all(Array.from({ length: 5 }, () => meteo.ottieniPrevisioni(38.17, 12.73)));
  assert.equal(fetchFn.chiamate.previsioni, 1);
});

test('dopo un 429 sul meteo attuale anche le previsioni vanno in pausa', async () => {
  let status = 429;
  let chiamate = 0;
  const fetchFn = async () => {
    chiamate += 1;
    return { status, ok: status === 200, json: async () => PREVISIONI };
  };
  const meteo = creaServizioMeteo({ chiave: 'k', fetchFn, log: logMuto });
  await assert.rejects(meteo.ottieniMeteo(37.5, 15.1), { codice: 'METEO_LIMITE_RAGGIUNTO' });
  status = 200;
  await assert.rejects(meteo.ottieniPrevisioni(37.5, 15.1), { codice: 'METEO_LIMITE_RAGGIUNTO' });
  assert.equal(chiamate, 1);
});
