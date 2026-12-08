// Validazione degli input degli endpoint. Gli errori restituiscono un messaggio chiaro
// per ogni campo, senza dettagli interni.
const mongoose = require('mongoose');

const LUNGHEZZA_MAX_TESTO = 100;

// Un "nome" valido: testo non vuoto, senza caratteri di controllo, al massimo 100 caratteri.
function validaTesto(valore, etichetta, errori) {
  if (typeof valore !== 'string') {
    errori.push(`${etichetta}: deve essere un testo.`);
    return undefined;
  }
  const pulito = valore.trim().replace(/\s+/g, ' ');
  if (pulito.length === 0) errori.push(`${etichetta}: non può essere vuoto.`);
  else if (pulito.length > LUNGHEZZA_MAX_TESTO) errori.push(`${etichetta}: al massimo ${LUNGHEZZA_MAX_TESTO} caratteri.`);
  else if (/[\u0000-\u001f\u007f<>]/.test(pulito)) errori.push(`${etichetta}: contiene caratteri non ammessi.`);
  return pulito;
}

function validaCoordinata(valore, etichetta, min, max, errori) {
  if (typeof valore !== 'number' || !Number.isFinite(valore)) {
    errori.push(`${etichetta}: deve essere un numero.`);
    return undefined;
  }
  if (valore < min || valore > max) errori.push(`${etichetta}: deve essere compresa tra ${min} e ${max}.`);
  return valore;
}

const CAMPI = {
  name: (v, e) => validaTesto(v, 'Nome della spiaggia', e),
  location: (v, e) => validaTesto(v, 'Località', e),
  latitude: (v, e) => validaCoordinata(v, 'Latitudine', -90, 90, e),
  longitude: (v, e) => validaCoordinata(v, 'Longitudine', -180, 180, e),
  bandiera_blu: (v, e) => {
    if (typeof v !== 'boolean') e.push('Bandiera blu: deve essere vero o falso.');
    return v;
  },
};
const OBBLIGATORI = ['name', 'location', 'latitude', 'longitude'];

function rispostaErrori(res, errori) {
  return res.status(400).json({ codice: 'DATI_NON_VALIDI', errore: 'Dati non validi.', dettagli: errori });
}

// parziale = true per PATCH: solo i campi presenti vengono validati, ma almeno uno ci deve essere.
function validaSpiaggia({ parziale = false } = {}) {
  return function (req, res, next) {
    const corpo = req.body;
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
      return rispostaErrori(res, ['Il corpo della richiesta deve essere un oggetto JSON.']);
    }
    const errori = [];
    const sconosciuti = Object.keys(corpo).filter((k) => !(k in CAMPI));
    if (sconosciuti.length) errori.push(`Campi non riconosciuti: ${sconosciuti.slice(0, 5).join(', ')}.`);

    const dati = {};
    for (const [campo, valida] of Object.entries(CAMPI)) {
      if (corpo[campo] === undefined) {
        if (!parziale && OBBLIGATORI.includes(campo)) errori.push(`Campo obbligatorio mancante: ${campo}.`);
        continue;
      }
      dati[campo] = valida(corpo[campo], errori);
    }
    if (!parziale && dati.bandiera_blu === undefined) dati.bandiera_blu = false;
    if (parziale && Object.keys(dati).length === 0 && errori.length === 0) {
      errori.push('Nessun campo da modificare.');
    }
    if (errori.length) return rispostaErrori(res, errori);

    req.datiValidati = dati;
    next();
  };
}

function validaId(req, res, next) {
  const { id } = req.params;
  if (!/^[a-f0-9]{24}$/i.test(id) || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({ codice: 'ID_NON_VALIDO', errore: 'Identificativo della spiaggia non valido.' });
  }
  next();
}

module.exports = { validaSpiaggia, validaId };
