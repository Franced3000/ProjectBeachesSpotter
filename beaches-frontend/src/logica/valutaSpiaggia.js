// Calcola lo stato "spiaggia oggi" dal meteo attuale. Le soglie sono in src/config/soglie.js.
import { SOGLIE } from '../config/soglie';

export const LIVELLI = {
  ottima: { livello: 'ottima', etichetta: 'Ottima per il mare', simbolo: '✓' },
  attenzione: { livello: 'attenzione', etichetta: null, simbolo: '!' }, // etichetta = primo motivo
  sconsigliata: { livello: 'sconsigliata', etichetta: 'Sconsigliata oggi', simbolo: '✕' },
  sconosciuto: { livello: 'sconosciuto', etichetta: 'Meteo non disponibile', simbolo: '?' },
};

const numero = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * @param {object|null} meteo  oggetto `meteo` del backend (codice, temperatura, vento.beaufort…)
 * @param {object} soglie      per i test; di norma quelle di config/soglie.js
 * @returns {{livello, etichetta, simbolo, motivi: string[]}}
 */
export function valutaSpiaggia(meteo, soglie = SOGLIE) {
  if (!meteo) return { ...LIVELLI.sconosciuto, motivi: [] };

  const beaufort = meteo.vento && numero(meteo.vento.beaufort) ? meteo.vento.beaufort : null;
  const sconsigliati = [];

  if (numero(meteo.codice)) {
    const regola = soglie.codiciSconsigliati.find((r) => meteo.codice >= r.da && meteo.codice <= r.a);
    if (regola) sconsigliati.push(regola.motivo);
  }
  if (beaufort !== null && beaufort > soglie.beaufortSconsigliataOltre) {
    sconsigliati.push(`Vento molto forte (Beaufort ${beaufort})`);
  }
  if (sconsigliati.length) return { ...LIVELLI.sconsigliata, motivi: sconsigliati };

  const attenzione = [];
  if (beaufort !== null && beaufort >= soglie.beaufortVentoForteDa) attenzione.push('Vento forte');
  if (numero(meteo.temperatura) && meteo.temperatura < soglie.temperaturaFrescaSotto) attenzione.push('Fresco');
  if (attenzione.length) return { ...LIVELLI.attenzione, etichetta: attenzione[0], motivi: attenzione };

  // Senza né temperatura né vento non si può dire che sia "ottima".
  if (!numero(meteo.temperatura) && beaufort === null) return { ...LIVELLI.sconosciuto, motivi: [] };

  return { ...LIVELLI.ottima, motivi: [] };
}
