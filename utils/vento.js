// Classificazione del vento: scala Beaufort (in km/h) e direzione di provenienza.

// Limite superiore (km/h, escluso) di ogni grado Beaufort, con la descrizione italiana.
const SCALA_BEAUFORT = [
  { max: 1, grado: 0, descrizione: 'calma' },
  { max: 6, grado: 1, descrizione: 'bava di vento' },
  { max: 12, grado: 2, descrizione: 'brezza leggera' },
  { max: 20, grado: 3, descrizione: 'brezza tesa' },
  { max: 29, grado: 4, descrizione: 'vento moderato' },
  { max: 39, grado: 5, descrizione: 'vento teso' },
  { max: 50, grado: 6, descrizione: 'vento fresco' },
  { max: 62, grado: 7, descrizione: 'vento forte' },
  { max: 75, grado: 8, descrizione: 'burrasca moderata' },
  { max: 89, grado: 9, descrizione: 'burrasca forte' },
  { max: 103, grado: 10, descrizione: 'tempesta' },
  { max: 118, grado: 11, descrizione: 'fortunale' },
  { max: Infinity, grado: 12, descrizione: 'uragano' },
];

// Punti cardinali in italiano (O = ovest), 8 settori da 45°.
const DIREZIONI = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

function msInKmh(ms) {
  return Math.round(ms * 3.6 * 10) / 10;
}

function beaufort(kmh) {
  return SCALA_BEAUFORT.find((livello) => kmh < livello.max);
}

// Gradi meteorologici (da dove soffia il vento) -> punto cardinale.
function direzioneDaGradi(gradi) {
  if (typeof gradi !== 'number' || Number.isNaN(gradi)) return null;
  const normalizzati = ((gradi % 360) + 360) % 360;
  return DIREZIONI[Math.round(normalizzati / 45) % 8];
}

// Dati del vento di OpenWeather (m/s) -> oggetto pronto per il frontend.
function descriviVento({ speed, deg, gust } = {}) {
  if (typeof speed !== 'number') return null;
  const velocitaKmh = msInKmh(speed);
  const livello = beaufort(velocitaKmh);
  return {
    velocitaKmh,
    raffiche: typeof gust === 'number' ? msInKmh(gust) : null,
    gradi: typeof deg === 'number' ? deg : null,
    direzione: direzioneDaGradi(deg),
    beaufort: livello.grado,
    descrizione: livello.descrizione,
  };
}

module.exports = { descriviVento, direzioneDaGradi, beaufort, msInKmh };
