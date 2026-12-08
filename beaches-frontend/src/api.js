// Unico punto del frontend che parla con il backend. Il frontend NON chiama mai OpenWeather:
// il meteo arriva sempre dal nostro backend, che custodisce la chiave.
import axios from 'axios';

// In sviluppo "/api" viene inoltrato dal proxy di Vite a http://localhost:3001 (vedi vite.config.js).
const API_URL = import.meta.env.VITE_API_URL || '/api';

const richiesteInCorso = new Map(); // chiave -> Promise

// Se la stessa richiesta è già partita (es. doppio montaggio di React in sviluppo), riusa quella.
function unaSolaVolta(chiave, crea) {
  if (richiesteInCorso.has(chiave)) return richiesteInCorso.get(chiave);
  const promessa = crea().finally(() => richiesteInCorso.delete(chiave));
  richiesteInCorso.set(chiave, promessa);
  return promessa;
}

const conPassword = (password) => ({ headers: { Authorization: `Bearer ${password}` } });
const percorsoSpiaggia = (id) => `${API_URL}/beaches/${encodeURIComponent(id)}`;

export function elencoSpiagge() {
  return unaSolaVolta('elenco', async () => (await axios.get(`${API_URL}/beaches`)).data);
}

// Meteo attuale di tutte le spiagge in una sola richiesta.
// Restituisce un oggetto { [idSpiaggia]: risultato } dove risultato è
// { meteo, origine, aggiornatoIl, avviso? } oppure { codice, errore }.
export function meteoTutte() {
  return unaSolaVolta('meteo-tutte', async () => {
    const { risultati } = (await axios.get(`${API_URL}/beaches/meteo`)).data;
    return Object.fromEntries((risultati || []).map((r) => [r.spiaggiaId, r]));
  });
}

// Previsioni dei prossimi 5 giorni di una spiaggia: { previsioni: { giorni, fusoOrarioSec }, origine,
// aggiornatoIl, avviso? }. Riaprendo la scheda entro 10 minuti si riusa la risposta già avuta
// (il backend le tiene comunque in cache 30 minuti).
const PREVISIONI_VALIDE_MS = 10 * 60 * 1000;
const previsioniRicevute = new Map(); // id -> { il, dati }

export function previsioniSpiaggia(id) {
  const salvate = previsioniRicevute.get(id);
  if (salvate && Date.now() - salvate.il < PREVISIONI_VALIDE_MS) return Promise.resolve(salvate.dati);
  return unaSolaVolta(`previsioni-${id}`, async () => {
    const dati = (await axios.get(`${percorsoSpiaggia(id)}/previsioni`)).data;
    previsioniRicevute.set(id, { il: Date.now(), dati });
    return dati;
  });
}

// Solo per i test.
export const dimenticaPrevisioni = () => previsioniRicevute.clear();

export async function aggiungiSpiaggia(spiaggia, password) {
  return (await axios.post(`${API_URL}/beaches`, spiaggia, conPassword(password))).data;
}

export async function modificaSpiaggia(id, modifiche, password) {
  return (await axios.patch(percorsoSpiaggia(id), modifiche, conPassword(password))).data;
}

export async function cancellaSpiaggia(id, password) {
  await axios.delete(percorsoSpiaggia(id), conPassword(password));
}

// Password per le modifiche: ricordata solo fino alla chiusura della scheda (sessionStorage).
const CHIAVE_PASSWORD = 'beachSpotter.password';
export const passwordRicordata = () => sessionStorage.getItem(CHIAVE_PASSWORD) || '';
export const ricordaPassword = (password) => sessionStorage.setItem(CHIAVE_PASSWORD, password);
export const dimenticaPassword = () => sessionStorage.removeItem(CHIAVE_PASSWORD);

// Errore di axios -> messaggio leggibile per l'utente.
export function messaggioErrore(errore) {
  const dati = errore && errore.response && errore.response.data;
  if (dati && dati.errore) {
    return Array.isArray(dati.dettagli) && dati.dettagli.length
      ? `${dati.errore} ${dati.dettagli.join(' ')}`
      : dati.errore;
  }
  if (errore && errore.response) return `Errore del server (${errore.response.status}).`;
  return 'Impossibile contattare il server. Controlla che il backend sia avviato.';
}
