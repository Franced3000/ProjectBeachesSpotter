// Test della configurazione: FRONTEND_URL, TRUST_PROXY e controlli di produzione.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { creaConfig } = require('../config');

const PRODUZIONE = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://beach-spotter.vercel.app',
  DB_MONGO: 'mongodb+srv://finto',
  WRITE_PASSWORD: 'una-password-lunga-per-i-test',
  OPEN_WEATHER: 'finta',
  TRUST_PROXY: '1',
};

describe('configurazione', () => {
  test('produzione corretta: nessun errore, solo il dominio del frontend', () => {
    const { config, errori, avvisi } = creaConfig(PRODUZIONE);
    assert.deepEqual(errori, []);
    assert.deepEqual(avvisi, []);
    assert.deepEqual(config.originiConsentite, ['https://beach-spotter.vercel.app']);
    assert.equal(config.trustProxy, 1);
  });

  test('FRONTEND_URL: barra finale tolta, più domini separati da virgola', () => {
    const { config, errori } = creaConfig({ ...PRODUZIONE, FRONTEND_URL: 'https://a.vercel.app/, https://www.esempio.it' });
    assert.deepEqual(errori, []);
    assert.deepEqual(config.originiConsentite, ['https://a.vercel.app', 'https://www.esempio.it']);
  });

  test('FRONTEND_URL sbagliata in produzione: errore e nessuna origine consentita', () => {
    for (const [valore, atteso] of [
      ['', /FRONTEND_URL non impostata/],
      ['http://beach-spotter.vercel.app', /deve iniziare con https/],
      ['https://beach-spotter.vercel.app/app', /senza percorso/],
      ['*', /non è un indirizzo valido/],
      ['beach-spotter.vercel.app', /non è un indirizzo valido/],
    ]) {
      const { config, errori } = creaConfig({ ...PRODUZIONE, FRONTEND_URL: valore });
      assert.match(errori.join(' '), atteso, valore);
      assert.deepEqual(config.originiConsentite, [], valore);
    }
  });

  test('in sviluppo solo il dev server di Vite, FRONTEND_URL ignorata', () => {
    const { config, errori } = creaConfig({ FRONTEND_URL: 'https://altro.example' });
    assert.deepEqual(config.originiConsentite, ['http://localhost:5173']);
    assert.deepEqual(errori, []);
  });

  test('TRUST_PROXY: solo un intero da 1 a 5, mai "true"', () => {
    assert.equal(creaConfig({ ...PRODUZIONE, TRUST_PROXY: '2' }).config.trustProxy, 2);
    for (const valore of ['true', '0', '10', 'loopback', '1.5']) {
      const { config, errori } = creaConfig({ ...PRODUZIONE, TRUST_PROXY: valore });
      assert.equal(config.trustProxy, false, valore);
      assert.match(errori.join(' '), /TRUST_PROXY/, valore);
    }
    const senza = creaConfig({ ...PRODUZIONE, TRUST_PROXY: undefined, RENDER: 'true' });
    assert.equal(senza.config.trustProxy, false);
    assert.match(senza.avvisi.join(' '), /Su Render manca TRUST_PROXY/);
  });

  test('produzione: database obbligatorio e password di scrittura di almeno 16 caratteri', () => {
    assert.match(creaConfig({ ...PRODUZIONE, DB_MONGO: '' }).errori.join(' '), /DB_MONGO/);
    assert.match(creaConfig({ ...PRODUZIONE, WRITE_PASSWORD: 'corta-15-caratt' }).errori.join(' '), /almeno|più corta di 16/);
    // Senza password il server parte, ma con le modifiche disattivate.
    const senza = creaConfig({ ...PRODUZIONE, WRITE_PASSWORD: '' });
    assert.deepEqual(senza.errori, []);
    assert.match(senza.avvisi.join(' '), /disattivate/);
  });

  test('i messaggi non contengono mai i valori segreti', () => {
    const segreti = { ...PRODUZIONE, WRITE_PASSWORD: 'segretissima', DB_MONGO: '', OPEN_WEATHER: '', TRUST_PROXY: 'true' };
    const { errori, avvisi } = creaConfig(segreti);
    assert.doesNotMatch([...errori, ...avvisi].join(' '), /segretissima/);
  });
});
