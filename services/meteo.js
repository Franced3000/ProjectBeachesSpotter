// Servizio meteo: unico punto del progetto che chiama OpenWeather.
//
// Due tipi di dato, entrambi delle API gratuite di OpenWeather:
//   - attuale:    meteo di adesso                (cache 10 minuti)
//   - previsioni: prossimi 5 giorni, ogni 3 ore  (cache 30 minuti; OpenWeather le aggiorna ogni 3 ore)
//
// Per entrambi:
// - Cache in memoria per "zona" (coordinate arrotondate a 2 decimali, circa 1 km).
// - Richieste simultanee per la stessa zona e tipo: parte UNA sola chiamata, le altre la aspettano.
// - Errori 401/429: pausa automatica di TUTTE le chiamate e, se c'è, uso del dato in cache anche vecchio.
// - Contatore delle chiamate (giorno/mese UTC e ultimo minuto) nei log, senza dati sensibili.
//
// La chiave non viene mai scritta nei log né restituita al client: l'URL con la chiave
// esiste solo dentro chiamaOpenWeather().

const { descriviVento } = require('../utils/vento');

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

const numero = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const arrotonda1 = (n) => Math.round(n * 10) / 10;
const istante = (sec) => (numero(sec) === null ? null : new Date(sec * 1000).toISOString());

function arrotonda2(n) {
  return Math.round(n * 100) / 100;
}

function chiaveZona(lat, lon) {
  return `${arrotonda2(lat).toFixed(2)},${arrotonda2(lon).toFixed(2)}`;
}

// Meteo attuale di OpenWeather -> solo i campi che servono al frontend.
function trasformaAttuale(dati) {
  const condizione = (dati.weather && dati.weather[0]) || {};
  const main = dati.main || {};
  return {
    codice: numero(condizione.id), // codice OpenWeather: 2xx temporale, 3xx/5xx pioggia, 6xx neve, 800 sereno…
    descrizione: condizione.description || null,
    icona: condizione.icon || null,
    temperatura: numero(main.temp),
    percepita: numero(main.feels_like),
    minima: numero(main.temp_min),
    massima: numero(main.temp_max),
    umidita: numero(main.humidity),
    nuvolosita: dati.clouds ? numero(dati.clouds.all) : null,
    vento: descriviVento(dati.wind),
    pressione: numero(main.pressure), // hPa
    visibilitaKm: numero(dati.visibility) === null ? null : arrotonda1(dati.visibility / 1000),
    alba: istante(dati.sys && dati.sys.sunrise),
    tramonto: istante(dati.sys && dati.sys.sunset),
    fusoOrarioSec: numero(dati.timezone) ?? 0, // scostamento da UTC della località (per alba/tramonto)
    rilevatoIl: istante(dati.dt),
  };
}

// Previsioni ogni 3 ore -> un riepilogo per giorno (giorni secondo l'ora locale della spiaggia).
function trasformaPrevisioni(dati) {
  const fusoSec = (dati.city && numero(dati.city.timezone)) || 0;
  const perGiorno = new Map(); // 'AAAA-MM-GG' -> campioni

  for (const campione of Array.isArray(dati.list) ? dati.list : []) {
    if (typeof campione.dt !== 'number') continue;
    const locale = new Date((campione.dt + fusoSec) * 1000); // "ora locale" letta con i metodi UTC
    const data = locale.toISOString().slice(0, 10);
    if (!perGiorno.has(data)) perGiorno.set(data, []);
    perGiorno.get(data).push({ ...campione, oraLocale: locale.getUTCHours() });
  }

  const giorni = [];
  for (const [data, campioni] of perGiorno) {
    const main = campioni.map((c) => c.main || {});
    const minime = main.map((m) => numero(m.temp_min) ?? numero(m.temp)).filter((t) => t !== null);
    const massime = main.map((m) => numero(m.temp_max) ?? numero(m.temp)).filter((t) => t !== null);

    // Condizioni "del giorno": il campione più vicino a mezzogiorno.
    const mezzogiorno = campioni.reduce((a, b) => (Math.abs(b.oraLocale - 12) < Math.abs(a.oraLocale - 12) ? b : a));
    const condizione = (mezzogiorno.weather && mezzogiorno.weather[0]) || {};

    // Vento: il campione più ventoso, con la raffica massima della giornata.
    const ventosi = campioni.filter((c) => c.wind && numero(c.wind.speed) !== null);
    const piuVentoso = ventosi.length
      ? ventosi.reduce((a, b) => (b.wind.speed > a.wind.speed ? b : a))
      : null;
    const raffiche = campioni.map((c) => c.wind && numero(c.wind.gust)).filter((g) => g !== null && g !== undefined);

    const probabilita = campioni.map((c) => numero(c.pop)).filter((p) => p !== null);
    const pioggia = campioni.reduce(
      (somma, c) => somma + ((c.rain && numero(c.rain['3h'])) || 0) + ((c.snow && numero(c.snow['3h'])) || 0),
      0
    );

    giorni.push({
      data,
      codice: numero(condizione.id),
      descrizione: condizione.description || null,
      icona: condizione.icon || null,
      minima: minime.length ? arrotonda1(Math.min(...minime)) : null,
      massima: massime.length ? arrotonda1(Math.max(...massime)) : null,
      ventoMassimo: piuVentoso
        ? descriviVento({
            speed: piuVentoso.wind.speed,
            deg: piuVentoso.wind.deg,
            gust: raffiche.length ? Math.max(...raffiche) : undefined,
          })
        : null,
      probabilitaPioggia: probabilita.length ? Math.round(Math.max(...probabilita) * 100) : null,
      pioggiaMm: arrotonda1(pioggia),
      // Il primo e l'ultimo giorno possono essere coperti solo in parte (meno di 8 fasce da 3 ore).
      fasceOrarie: campioni.length,
    });
  }

  return { giorni, fusoOrarioSec: fusoSec };
}

