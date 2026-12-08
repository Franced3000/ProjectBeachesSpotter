// Servizio meteo: unico punto del progetto che chiama OpenWeather.
//
// - Cache in memoria per "zona" (coordinate arrotondate a 2 decimali, circa 1 km):
//   la stessa zona viene richiesta a OpenWeather al massimo una volta ogni 10 minuti.
// - Richieste simultanee per la stessa zona: parte UNA sola chiamata, le altre la aspettano.
// - Errori 401/429: pausa automatica delle chiamate e, se c'è, uso del dato in cache anche vecchio.
// - Contatore delle chiamate (giorno/mese UTC e ultimo minuto) nei log, senza dati sensibili.
//
// La chiave non viene mai scritta nei log né restituita al client: l'URL con la chiave
// esiste solo dentro chiamaOpenWeather().

const { descriviVento } = require('../utils/vento');

const URL_METEO_ATTUALE = 'https://api.openweathermap.org/data/2.5/weather';

const MINUTO = 60 * 1000;

class ErroreMeteo extends Error {
  constructor(codice, statusHttp, messaggio) {
    super(messaggio);
    this.name = 'ErroreMeteo';
    this.codice = codice;
    this.statusHttp = statusHttp;
  }
}

// Messaggi per l'utente, uno per ogni tipo di problema.
const ERRORI = {
  nonConfigurato: () =>
    new ErroreMeteo('METEO_NON_CONFIGURATO', 503, 'Il meteo non è configurato sul server.'),
  chiaveNonValida: () =>
    new ErroreMeteo(
      'METEO_CHIAVE_NON_VALIDA',
      502,
      'Il servizio meteo rifiuta la chiave configurata sul server. Se la chiave è nuova, può servire fino a 2 ore perché si attivi.'
    ),
  limiteRaggiunto: () =>
    new ErroreMeteo(
      'METEO_LIMITE_RAGGIUNTO',
      503,
      'Raggiunto il limite di richieste al servizio meteo. Riprova tra qualche minuto.'
    ),
  nonDisponibile: () =>
    new ErroreMeteo('METEO_NON_DISPONIBILE', 502, 'Il servizio meteo al momento non risponde. Riprova più tardi.'),
};

function arrotonda2(n) {
  return Math.round(n * 100) / 100;
}

function chiaveZona(lat, lon) {
  return `${arrotonda2(lat).toFixed(2)},${arrotonda2(lon).toFixed(2)}`;
}

// Risposta di OpenWeather -> solo i campi che servono al frontend.
function trasforma(dati) {
  const condizione = (dati.weather && dati.weather[0]) || {};
  const main = dati.main || {};
  return {
    descrizione: condizione.description || null,
    icona: condizione.icon || null,
    temperatura: typeof main.temp === 'number' ? main.temp : null,
    percepita: typeof main.feels_like === 'number' ? main.feels_like : null,
    minima: typeof main.temp_min === 'number' ? main.temp_min : null,
    massima: typeof main.temp_max === 'number' ? main.temp_max : null,
    umidita: typeof main.humidity === 'number' ? main.humidity : null,
    nuvolosita: dati.clouds && typeof dati.clouds.all === 'number' ? dati.clouds.all : null,
    vento: descriviVento(dati.wind),
    rilevatoIl: typeof dati.dt === 'number' ? new Date(dati.dt * 1000).toISOString() : null,
  };
}

