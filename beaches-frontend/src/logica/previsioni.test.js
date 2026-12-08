import { describe, test, expect } from 'vitest';
import {
  valutaGiorno,
  indiceGiornoMigliore,
  etichettaGiorno,
  oggiNelFuso,
  preparaPrevisioni,
  oraLocale,
} from './previsioni';

const vento = (beaufort) => ({ velocitaKmh: beaufort * 6, gradi: 180, direzione: 'S', beaufort, descrizione: '' });
const giorno = (data, extra = {}) => ({
  data,
  codice: 800,
  minima: 20,
  massima: 28,
  ventoMassimo: vento(2),
  probabilitaPioggia: 0,
  fasceOrarie: 8,
  ...extra,
});
const valutati = (giorni) => giorni.map((g) => ({ ...g, stato: valutaGiorno(g) }));

describe('valutaGiorno (stesse soglie dello stato attuale)', () => {
  test('sereno, caldo, poco vento: verde', () => {
    expect(valutaGiorno(giorno('2026-07-01')).livello).toBe('ottima');
  });
  test('usa la massima per "Fresco" e il vento più forte del giorno', () => {
    expect(valutaGiorno(giorno('2026-07-01', { massima: 19 })).etichetta).toBe('Fresco');
    expect(valutaGiorno(giorno('2026-07-01', { ventoMassimo: vento(5) })).etichetta).toBe('Vento forte');
    expect(valutaGiorno(giorno('2026-07-01', { ventoMassimo: vento(7) })).livello).toBe('sconsigliata');
  });
  test('pioggia o temporale: rosso', () => {
    expect(valutaGiorno(giorno('2026-07-01', { codice: 502 })).motivi).toEqual(['Pioggia']);
    expect(valutaGiorno(giorno('2026-07-01', { codice: 211 })).motivi).toEqual(['Temporale']);
  });
});

describe('indiceGiornoMigliore', () => {
  test('preferisce verde a giallo, e fra due verdi meno pioggia e meno vento', () => {
    const g = valutati([
      giorno('2026-07-01', { massima: 19 }), // giallo
      giorno('2026-07-02', { probabilitaPioggia: 30 }),
      giorno('2026-07-03', { probabilitaPioggia: 10, ventoMassimo: vento(3) }),
      giorno('2026-07-04', { probabilitaPioggia: 10, ventoMassimo: vento(1) }),
    ]);
    expect(indiceGiornoMigliore(g)).toBe(3);
  });
  test('a parità vince il giorno più caldo, poi il più vicino', () => {
    expect(indiceGiornoMigliore(valutati([giorno('a', { massima: 26 }), giorno('b', { massima: 29 })]))).toBe(1);
    expect(indiceGiornoMigliore(valutati([giorno('a'), giorno('b')]))).toBe(0);
  });
  test('se sono tutti gialli sceglie il meno peggio', () => {
    const g = valutati([
      giorno('a', { massima: 18, ventoMassimo: vento(5) }), // Vento forte · Fresco
      giorno('b', { massima: 18 }), // solo Fresco
    ]);
    expect(indiceGiornoMigliore(g)).toBe(1);
  });
  test('nessun giorno adatto se sono tutti rossi', () => {
    expect(indiceGiornoMigliore(valutati([giorno('a', { codice: 500 }), giorno('b', { codice: 201 })]))).toBe(-1);
  });
  test('esclude i giorni con pochi dati (meno di 12 ore)', () => {
    const g = valutati([giorno('a', { fasceOrarie: 2, massima: 30 }), giorno('b', { massima: 25 })]);
    expect(indiceGiornoMigliore(g)).toBe(1);
  });
});

describe('date in italiano', () => {
  test('Oggi, Domani e poi il giorno della settimana', () => {
    expect(etichettaGiorno('2026-12-08', '2026-12-08')).toEqual({ nome: 'Oggi', data: '8 dicembre', completa: 'martedì 8 dicembre' });
    expect(etichettaGiorno('2026-12-09', '2026-12-08').nome).toBe('Domani');
    expect(etichettaGiorno('2026-12-10', '2026-12-08').nome).toBe('Giovedì');
    expect(etichettaGiorno('2027-01-01', '2026-12-31')).toMatchObject({ nome: 'Domani', data: '1 gennaio' });
  });
  test('"oggi" nel fuso orario della spiaggia', () => {
    const ora = Date.parse('2026-12-08T23:30:00Z');
    expect(oggiNelFuso(0, ora)).toBe('2026-12-08');
    expect(oggiNelFuso(3600, ora)).toBe('2026-12-09'); // in Italia è già il 9
  });
  test('ora locale di alba e tramonto', () => {
    expect(oraLocale('2026-12-08T06:05:00Z', 3600)).toBe('07:05');
    expect(oraLocale(null)).toBe('');
  });
});

test('preparaPrevisioni: da oggi in poi, al massimo 5 giorni, con stato ed etichetta', () => {
  const ora = Date.parse('2026-12-08T10:00:00Z');
  const previsioni = {
    fusoOrarioSec: 3600,
    giorni: [
      giorno('2026-12-07'), // ieri: escluso
      giorno('2026-12-08', { fasceOrarie: 3 }),
      giorno('2026-12-09', { codice: 500 }),
      giorno('2026-12-10'),
      giorno('2026-12-11'),
      giorno('2026-12-12'),
      giorno('2026-12-13', { fasceOrarie: 2 }),
    ],
  };
  const { giorni, migliore } = preparaPrevisioni(previsioni, ora);
  expect(giorni.map((g) => g.data)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  expect(giorni[0]).toMatchObject({ parziale: true, etichetta: { nome: 'Oggi' } });
  expect(giorni[1].stato.livello).toBe('sconsigliata');
  expect(migliore).toBe(2); // il 10: oggi ha pochi dati, il 9 piove
  expect(preparaPrevisioni(null, ora)).toEqual({ giorni: [], migliore: -1 });
});
