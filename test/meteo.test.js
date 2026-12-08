// Test del servizio meteo con un fetch finto: nessuna chiamata reale a OpenWeather.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { creaServizioMeteo, chiaveZona } = require('../services/meteo');

const CHIAVE_FINTA = 'chiave-segreta-di-prova-123';
const logMuto = { info() {}, warn() {} };

const RISPOSTA_OK = {
  weather: [{ id: 800, description: 'cielo sereno', icon: '01d' }],
  main: { temp: 21.5, feels_like: 21, temp_min: 20, temp_max: 23, humidity: 60, pressure: 1016 },
  clouds: { all: 0 },
  wind: { speed: 5, deg: 225, gust: 8 },
  visibility: 10000,
  sys: { sunrise: 1765174200, sunset: 1765209600 },
  timezone: 3600,
  dt: 1765190000,
};

// fetch finto: conta le chiamate e risponde con lo status richiesto.
function fetchFinto({ status = 200, ritardoMs = 0 } = {}) {
  const f = async (url) => {
    f.chiamate += 1;
    f.ultimoUrl = url;
    if (ritardoMs) await new Promise((r) => setTimeout(r, ritardoMs));
    return { status: f.status, ok: f.status >= 200 && f.status < 300, json: async () => RISPOSTA_OK };
  };
  f.chiamate = 0;
  f.status = status;
  return f;
}

// Orologio controllabile.
function orologio(inizio = Date.parse('2026-12-08T10:00:00Z')) {
  let t = inizio;
  const ora = () => t;
  ora.avanza = (ms) => (t += ms);
  return ora;
}

test('la zona arrotonda le coordinate a 2 decimali', () => {
  assert.equal(chiaveZona(37.50123, 15.09876), '37.50,15.10');
  assert.equal(chiaveZona(37.504, 15.1), chiaveZona(37.4951, 15.0999));
});

test('la seconda richiesta per la stessa zona usa la cache e non chiama OpenWeather', async () => {
  const fetchFn = fetchFinto();
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn, log: logMuto });

  const prima = await meteo.ottieniMeteo(37.501, 15.099);
  const seconda = await meteo.ottieniMeteo(37.502, 15.101); // stessa zona arrotondata

  assert.equal(fetchFn.chiamate, 1);
  assert.equal(prima.origine, 'openweather');
  assert.equal(seconda.origine, 'cache');
  assert.equal(seconda.meteo.temperatura, 21.5);
  assert.equal(seconda.meteo.codice, 800);
  assert.equal(seconda.meteo.vento.direzione, 'SO');
  assert.equal(seconda.meteo.vento.velocitaKmh, 18);
  assert.equal(seconda.meteo.pressione, 1016);
  assert.equal(seconda.meteo.visibilitaKm, 10);
  assert.equal(seconda.meteo.alba, new Date(1765174200 * 1000).toISOString());
  assert.equal(seconda.meteo.tramonto, new Date(1765209600 * 1000).toISOString());
  assert.equal(seconda.meteo.fusoOrarioSec, 3600);
  assert.equal(meteo.statistiche().cacheUsata, 1);
});

test('dopo 10 minuti la cache scade e si richiama OpenWeather', async () => {
  const fetchFn = fetchFinto();
  const ora = orologio();
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn, ora, log: logMuto });

  await meteo.ottieniMeteo(37.5, 15.1);
  ora.avanza(9 * 60 * 1000);
  await meteo.ottieniMeteo(37.5, 15.1);
  assert.equal(fetchFn.chiamate, 1);

  ora.avanza(2 * 60 * 1000);
  const r = await meteo.ottieniMeteo(37.5, 15.1);
  assert.equal(fetchFn.chiamate, 2);
  assert.equal(r.origine, 'openweather');
});

test('richieste simultanee per la stessa zona fanno partire UNA sola chiamata', async () => {
  const fetchFn = fetchFinto({ ritardoMs: 50 });
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn, log: logMuto });

  const risultati = await Promise.all(Array.from({ length: 10 }, () => meteo.ottieniMeteo(38.17, 12.73)));

  assert.equal(fetchFn.chiamate, 1);
  assert.equal(risultati.length, 10);
  assert.ok(risultati.every((r) => r.meteo.descrizione === 'cielo sereno'));
  assert.equal(meteo.statistiche().richiesteUnite, 9);
});

