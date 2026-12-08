// Unico punto del frontend che parla con il backend. Il frontend NON chiama mai OpenWeather:
// il meteo arriva sempre dal nostro backend, che custodisce la chiave.
import axios from 'axios';

// In sviluppo "/api" viene inoltrato dal proxy di Vite a http://localhost:3001 (vedi vite.config.js).
const API_URL = import.meta.env.VITE_API_URL || '/api';

// Il meteo di una spiaggia viene riusato per 5 minuti nel browser (il backend ha già una cache di 10).
const DURATA_CACHE_METEO_MS = 5 * 60 * 1000;
const cacheMeteo = new Map(); // id -> { dati, ottenutoIl }
const richiesteInCorso = new Map(); // chiave -> Promise

// Se la stessa richiesta è già partita (es. doppio montaggio di React in sviluppo), riusa quella.
function unaSolaVolta(chiave, crea) {
  if (richiesteInCorso.has(chiave)) return richiesteInCorso.get(chiave);
  const promessa = crea().finally(() => richiesteInCorso.delete(chiave));
  richiesteInCorso.set(chiave, promessa);
  return promessa;
}

export function elencoSpiagge() {
  return unaSolaVolta('elenco', async () => (await axios.get(`${API_URL}/beaches`)).data);
}

export function meteoSpiaggia(id) {
  const voce = cacheMeteo.get(id);
  if (voce && Date.now() - voce.ottenutoIl < DURATA_CACHE_METEO_MS) return Promise.resolve(voce.dati);
  return unaSolaVolta(`meteo:${id}`, async () => {
    const dati = (await axios.get(`${API_URL}/beaches/${encodeURIComponent(id)}/meteo`)).data;
    // Un dato "vecchio" (OpenWeather in errore) non viene trattenuto: alla prossima apertura si riprova.
    if (dati.origine !== 'cache-vecchia') cacheMeteo.set(id, { dati, ottenutoIl: Date.now() });
    return dati;
  });
}

export async function aggiungiSpiaggia(spiaggia, password) {
  const risposta = await axios.post(`${API_URL}/beaches`, spiaggia, {
    headers: { Authorization: `Bearer ${password}` },
  });
  return risposta.data;
}

export async function cancellaSpiaggia(id, password) {
  await axios.delete(`${API_URL}/beaches/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${password}` },
  });
  cacheMeteo.delete(id);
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
