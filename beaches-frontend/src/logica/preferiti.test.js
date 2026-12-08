import { renderHook, act } from '@testing-library/react';
import { test, expect, beforeEach } from 'vitest';
import { CHIAVE_PREFERITI, leggiPreferiti, salvaPreferiti, usePreferiti } from './preferiti';

beforeEach(() => localStorage.clear());

test('senza dati salvati non ci sono preferiti', () => {
  expect(leggiPreferiti()).toEqual([]);
});

test('salva e rilegge gli id', () => {
  salvaPreferiti(['a', 'b']);
  expect(JSON.parse(localStorage.getItem(CHIAVE_PREFERITI))).toEqual(['a', 'b']);
  expect(leggiPreferiti()).toEqual(['a', 'b']);
});

test('un dato rovinato non blocca la pagina', () => {
  localStorage.setItem(CHIAVE_PREFERITI, '{non è json');
  expect(leggiPreferiti()).toEqual([]);
  localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify({ a: 1 }));
  expect(leggiPreferiti()).toEqual([]);
  localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify(['a', 3, '', null, 'a', 'b']));
  expect(leggiPreferiti()).toEqual(['a', 'b']); // solo id validi, senza doppioni
});

test('la stellina aggiunge e toglie, e il browser lo ricorda', () => {
  const { result } = renderHook(() => usePreferiti());
  act(() => result.current.alterna('x'));
  act(() => result.current.alterna('y'));
  expect(result.current.preferiti).toEqual(['x', 'y']);
  expect(leggiPreferiti()).toEqual(['x', 'y']);

  act(() => result.current.alterna('x'));
  expect(result.current.preferiti).toEqual(['y']);
  expect(leggiPreferiti()).toEqual(['y']);
});

test('riaprendo la pagina i preferiti ci sono ancora', () => {
  salvaPreferiti(['x']);
  const { result } = renderHook(() => usePreferiti());
  expect(result.current.preferiti).toEqual(['x']);
});

test('togli e tieniSolo eliminano le spiagge che non esistono più', () => {
  salvaPreferiti(['x', 'y', 'z']);
  const { result } = renderHook(() => usePreferiti());
  act(() => result.current.togli('y'));
  expect(result.current.preferiti).toEqual(['x', 'z']);
  act(() => result.current.tieniSolo(['z', 'altra']));
  expect(result.current.preferiti).toEqual(['z']);
  expect(leggiPreferiti()).toEqual(['z']);
});

test("un cambio fatto in un'altra scheda del browser si vede subito", () => {
  const { result } = renderHook(() => usePreferiti());
  salvaPreferiti(['da-altra-scheda']);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: CHIAVE_PREFERITI })));
  expect(result.current.preferiti).toEqual(['da-altra-scheda']);
});
