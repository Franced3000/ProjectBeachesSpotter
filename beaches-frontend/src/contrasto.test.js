// Verifica il contrasto WCAG AA dei colori definiti in index.css (modalità chiara e scura).
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Letto da disco: in Vitest gli import di file .css (anche con ?raw) restituiscono una stringa vuota.
// I test partono dalla cartella beaches-frontend.
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

function variabili(blocco) {
  return Object.fromEntries([...blocco.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}

// I blocchi :root non contengono altre graffe: [^}]* li prende per intero (con qualsiasi tipo di a capo).
const chiaro = variabili(css.match(/:root\s*\{([^}]*)\}/)[1]);
const scuro = { ...chiaro, ...variabili(css.match(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/)[1]) };

function luminanza(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrasto(a, b) {
  const [l1, l2] = [luminanza(a), luminanza(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// [testo, sfondo, minimo]: 4.5 per il testo, 3 per elementi grafici (freccia, bordi dei pulsanti).
const COPPIE = [
  ['pagina-testo', 'pagina-sfondo', 4.5],
  ['card-testo', 'card-sfondo', 4.5],
  ['card-testo-secondario', 'card-sfondo', 4.5],
  ['card-testo', 'riquadro-sfondo', 4.5],
  ['card-testo-secondario', 'riquadro-sfondo', 4.5],
  ['accento-testo', 'accento-sfondo', 4.5],
  ['accento-sfondo', 'card-sfondo', 4.5], // link dell'attribuzione
  ['accento-sfondo', 'riquadro-sfondo', 3], // freccia del vento
  ['pericolo-testo', 'pericolo-sfondo', 4.5],
  ['errore-testo', 'card-sfondo', 4.5],
  ['avviso-testo', 'avviso-sfondo', 4.5],
  ['badge-blu-testo', 'badge-blu-sfondo', 4.5],
  ['stato-ottima-testo', 'stato-ottima-sfondo', 4.5],
  ['stato-attenzione-testo', 'stato-attenzione-sfondo', 4.5],
  ['stato-sconsigliata-testo', 'stato-sconsigliata-sfondo', 4.5],
  ['stato-sconosciuto-testo', 'stato-sconosciuto-sfondo', 4.5],
  ['stella', 'card-sfondo', 3], // stella dei preferiti
  ['stella', 'riquadro-sfondo', 3],
  ['stella', 'pagina-sfondo', 3], // nel pulsante in alto
  ['badge-blu-sfondo', 'card-sfondo', 4.5], // testo del filtro Bandiera Blu spento
  ['accento-testo', 'accento-sfondo', 4.5], // numero dei gruppi di marker
];

for (const [nome, tema] of [['chiara', chiaro], ['scura', scuro]]) {
  for (const [testo, sfondo, minimo] of COPPIE) {
    test(`modalità ${nome}: ${testo} su ${sfondo} ≥ ${minimo}:1`, () => {
      expect(tema[testo], `variabile --${testo} mancante`).toBeDefined();
      expect(tema[sfondo], `variabile --${sfondo} mancante`).toBeDefined();
      expect(contrasto(tema[testo], tema[sfondo])).toBeGreaterThanOrEqual(minimo);
    });
  }
}

test('nessuna dimensione del testo sotto i 14px nel CSS', () => {
  const piccole = [...css.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)]
    .map(([, n, u]) => (u === 'rem' ? Number(n) * 16 : Number(n)))
    .filter((px) => px < 14);
  expect(piccole).toEqual([]);
});
