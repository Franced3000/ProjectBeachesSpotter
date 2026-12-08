// Test delle rotte del backend su un MongoDB in memoria, con un meteo finto.
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const Beach = require('../models/beach');
const { ErroreMeteo } = require('../services/meteo');
const { avviaDatabase, fermaDatabase, avviaApp, PASSWORD } = require('./aiuto/ambiente');

const SPIAGGIA = { name: 'Mazzeo', location: 'Taormina', latitude: 37.8735, longitude: 15.303 };
const ID_INESISTENTE = '0123456789abcdef01234567';

let app;

before(async () => {
  await avviaDatabase();
  app = await avviaApp();
});
after(async () => {
  await app.chiudi();
  await fermaDatabase();
});
beforeEach(async () => {
  await Beach.deleteMany({});
  app.meteo.chiamate.length = 0;
});

const crea = (dati = SPIAGGIA) => Beach.create(dati);

describe('elenco delle spiagge', () => {
  test('ordinate per nome, solo i campi pubblici, nessuna chiamata al meteo', async () => {
    await crea({ ...SPIAGGIA, name: 'Zeta' });
    await crea({ ...SPIAGGIA, name: 'Alfa', bandiera_blu: true, bandiera_blu_anno: 2026 });
    const { status, corpo } = await app.richiesta('GET', '/beaches');
    assert.equal(status, 200);
    assert.deepEqual(corpo.map((b) => b.name), ['Alfa', 'Zeta']);
    assert.deepEqual(Object.keys(corpo[0]).sort(), ['_id', 'bandiera_blu', 'bandiera_blu_anno', 'latitude', 'location', 'longitude', 'name']);
    assert.equal(corpo[0].bandiera_blu_anno, 2026);
    assert.equal(app.meteo.chiamate.length, 0);
  });
});

describe('aggiunta (POST /beaches)', () => {
  test('con la password giusta: 201, testi ripuliti, Bandiera Blu falsa e senza anno', async () => {
    const { status, corpo } = await app.richiesta('POST', '/beaches', {
      password: PASSWORD,
      corpo: { ...SPIAGGIA, name: '  Mazzeo   Beach ', location: 'Taormina' },
    });
    assert.equal(status, 201);
    assert.equal(corpo.name, 'Mazzeo Beach');
    assert.equal(corpo.bandiera_blu, false);
    assert.equal(corpo.bandiera_blu_anno, null);
    assert.equal(corpo.__v, undefined);
    assert.equal(await Beach.countDocuments(), 1);
  });

  test('senza password o con quella sbagliata: 401 e niente nel database', async () => {
    for (const password of [undefined, 'sbagliata', '']) {
      const { status, corpo } = await app.richiesta('POST', '/beaches', { password, corpo: SPIAGGIA });
      assert.equal(status, 401, `password ${JSON.stringify(password)}`);
      assert.equal(corpo.codice, 'PASSWORD_ERRATA');
    }
    const altroSchema = await app.richiesta('POST', '/beaches', {
      corpo: SPIAGGIA,
      intestazioni: { Authorization: `Basic ${PASSWORD}` },
    });
    assert.equal(altroSchema.status, 401);
    assert.equal(await Beach.countDocuments(), 0);
  });

  test('dati non validi: 400 con un messaggio per ogni campo', async () => {
    const casi = [
      [{ location: 'X', latitude: 1, longitude: 1 }, /Campo obbligatorio mancante: name/],
      [{ ...SPIAGGIA, latitude: 95 }, /Latitudine: deve essere compresa tra -90 e 90/],
      [{ ...SPIAGGIA, longitude: '15' }, /Longitudine: deve essere un numero/],
      [{ ...SPIAGGIA, name: '' }, /Nome della spiaggia: non può essere vuoto/],
      [{ ...SPIAGGIA, name: 'x'.repeat(101) }, /al massimo 100 caratteri/],
      [{ ...SPIAGGIA, name: '<script>' }, /caratteri non ammessi/],
      [{ ...SPIAGGIA, bandiera_blu: 'sì' }, /Bandiera blu: deve essere vero o falso/],
      [{ ...SPIAGGIA, bandiera_blu_anno: 2026 }, /Campi non riconosciuti: bandiera_blu_anno/], // l'anno lo mette solo lo script
      [{ ...SPIAGGIA, _id: ID_INESISTENTE }, /Campi non riconosciuti: _id/],
    ];
    for (const [corpo, atteso] of casi) {
      const r = await app.richiesta('POST', '/beaches', { password: PASSWORD, corpo });
      assert.equal(r.status, 400, JSON.stringify(corpo));
      assert.equal(r.corpo.codice, 'DATI_NON_VALIDI');
      assert.match(r.corpo.dettagli.join(' '), atteso);
    }
    assert.equal(await Beach.countDocuments(), 0);
  });

  test('operatori di MongoDB al posto dei valori: rifiutati', async () => {
    const r = await app.richiesta('POST', '/beaches', { password: PASSWORD, corpo: { ...SPIAGGIA, name: { $gt: '' } } });
    assert.equal(r.status, 400);
    assert.equal(await Beach.countDocuments(), 0);
  });

  test('JSON rovinato (400), corpo troppo grande (413), corpo non oggetto (400)', async () => {
    const rovinato = await app.richiesta('POST', '/beaches', { password: PASSWORD, grezzo: '{"name": ' });
    assert.equal(rovinato.status, 400);
    assert.equal(rovinato.corpo.codice, 'JSON_NON_VALIDO');

    const grande = await app.richiesta('POST', '/beaches', { password: PASSWORD, corpo: { ...SPIAGGIA, extra: 'x'.repeat(11 * 1024) } });
    assert.equal(grande.status, 413);
    assert.equal(grande.corpo.codice, 'RICHIESTA_TROPPO_GRANDE');

    const lista = await app.richiesta('POST', '/beaches', { password: PASSWORD, corpo: [SPIAGGIA] });
    assert.equal(lista.status, 400);
  });
});

