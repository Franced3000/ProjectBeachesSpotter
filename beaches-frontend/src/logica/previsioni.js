// Logica delle previsioni a 5 giorni: stato "spiaggia" di ogni giorno, giorno migliore, date in italiano.
import { SOGLIE } from '../config/soglie';
import { valutaSpiaggia } from './valutaSpiaggia';

const numero = (v) => typeof v === 'number' && Number.isFinite(v);

// Quanti giorni mostrare e quante fasce da 3 ore servono (almeno 12 ore di dati) perché un giorno
// possa essere "il migliore": il primo e l'ultimo giorno delle previsioni sono spesso coperti in parte.
export const GIORNI_DA_MOSTRARE = 5;
export const FASCE_MINIME_PER_MIGLIORE = 4;

/**
 * Stato di un giorno di previsione, con le STESSE soglie dello stato attuale:
 * condizione di mezzogiorno, temperatura massima, vento più forte della giornata.
 */
export function valutaGiorno(giorno, soglie = SOGLIE) {
  if (!giorno) return valutaSpiaggia(null, soglie);
  return valutaSpiaggia(
    { codice: giorno.codice, temperatura: giorno.massima, vento: giorno.ventoMassimo },
    soglie
  );
}

const ORDINE_LIVELLI = { ottima: 0, attenzione: 1, sconosciuto: 2, sconsigliata: 3 };

// Confronto fra due giorni già valutati: negativo se `a` è migliore.
function confronta(a, b) {
  const per = (g) => [
    ORDINE_LIVELLI[g.stato.livello] ?? 9,
    g.stato.motivi.length, // es. "Vento forte · Fresco" è peggio del solo "Fresco"
    numero(g.probabilitaPioggia) ? g.probabilitaPioggia : 100,
    g.ventoMassimo && numero(g.ventoMassimo.beaufort) ? g.ventoMassimo.beaufort : 12,
    numero(g.massima) ? -g.massima : 0, // a parità, il più caldo
  ];
  const [x, y] = [per(a), per(b)];
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] - y[i];
  return 0; // a parità resta il primo (il più vicino)
}

/**
 * Indice del giorno migliore per andare in spiaggia, oppure -1 se nessun giorno è adatto
 * (tutti sconsigliati o senza dati) o se non ci sono abbastanza dati.
 * @param {Array<object & {stato}>} giorni  giorni già valutati
 */
export function indiceGiornoMigliore(giorni) {
  let migliore = -1;
  giorni.forEach((g, i) => {
    if ((g.fasceOrarie ?? 8) < FASCE_MINIME_PER_MIGLIORE) return;
    if (g.stato.livello === 'sconsigliata' || g.stato.livello === 'sconosciuto') return;
    if (migliore === -1 || confronta(g, giorni[migliore]) < 0) migliore = i;
  });
  return migliore;
}

// Data di oggi ('AAAA-MM-GG') nel fuso orario della spiaggia.
export function oggiNelFuso(fusoOrarioSec = 0, ora = Date.now()) {
  return new Date(ora + fusoOrarioSec * 1000).toISOString().slice(0, 10);
}

const maiuscola = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Le date 'AAAA-MM-GG' sono già nel fuso della spiaggia: le leggo e le scrivo in UTC per non spostarle.
const comeData = (data) => new Date(`${data}T12:00:00Z`);
const FORMATO_GIORNO = new Intl.DateTimeFormat('it-IT', { weekday: 'long', timeZone: 'UTC' });
const FORMATO_DATA = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** { nome: 'Oggi' | 'Domani' | 'Mercoledì', data: '10 dicembre', completa: 'mercoledì 10 dicembre' } */
export function etichettaGiorno(data, oggi) {
  const d = comeData(data);
  const settimana = FORMATO_GIORNO.format(d);
  const domani = new Date(comeData(oggi).getTime() + 86400000).toISOString().slice(0, 10);
  let nome = maiuscola(settimana);
  if (data === oggi) nome = 'Oggi';
  else if (data === domani) nome = 'Domani';
  return { nome, data: FORMATO_DATA.format(d), completa: `${settimana} ${FORMATO_DATA.format(d)}` };
}

/**
 * Prepara le previsioni del backend per la scheda: al massimo 5 giorni da oggi in poi,
 * ciascuno con stato ed etichetta, e l'indice del giorno migliore.
 */
export function preparaPrevisioni(previsioni, ora = Date.now(), soglie = SOGLIE) {
  const fuso = (previsioni && previsioni.fusoOrarioSec) || 0;
  const oggi = oggiNelFuso(fuso, ora);
  const giorni = ((previsioni && previsioni.giorni) || [])
    .filter((g) => g && typeof g.data === 'string' && g.data >= oggi)
    .slice(0, GIORNI_DA_MOSTRARE)
    .map((g) => ({
      ...g,
      stato: valutaGiorno(g, soglie),
      etichetta: etichettaGiorno(g.data, oggi),
      parziale: (g.fasceOrarie ?? 8) < FASCE_MINIME_PER_MIGLIORE,
    }));
  return { giorni, migliore: indiceGiornoMigliore(giorni) };
}

// Ora locale della spiaggia ("07:12") da un istante ISO e dal fuso in secondi.
const FORMATO_ORA = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
export function oraLocale(iso, fusoOrarioSec = 0) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return FORMATO_ORA.format(new Date(t + fusoOrarioSec * 1000));
}