function creaServizioMeteo({
  chiave,
  fetchFn = globalThis.fetch,
  ora = Date.now,
  ttlMs = 10 * MINUTO, // dato "fresco": riusato senza richiamare OpenWeather
  vecchioMaxMs = 6 * 60 * MINUTO, // dato "vecchio" ancora mostrabile se OpenWeather è in errore
  pausaDopo401Ms = 5 * MINUTO,
  pausaDopo429Ms = 1 * MINUTO,
  maxZone = 1000,
  timeoutMs = 8000,
  log = console,
} = {}) {
  const cache = new Map(); // zona -> { meteo, ottenutoIl }
  const inVolo = new Map(); // zona -> Promise della chiamata in corso
  let pausa = null; // { finoA, errore } dopo un 401/429

  const contatore = {
    giorno: null,
    mese: null,
    chiamateOggi: 0,
    chiamateMese: 0,
    chiamateTotali: 0,
    ultimoMinuto: [], // timestamp delle chiamate recenti
    cacheUsata: 0,
    richiesteUnite: 0,
    datiVecchiServiti: 0,
    errori: {},
  };

  function registraChiamata(zona, esito, durataMs) {
    const adesso = ora();
    const iso = new Date(adesso).toISOString();
    const giorno = iso.slice(0, 10); // OpenWeather azzera le quote giornaliere in UTC
    const mese = iso.slice(0, 7);
    if (contatore.giorno !== giorno) {
      contatore.giorno = giorno;
      contatore.chiamateOggi = 0;
    }
    if (contatore.mese !== mese) {
      contatore.mese = mese;
      contatore.chiamateMese = 0;
    }
    contatore.chiamateOggi += 1;
    contatore.chiamateMese += 1;
    contatore.chiamateTotali += 1;
    contatore.ultimoMinuto = contatore.ultimoMinuto.filter((t) => adesso - t < MINUTO);
    contatore.ultimoMinuto.push(adesso);
    if (esito !== 200) contatore.errori[esito] = (contatore.errori[esito] || 0) + 1;

    const alMinuto = contatore.ultimoMinuto.length;
    log.info(
      `[OpenWeather] chiamata n. ${contatore.chiamateOggi} oggi (UTC), ${contatore.chiamateMese} questo mese, ` +
        `${alMinuto} nell'ultimo minuto – zona ${zona} – esito ${esito} – ${durataMs} ms`
    );
    if (alMinuto >= 50) {
      log.warn(`[OpenWeather] attenzione: ${alMinuto} chiamate nell'ultimo minuto (limite piano gratuito: 60/min).`);
    }
  }

  // L'unica funzione che conosce la chiave. Non loggare mai `url`.
  async function chiamaOpenWeather(lat, lon, zona) {
    const parametri = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      units: 'metric',
      lang: 'it',
      appid: chiave,
    });
    const url = `${URL_METEO_ATTUALE}?${parametri}`;
    const inizio = ora();
    let risposta;
    try {
      risposta = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      // Rete assente o timeout: l'errore originale non viene propagato (potrebbe contenere l'URL).
      registraChiamata(zona, 'rete', ora() - inizio);
      throw ERRORI.nonDisponibile();
    }
    registraChiamata(zona, risposta.status, ora() - inizio);

    if (risposta.status === 401) {
      pausa = { finoA: ora() + pausaDopo401Ms, crea: ERRORI.chiaveNonValida };
      throw ERRORI.chiaveNonValida();
    }
    if (risposta.status === 429) {
      pausa = { finoA: ora() + pausaDopo429Ms, crea: ERRORI.limiteRaggiunto };
      throw ERRORI.limiteRaggiunto();
    }
    if (!risposta.ok) throw ERRORI.nonDisponibile();

    try {
      return trasforma(await risposta.json());
    } catch {
      throw ERRORI.nonDisponibile();
    }
  }

  function salvaInCache(zona, meteo) {
    cache.delete(zona); // reinserisce in fondo: la Map resta in ordine di aggiornamento
    cache.set(zona, { meteo, ottenutoIl: ora() });
    while (cache.size > maxZone) cache.delete(cache.keys().next().value);
  }

  function risultato(voce, origine, avviso) {
    return {
      meteo: voce.meteo,
      origine, // 'openweather' | 'cache' | 'cache-vecchia'
      aggiornatoIl: new Date(voce.ottenutoIl).toISOString(),
      ...(avviso ? { avviso } : {}),
    };
  }

  // In caso di errore: se c'è un dato non troppo vecchio lo restituisce con un avviso,
  // altrimenti rilancia l'errore.
  function datoVecchioOppure(zona, errore) {
    const voce = cache.get(zona);
    if (voce && ora() - voce.ottenutoIl < vecchioMaxMs) {
      contatore.datiVecchiServiti += 1;
      return risultato(voce, 'cache-vecchia', errore.message);
    }
    throw errore;
  }

  async function aggiorna(zona, lat, lon) {
    if (pausa && ora() < pausa.finoA) return datoVecchioOppure(zona, pausa.crea());
    pausa = null;
    try {
      const meteo = await chiamaOpenWeather(lat, lon, zona);
      salvaInCache(zona, meteo);
      return risultato(cache.get(zona), 'openweather');
    } catch (errore) {
      if (!(errore instanceof ErroreMeteo)) throw errore;
      return datoVecchioOppure(zona, errore);
    }
  }

  async function ottieniMeteo(lat, lon) {
    if (!chiave) throw ERRORI.nonConfigurato();
    const zona = chiaveZona(lat, lon);

    const voce = cache.get(zona);
    if (voce && ora() - voce.ottenutoIl < ttlMs) {
      contatore.cacheUsata += 1;
      return risultato(voce, 'cache');
    }

    // Stessa zona già in arrivo da OpenWeather: si aspetta quella, senza una nuova chiamata.
    if (inVolo.has(zona)) {
      contatore.richiesteUnite += 1;
      return inVolo.get(zona);
    }

    const promessa = aggiorna(zona, arrotonda2(lat), arrotonda2(lon)).finally(() => inVolo.delete(zona));
    inVolo.set(zona, promessa);
    return promessa;
  }

  function statistiche() {
    const adesso = ora();
    return {
      chiamateOggi: contatore.chiamateOggi,
      chiamateMese: contatore.chiamateMese,
      chiamateTotali: contatore.chiamateTotali,
      chiamateUltimoMinuto: contatore.ultimoMinuto.filter((t) => adesso - t < MINUTO).length,
      cacheUsata: contatore.cacheUsata,
      richiesteUnite: contatore.richiesteUnite,
      datiVecchiServiti: contatore.datiVecchiServiti,
      errori: { ...contatore.errori },
      zoneInCache: cache.size,
      inPausaFinoA: pausa && adesso < pausa.finoA ? new Date(pausa.finoA).toISOString() : null,
    };
  }

  return { ottieniMeteo, statistiche };
}

module.exports = { creaServizioMeteo, ErroreMeteo, chiaveZona };