describe('modifica (PATCH /beaches/:id)', () => {
  test('cambia solo i campi inviati', async () => {
    const b = await crea();
    const r = await app.richiesta('PATCH', `/beaches/${b._id}`, { password: PASSWORD, corpo: { name: 'Mazzeo Nord' } });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.name, 'Mazzeo Nord');
    assert.equal(r.corpo.location, 'Taormina');
    assert.equal((await Beach.findById(b._id)).name, 'Mazzeo Nord');
  });

  test("togliendo la Bandiera Blu si azzera anche l'anno; rimettendola a mano resta senza anno", async () => {
    const b = await crea({ ...SPIAGGIA, bandiera_blu: true, bandiera_blu_anno: 2026 });
    const tolta = await app.richiesta('PATCH', `/beaches/${b._id}`, { password: PASSWORD, corpo: { bandiera_blu: false } });
    assert.equal(tolta.corpo.bandiera_blu, false);
    assert.equal(tolta.corpo.bandiera_blu_anno, null);
    const rimessa = await app.richiesta('PATCH', `/beaches/${b._id}`, { password: PASSWORD, corpo: { bandiera_blu: true } });
    assert.equal(rimessa.corpo.bandiera_blu, true);
    assert.equal(rimessa.corpo.bandiera_blu_anno, null);
  });

  test("cambiando solo il nome l'anno della Bandiera Blu resta", async () => {
    const b = await crea({ ...SPIAGGIA, bandiera_blu: true, bandiera_blu_anno: 2026 });
    const r = await app.richiesta('PATCH', `/beaches/${b._id}`, { password: PASSWORD, corpo: { name: 'Mazzeo Sud' } });
    assert.equal(r.corpo.bandiera_blu_anno, 2026);
  });

  test('senza password 401, id non valido 400, spiaggia inesistente 404, corpo vuoto 400', async () => {
    const b = await crea();
    assert.equal((await app.richiesta('PATCH', `/beaches/${b._id}`, { corpo: { name: 'X' } })).status, 401);
    assert.equal((await app.richiesta('PATCH', '/beaches/non-un-id', { password: PASSWORD, corpo: { name: 'X' } })).status, 400);
    const inesistente = await app.richiesta('PATCH', `/beaches/${ID_INESISTENTE}`, { password: PASSWORD, corpo: { name: 'X' } });
    assert.equal(inesistente.status, 404);
    assert.equal(inesistente.corpo.codice, 'SPIAGGIA_NON_TROVATA');
    const vuoto = await app.richiesta('PATCH', `/beaches/${b._id}`, { password: PASSWORD, corpo: {} });
    assert.equal(vuoto.status, 400);
    assert.match(vuoto.corpo.dettagli.join(' '), /Nessun campo da modificare/);
    assert.equal((await Beach.findById(b._id)).name, 'Mazzeo');
  });
});