test('401: errore chiaro, pausa delle chiamate e nessuna traccia della chiave', async () => {
  const fetchFn = fetchFinto({ status: 401 });
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn, log: logMuto });

  await assert.rejects(meteo.ottieniMeteo(37.5, 15.1), (err) => {
    assert.equal(err.codice, 'METEO_CHIAVE_NON_VALIDA');
    assert.ok(!JSON.stringify(err).includes(CHIAVE_FINTA));
    assert.ok(!String(err.message).includes(CHIAVE_FINTA));
    assert.ok(!String(err.stack).includes(CHIAVE_FINTA));
    return true;
  });
  // Durante la pausa non si chiama OpenWeather, nemmeno per altre zone.
  await assert.rejects(meteo.ottieniMeteo(40, 10), { codice: 'METEO_CHIAVE_NON_VALIDA' });
  assert.equal(fetchFn.chiamate, 1);
});

test('429 con dato in cache: restituisce il dato vecchio con un avviso', async () => {
  const fetchFn = fetchFinto();
  const ora = orologio();
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn, ora, log: logMuto });

  await meteo.ottieniMeteo(37.5, 15.1);
  ora.avanza(30 * 60 * 1000); // cache scaduta
  fetchFn.status = 429;

  const r = await meteo.ottieniMeteo(37.5, 15.1);
  assert.equal(r.origine, 'cache-vecchia');
  assert.match(r.avviso, /limite di richieste/);
  assert.equal(r.meteo.temperatura, 21.5);
  assert.equal(fetchFn.chiamate, 2);

  // In pausa dopo il 429: nessuna nuova chiamata per 1 minuto, si continua a servire il dato vecchio.
  const r2 = await meteo.ottieniMeteo(37.5, 15.1);
  assert.equal(r2.origine, 'cache-vecchia');
  assert.equal(fetchFn.chiamate, 2);

  ora.avanza(61 * 1000);
  fetchFn.status = 200;
  const r3 = await meteo.ottieniMeteo(37.5, 15.1);
  assert.equal(r3.origine, 'openweather');
  assert.equal(fetchFn.chiamate, 3);
});

test('429 senza dato in cache: errore METEO_LIMITE_RAGGIUNTO', async () => {
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn: fetchFinto({ status: 429 }), log: logMuto });
  await assert.rejects(meteo.ottieniMeteo(37.5, 15.1), { codice: 'METEO_LIMITE_RAGGIUNTO' });
});

test('errore di rete: messaggio generico, senza l\'URL con la chiave', async () => {
  const fetchFn = async (url) => {
    throw new Error(`fetch failed per ${url}`);
  };
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn, log: logMuto });
  await assert.rejects(meteo.ottieniMeteo(37.5, 15.1), (err) => {
    assert.equal(err.codice, 'METEO_NON_DISPONIBILE');
    assert.ok(!String(err.message).includes(CHIAVE_FINTA));
    assert.ok(!String(err.stack).includes(CHIAVE_FINTA));
    return true;
  });
});

test('i log del contatore non contengono la chiave', async () => {
  const righe = [];
  const log = { info: (r) => righe.push(r), warn: (r) => righe.push(r) };
  const meteo = creaServizioMeteo({ chiave: CHIAVE_FINTA, fetchFn: fetchFinto(), log });
  await meteo.ottieniMeteo(37.5, 15.1);
  assert.equal(righe.length, 1);
  assert.match(righe[0], /chiamata n\. 1 oggi/);
  assert.ok(!righe.join('\n').includes(CHIAVE_FINTA));
  assert.ok(!righe.join('\n').includes('appid'));
});

test('senza chiave configurata: errore METEO_NON_CONFIGURATO e nessuna chiamata', async () => {
  const fetchFn = fetchFinto();
  const meteo = creaServizioMeteo({ chiave: '', fetchFn, log: logMuto });
  await assert.rejects(meteo.ottieniMeteo(37.5, 15.1), { codice: 'METEO_NON_CONFIGURATO' });
  assert.equal(fetchFn.chiamate, 0);
});