const TIPI = {
  attuale: { url: 'https://api.openweathermap.org/data/2.5/weather', trasforma: trasformaAttuale },
  previsioni: { url: 'https://api.openweathermap.org/data/2.5/forecast', trasforma: trasformaPrevisioni },
};

function creaServizioMeteo({
  chiave,
  fetchFn = globalThis.fetch,
  ora = Date.now,
  ttlMs = 10 * MINUTO, // meteo attuale "fresco": riusato senza richiamare OpenWeather
  ttlPrevisioniMs = 30 * MINUTO,
  vecchioMaxMs = 6 * 60 * MINUTO, // dato "vecchio" ancora mostrabile se OpenWeather è in errore
  pausaDopo401Ms = 5 * MINUTO,
  pausaDopo429Ms = 1 * MINUTO,
  maxZone = 1000,
  timeoutMs = 8000,
  log = console,
} = {}) {
  const durata = { attuale: ttlMs, previsioni: ttlPrevisioniMs };
  const cache = new Map(); // 'tipo:zona' -> { dati, ottenutoIl }
  const inVolo = new Map(); // 'tipo:zona' -> Promise della chiamata in corso
  let pausa = null; // { finoA, crea } dopo un 401/429

  const contatore = {
    giorno: null,
    mese: null,
    chiamateOggi: 0,
    chiamateMese: 0,
    chiamateTotali: 0,
    perTipo: { attuale: 0, previsioni: 0 },
    ultimoMinuto: [], // timestamp delle chiamate recenti
    cacheUsata: 0,
    richiesteUnite: 0,
    datiVecchiServiti: 0,
    errori: {},
  };

  function registraChiamata(tipo, zona, esito, durataMs) {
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
    contatore.perTipo[tipo] += 1;
    contatore.ultimoMinuto = contatore.ultimoMinuto.filter((t) => adesso - t < MINUTO);
    contatore.ultimoMinuto.push(adesso);
    if (esito !== 200) contatore.errori[esito] = (contatore.errori[esito] || 0) + 1;

    const alMinuto = contatore.ultimoMinuto.length;
    log.info(
      `[OpenWeather] chiamata n. ${contatore.chiamateOggi} oggi (UTC), ${contatore.chiamateMese} questo mese, ` +
        `${alMinuto} nell'ultimo minuto – ${tipo} – zona ${zona} – esito ${esito} – ${durataMs} ms`
    );
    if (alMinuto >= 50) {
      log.warn(`[OpenWeather] attenzione: ${alMinuto} chiamate nell'ultimo minuto (limite piano gratuito: 60/min).`);
    }
  }

  // L'unica funzione che conosce la chiave. Non loggare mai `url`.
  async function chiamaOpenWeather(tipo, lat, lon, zona) {
    const parametri = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      units: 'metric',
      lang: 'it',
      appid: chiave,
    });
    const url = `${TIPI[tipo].url}?${parametri}`;
    const inizio = ora();
    let risposta;
    try {
      risposta = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      // Rete assente o timeout: l'errore originale non viene propagato (potrebbe contenere l'URL).
      registraChiamata(tipo, zona, 'rete', ora() - inizio);
      throw ERRORI.nonDisponibile();
    }
    registraChiamata(tipo, zona, risposta.status, ora() - inizio);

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
      return TIPI[tipo].trasforma(await risposta.json());
    } catch {
      throw ERRORI.nonDisponibile();
    }
  }

  function salvaInCache(chiaveCache, dati) {
    cache.delete(chiaveCache); // reinserisce in fondo: la Map resta in ordine di aggiornamento
    cache.set(chiaveCache, { dati, ottenutoIl: ora() });
    while (cache.size > maxZone) cache.delete(cache.keys().next().value);
  }

  function risultato(tipo, voce, origine, avviso) {
    return {
      [tipo === 'attuale' ? 'meteo' : 'previsioni']: voce.dati,
      origine, // 'openweather' | 'cache' | 'cache-vecchia'
      aggiornatoIl: new Date(voce.ottenutoIl).toISOString(),
      ...(avviso ? { avviso } : {}),
    };
  }

  // In caso di errore: se c'è un dato non troppo vecchio lo restituisce con un avviso,
  // altrimenti rilancia l'errore.
  function datoVecchioOppure(tipo, chiaveCache, errore) {
    const voce = cache.get(chiaveCache);
    if (voce && ora() - voce.ottenutoIl < vecchioMaxMs) {
      contatore.datiVecchiServiti += 1;
      return risultato(tipo, voce, 'cache-vecchia', errore.message);
    }
    throw errore;
  }

  async function aggiorna(tipo, chiaveCache, zona, lat, lon) {
    if (pausa && ora() < pausa.finoA) return datoVecchioOppure(tipo, chiaveCache, pausa.crea());
    pausa = null;
    try {
      const dati = await chiamaOpenWeather(tipo, lat, lon, zona);
      salvaInCache(chiaveCache, dati);
      return risultato(tipo, cache.get(chiaveCache), 'openweather');
    } catch (errore) {
      if (!(errore instanceof ErroreMeteo)) throw errore;
      return datoVecchioOppure(tipo, chiaveCache, errore);
    }
  }

  async function ottieni(tipo, lat, lon) {
    if (!chiave) throw ERRORI.nonConfigurato();
    const zona = chiaveZona(lat, lon);
    const chiaveCache = `${tipo}:${zona}`;

    const voce = cache.get(chiaveCache);
    if (voce && ora() - voce.ottenutoIl < durata[tipo]) {
      contatore.cacheUsata += 1;
      return risultato(tipo, voce, 'cache');
    }

    // Stessa zona già in arrivo da OpenWeather: si aspetta quella, senza una nuova chiamata.
    if (inVolo.has(chiaveCache)) {
      contatore.richiesteUnite += 1;
      return inVolo.get(chiaveCache);
    }

    const promessa = aggiorna(tipo, chiaveCache, zona, arrotonda2(lat), arrotonda2(lon)).finally(() =>
      inVolo.delete(chiaveCache)
    );
    inVolo.set(chiaveCache, promessa);
    return promessa;
  }

  function statistiche() {
    const adesso = ora();
    return {
      chiamateOggi: contatore.chiamateOggi,
      chiamateMese: contatore.chiamateMese,
      chiamateTotali: contatore.chiamateTotali,
      chiamatePerTipo: { ...contatore.perTipo },
      chiamateUltimoMinuto: contatore.ultimoMinuto.filter((t) => adesso - t < MINUTO).length,
      cacheUsata: contatore.cacheUsata,
      richiesteUnite: contatore.richiesteUnite,
      datiVecchiServiti: contatore.datiVecchiServiti,
      errori: { ...contatore.errori },
      vociInCache: cache.size,
      inPausaFinoA: pausa && adesso < pausa.finoA ? new Date(pausa.finoA).toISOString() : null,
    };
  }

  return {
    ottieniMeteo: (lat, lon) => ottieni('attuale', lat, lon),
    ottieniPrevisioni: (lat, lon) => ottieni('previsioni', lat, lon),
    statistiche,
  };
}

module.exports = { creaServizioMeteo, ErroreMeteo, chiaveZona, trasformaPrevisioni };