describe('rimozione (DELETE /beaches/:id)', () => {
  test('con la password: 204 e la spiaggia non c’è più; di nuovo: 404', async () => {
    const b = await crea();
    assert.equal((await app.richiesta('DELETE', `/beaches/${b._id}`, { password: PASSWORD })).status, 204);
    assert.equal(await Beach.countDocuments(), 0);
    assert.equal((await app.richiesta('DELETE', `/beaches/${b._id}`, { password: PASSWORD })).status, 404);
  });

  test('senza password o con quella sbagliata: 401 e la spiaggia resta', async () => {
    const b = await crea();
    assert.equal((await app.richiesta('DELETE', `/beaches/${b._id}`)).status, 401);
    assert.equal((await app.richiesta('DELETE', `/beaches/${b._id}`, { password: 'quasi-la-password' })).status, 401);
    assert.equal(await Beach.countDocuments(), 1);
  });

  test('id con operatori o non valido: 400', async () => {
    assert.equal((await app.richiesta('DELETE', '/beaches/%7B%22%24ne%22%3Anull%7D', { password: PASSWORD })).status, 400);
    assert.equal((await app.richiesta('DELETE', '/beaches/123', { password: PASSWORD })).status, 400);
  });
});

describe('meteo', () => {
  test('GET /beaches/meteo: un risultato per spiaggia, gli errori del meteo per singola spiaggia', async () => {
    const buona = await crea();
    const guasta = await crea({ ...SPIAGGIA, name: 'Guasta', latitude: 10, longitude: 10 });
    const salvata = app.meteo.risposta;
    app.meteo.risposta = async (lat) => {
      if (lat === 10) throw new ErroreMeteo('METEO_NON_DISPONIBILE', 502, 'Il servizio meteo al momento non risponde.');
      return { origine: 'cache', aggiornatoIl: '2026-12-08T10:00:00.000Z', meteo: { codice: 800 } };
    };
    try {
      const { status, corpo } = await app.richiesta('GET', '/beaches/meteo');
      assert.equal(status, 200);
      const perId = Object.fromEntries(corpo.risultati.map((r) => [r.spiaggiaId, r]));
      assert.equal(perId[String(buona._id)].meteo.codice, 800);
      assert.equal(perId[String(guasta._id)].codice, 'METEO_NON_DISPONIBILE');
      assert.equal(app.meteo.chiamate.filter(([tipo]) => tipo === 'meteo').length, 2);
    } finally {
      app.meteo.risposta = salvata;
    }
  });

  test('GET /beaches/:id/meteo e /previsioni: usa le coordinate della spiaggia', async () => {
    const b = await crea();
    const meteo = await app.richiesta('GET', `/beaches/${b._id}/meteo`);
    assert.equal(meteo.status, 200);
    assert.equal(meteo.corpo.spiaggiaId, String(b._id));
    const previsioni = await app.richiesta('GET', `/beaches/${b._id}/previsioni`);
    assert.equal(previsioni.status, 200);
    assert.equal(previsioni.corpo.previsioni.fusoOrarioSec, 3600);
    assert.deepEqual(app.meteo.chiamate, [
      ['meteo', 37.8735, 15.303],
      ['previsioni', 37.8735, 15.303],
    ]);
  });

  test("un errore del meteo diventa lo stato HTTP giusto, con un messaggio per l'utente", async () => {
    const b = await crea();
    const salvata = app.meteo.risposta;
    app.meteo.risposta = async () => {
      throw new ErroreMeteo('METEO_LIMITE_RAGGIUNTO', 503, 'Raggiunto il limite di richieste al servizio meteo.');
    };
    try {
      const r = await app.richiesta('GET', `/beaches/${b._id}/meteo`);
      assert.equal(r.status, 503);
      assert.deepEqual(r.corpo, { codice: 'METEO_LIMITE_RAGGIUNTO', errore: 'Raggiunto il limite di richieste al servizio meteo.' });
    } finally {
      app.meteo.risposta = salvata;
    }
  });

  test('spiaggia inesistente 404, id non valido 400: nessuna chiamata al meteo', async () => {
    assert.equal((await app.richiesta('GET', `/beaches/${ID_INESISTENTE}/meteo`)).status, 404);
    assert.equal((await app.richiesta('GET', '/beaches/xyz/previsioni')).status, 400);
    assert.equal(app.meteo.chiamate.length, 0);
  });

  test('un errore imprevisto: 500 con un messaggio generico, senza dettagli interni', async () => {
    const b = await crea();
    const salvata = app.meteo.risposta;
    app.meteo.risposta = async () => {
      throw new Error('dettaglio interno segreto: mongodb://utente:pw@host');
    };
    const erroreOriginale = console.error;
    const log = [];
    console.error = (...a) => log.push(a.join(' '));
    try {
      const r = await app.richiesta('GET', `/beaches/${b._id}/meteo`);
      assert.equal(r.status, 500);
      assert.deepEqual(r.corpo, { codice: 'ERRORE_INTERNO', errore: 'Errore interno del server.' });
      assert.doesNotMatch(log.join('\n'), /segreto|mongodb:\/\//); // nemmeno nei log
    } finally {
      console.error = erroreOriginale;
      app.meteo.risposta = salvata;
    }
  });
});

describe('sicurezza generale', () => {
  test('intestazioni di helmet, niente X-Powered-By, percorso sconosciuto 404 in JSON', async () => {
    const r = await app.richiesta('GET', '/non-esiste');
    assert.equal(r.status, 404);
    assert.equal(r.corpo.codice, 'NON_TROVATO');
    assert.equal(r.intestazioni.get('x-powered-by'), null);
    assert.equal(r.intestazioni.get('x-content-type-options'), 'nosniff');
    assert.ok(r.intestazioni.get('content-security-policy'));
  });

  test('CORS: risponde solo al frontend autorizzato', async () => {
    const ok = await app.richiesta('GET', '/beaches', { intestazioni: { Origin: 'http://localhost:5173' } });
    assert.equal(ok.intestazioni.get('access-control-allow-origin'), 'http://localhost:5173');
    const altro = await app.richiesta('GET', '/beaches', { intestazioni: { Origin: 'https://sito-sconosciuto.example' } });
    assert.equal(altro.intestazioni.get('access-control-allow-origin'), null);
  });

  test('/stato non mostra chiavi né password', async () => {
    const r = await app.richiesta('GET', '/stato');
    assert.equal(r.status, 200);
    assert.equal(r.corpo.database, 'connesso');
    assert.equal(r.corpo.scrittura, 'protetta da password');
    assert.doesNotMatch(JSON.stringify(r.corpo), new RegExp(PASSWORD));
  });
});

describe('configurazioni e limiti', () => {
  test('/salute risponde subito, anche oltre il limite generale', async () => {
    const limitata = await avviaApp({ massimiLimiti: { generale: 1 } });
    try {
      assert.equal((await limitata.richiesta('GET', '/beaches')).status, 200);
      assert.equal((await limitata.richiesta('GET', '/beaches')).status, 429);
      const salute = await limitata.richiesta('GET', '/salute');
      assert.equal(salute.status, 200);
      assert.deepEqual(salute.corpo, { ok: true });
    } finally {
      await limitata.chiudi();
    }
  });

  test("senza TRUST_PROXY un X-Forwarded-For inventato non cambia l'IP visto dal backend", async () => {
    const r = await app.richiesta('GET', '/ip', { intestazioni: { 'X-Forwarded-For': '203.0.113.9' } });
    assert.equal(r.corpo.ip, '127.0.0.1');
    assert.equal(r.corpo.proxyFidati, 0);
    assert.equal(r.corpo.indirizziInoltrati, 1);
    assert.equal(r.intestazioni.get('cache-control'), 'no-store');
  });

  test("con TRUST_PROXY=1 conta l'ultimo indirizzo aggiunto dal proxy, non quelli inventati dal client", async () => {
    const dietroProxy = await avviaApp({ trustProxy: 1, massimiLimiti: { scrittura: 2 } });
    try {
      // Il client inventa il primo indirizzo, il proxy aggiunge in fondo quello vero.
      const ip = (inventato) => ({ 'X-Forwarded-For': `${inventato}, 198.51.100.7` });
      assert.equal((await dietroProxy.richiesta('GET', '/ip', { intestazioni: ip('203.0.113.1') })).corpo.ip, '198.51.100.7');
      // Cambiare l'indirizzo inventato a ogni tentativo non aggira il limite.
      for (let i = 0; i < 2; i++) {
        const r = await dietroProxy.richiesta('DELETE', `/beaches/${ID_INESISTENTE}`, { password: 'x', intestazioni: ip(`203.0.113.${i + 10}`) });
        assert.equal(r.status, 401);
      }
      const bloccata = await dietroProxy.richiesta('DELETE', `/beaches/${ID_INESISTENTE}`, { password: 'x', intestazioni: ip('203.0.113.99') });
      assert.equal(bloccata.status, 429);
      // Un altro visitatore vero (altro indirizzo aggiunto dal proxy) non è bloccato.
      const altro = await dietroProxy.richiesta('DELETE', `/beaches/${ID_INESISTENTE}`, { password: 'x', intestazioni: { 'X-Forwarded-For': '198.51.100.8' } });
      assert.equal(altro.status, 401);
    } finally {
      await dietroProxy.chiudi();
    }
  });

  test('senza WRITE_PASSWORD le modifiche sono disattivate (503), la lettura funziona', async () => {
    const senza = await avviaApp({ password: '' });
    try {
      const r = await senza.richiesta('POST', '/beaches', { password: 'qualsiasi', corpo: SPIAGGIA });
      assert.equal(r.status, 503);
      assert.equal(r.corpo.codice, 'SCRITTURA_DISATTIVATA');
      assert.equal((await senza.richiesta('GET', '/beaches')).status, 200);
    } finally {
      await senza.chiudi();
    }
  });

  test('troppi tentativi di scrittura (anche con password sbagliata): 429', async () => {
    const limitata = await avviaApp({ massimiLimiti: { scrittura: 3 } });
    try {
      for (let i = 0; i < 3; i++) {
        assert.equal((await limitata.richiesta('DELETE', `/beaches/${ID_INESISTENTE}`, { password: 'tentativo' + i })).status, 401);
      }
      const bloccata = await limitata.richiesta('DELETE', `/beaches/${ID_INESISTENTE}`, { password: PASSWORD });
      assert.equal(bloccata.status, 429);
      assert.equal(bloccata.corpo.codice, 'TROPPE_RICHIESTE');
      assert.ok(bloccata.intestazioni.get('ratelimit'));
    } finally {
      await limitata.chiudi();
    }
  });

  test('troppe richieste di meteo: 429 prima di chiamare il servizio meteo', async () => {
    const b = await crea();
    const limitata = await avviaApp({ massimiLimiti: { meteo: 2 } });
    try {
      assert.equal((await limitata.richiesta('GET', `/beaches/${b._id}/meteo`)).status, 200);
      assert.equal((await limitata.richiesta('GET', '/beaches/meteo')).status, 200);
      assert.equal((await limitata.richiesta('GET', `/beaches/${b._id}/previsioni`)).status, 429);
      assert.equal(limitata.meteo.chiamate.length, 2);
      assert.equal((await limitata.richiesta('GET', '/beaches')).status, 200); // l'elenco non ha quel limite
    } finally {
      await limitata.chiudi();
    }
  });
});
