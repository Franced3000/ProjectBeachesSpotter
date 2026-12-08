import { test, expect, vi } from 'vitest';
import { tempoTrascorso } from './tempo';
import { iconaMeteo } from './iconeMeteo';
import { creaPressioneLunga } from './pressioneLunga';

const ADESSO = Date.parse('2026-12-08T12:00:00Z');
const fa = (ms) => new Date(ADESSO - ms).toISOString();

test('tempo trascorso', () => {
  expect(tempoTrascorso(fa(20 * 1000), ADESSO)).toBe('adesso');
  expect(tempoTrascorso(fa(60 * 1000), ADESSO)).toBe('1 min fa');
  expect(tempoTrascorso(fa(42 * 60 * 1000), ADESSO)).toBe('42 min fa');
  expect(tempoTrascorso(fa(60 * 60 * 1000), ADESSO)).toBe('1 ora fa');
  expect(tempoTrascorso(fa(5 * 60 * 60 * 1000), ADESSO)).toBe('5 ore fa');
  expect(tempoTrascorso(fa(49 * 60 * 60 * 1000), ADESSO)).toBe('2 giorni fa');
  expect(tempoTrascorso('non è una data', ADESSO)).toBe('');
});

test('icona del meteo', () => {
  expect(iconaMeteo(800, '01d')).toBe('☀️');
  expect(iconaMeteo(800, '01n')).toBe('🌙');
  expect(iconaMeteo(211, '11d')).toBe('⛈️');
  expect(iconaMeteo(500, '10d')).toBe('🌧️');
  expect(iconaMeteo(804, '04d')).toBe('☁️');
  expect(iconaMeteo(undefined)).toBe('🌡️');
});

function prepara() {
  vi.useFakeTimers();
  const onPressione = vi.fn();
  const p = creaPressioneLunga({ durataMs: 500, tolleranzaPx: 10, onPressione });
  return { p, onPressione };
}

test('pressione lunga: scatta dopo 500 ms con il dito fermo', () => {
  const { p, onPressione } = prepara();
  p.giu({ id: 1, x: 100, y: 200, tipo: 'touch' });
  vi.advanceTimersByTime(499);
  expect(onPressione).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(onPressione).toHaveBeenCalledWith({ x: 100, y: 200 });
  expect(p.eAppenaScattata()).toBe(true);
  vi.useRealTimers();
});

test('pressione lunga: piccoli tremolii (entro 10 px) sono ammessi', () => {
  const { p, onPressione } = prepara();
  p.giu({ id: 1, x: 100, y: 200, tipo: 'touch' });
  p.sposta({ id: 1, x: 106, y: 205 });
  vi.advanceTimersByTime(500);
  expect(onPressione).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

test('pressione lunga: annullata se il dito si sposta (trascinamento della mappa)', () => {
  const { p, onPressione } = prepara();
  p.giu({ id: 1, x: 100, y: 200, tipo: 'touch' });
  p.sposta({ id: 1, x: 130, y: 200 });
  vi.advanceTimersByTime(1000);
  expect(onPressione).not.toHaveBeenCalled();
  vi.useRealTimers();
});

test('pressione lunga: annullata se il dito si alza prima, o con due dita (zoom)', () => {
  const { p, onPressione } = prepara();
  p.giu({ id: 1, x: 100, y: 200, tipo: 'touch' });
  vi.advanceTimersByTime(300);
  p.su({ id: 1 });
  vi.advanceTimersByTime(1000);
  expect(onPressione).not.toHaveBeenCalled();

  p.giu({ id: 2, x: 100, y: 200, tipo: 'touch' });
  p.giu({ id: 3, x: 180, y: 260, tipo: 'touch' });
  vi.advanceTimersByTime(1000);
  expect(onPressione).not.toHaveBeenCalled();
  expect(p.eAppenaScattata()).toBe(false);
  vi.useRealTimers();
});

test('pressione lunga: annullata quando la mappa si muove; ignorata col mouse', () => {
  const { p, onPressione } = prepara();
  p.giu({ id: 1, x: 100, y: 200, tipo: 'touch' });
  p.annulla();
  p.giu({ id: 5, x: 100, y: 200, tipo: 'mouse' });
  vi.advanceTimersByTime(1000);
  expect(onPressione).not.toHaveBeenCalled();
  vi.useRealTimers();
});
