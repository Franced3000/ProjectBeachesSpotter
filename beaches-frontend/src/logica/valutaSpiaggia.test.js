import { test, expect } from 'vitest';
import { valutaSpiaggia } from './valutaSpiaggia';
import { SOGLIE } from '../config/soglie';

const meteo = (over = {}) => ({
  codice: 800,
  temperatura: 27,
  vento: { beaufort: 2 },
  ...over,
});

test('verde: sereno, caldo e poco vento', () => {
  const s = valutaSpiaggia(meteo());
  expect(s.livello).toBe('ottima');
  expect(s.etichetta).toBe('Ottima per il mare');
  expect(s.simbolo).toBe('✓');
});

test('rosso: temporale, pioggia, pioviggine e neve', () => {
  expect(valutaSpiaggia(meteo({ codice: 211 })).motivi).toEqual(['Temporale']);
  expect(valutaSpiaggia(meteo({ codice: 500 })).motivi).toEqual(['Pioggia']);
  expect(valutaSpiaggia(meteo({ codice: 301 })).motivi).toEqual(['Pioviggine']);
  expect(valutaSpiaggia(meteo({ codice: 601 })).livello).toBe('sconsigliata');
  expect(valutaSpiaggia(meteo({ codice: 500 })).etichetta).toBe('Sconsigliata oggi');
});

test('rosso: vento OLTRE Beaufort 6, non a 6', () => {
  expect(valutaSpiaggia(meteo({ vento: { beaufort: 7 } })).livello).toBe('sconsigliata');
  expect(valutaSpiaggia(meteo({ vento: { beaufort: 7 } })).motivi).toEqual(['Vento molto forte (Beaufort 7)']);
  expect(valutaSpiaggia(meteo({ vento: { beaufort: 6 } })).livello).toBe('attenzione');
});

test('rosso: più motivi insieme', () => {
  expect(valutaSpiaggia(meteo({ codice: 502, vento: { beaufort: 8 } })).motivi).toEqual([
    'Pioggia',
    'Vento molto forte (Beaufort 8)',
  ]);
});

test('giallo: vento forte (Beaufort 5–6)', () => {
  const s = valutaSpiaggia(meteo({ vento: { beaufort: 5 } }));
  expect(s.livello).toBe('attenzione');
  expect(s.etichetta).toBe('Vento forte');
  expect(s.simbolo).toBe('!');
  expect(valutaSpiaggia(meteo({ vento: { beaufort: 4 } })).livello).toBe('ottima');
});

test('giallo: fresco sotto la soglia, ottima appena sopra', () => {
  expect(valutaSpiaggia(meteo({ temperatura: 21.9 })).etichetta).toBe('Fresco');
  expect(valutaSpiaggia(meteo({ temperatura: 22 })).livello).toBe('ottima');
});

test('giallo: vento forte e fresco insieme, etichetta = il primo motivo', () => {
  const s = valutaSpiaggia(meteo({ temperatura: 15, vento: { beaufort: 5 } }));
  expect(s.etichetta).toBe('Vento forte');
  expect(s.motivi).toEqual(['Vento forte', 'Fresco']);
});

test('grigio: meteo assente o senza dati utili', () => {
  expect(valutaSpiaggia(null).livello).toBe('sconosciuto');
  expect(valutaSpiaggia({ codice: 800 }).livello).toBe('sconosciuto');
  expect(valutaSpiaggia(null).simbolo).toBe('?');
});

test('nuvoloso e nebbia non bastano per il rosso', () => {
  expect(valutaSpiaggia(meteo({ codice: 804 })).livello).toBe('ottima');
  expect(valutaSpiaggia(meteo({ codice: 741 })).livello).toBe('ottima');
});

test('le soglie si possono cambiare', () => {
  const soglie = { ...SOGLIE, temperaturaFrescaSotto: 10, beaufortVentoForteDa: 3 };
  expect(valutaSpiaggia(meteo({ temperatura: 15 }), soglie).livello).toBe('ottima');
  expect(valutaSpiaggia(meteo({ vento: { beaufort: 3 } }), soglie).etichetta).toBe('Vento forte');
});
