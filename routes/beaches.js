const express = require('express');
const Beach = require('../models/beach');
const { validaSpiaggia, validaId } = require('../middleware/validazione');
const { limiteMeteo, limiteScrittura } = require('../middleware/limiti');
const { ErroreMeteo } = require('../services/meteo');
const { mappaConLimite } = require('../utils/concorrenza');

// Campi restituiti al client (niente __v).
const CAMPI_PUBBLICI = 'name location bandiera_blu bandiera_blu_anno latitude longitude';

const nonTrovata = (res) =>
  res.status(404).json({ codice: 'SPIAGGIA_NON_TROVATA', errore: 'Spiaggia non trovata.' });

// Gli errori non previsti passano a next(): li gestisce il gestore centrale in index.js.
const asincrono = (fn) => (req, res, next) => fn(req, res, next).catch(next);

function creaRouterSpiagge({ servizioMeteo, richiediPassword }) {
  const router = express.Router();
  const scrittura = [limiteScrittura, richiediPassword];

  // Elenco delle spiagge: solo database, nessuna chiamata a OpenWeather.
  router.get(
    '/',
    asincrono(async (req, res) => {
      const spiagge = await Beach.find({}, CAMPI_PUBBLICI).sort({ name: 1 }).lean();
      res.json(spiagge);
    })
  );

  // Meteo attuale di TUTTE le spiagge in una sola richiesta (per colorare i marker della mappa).
  // Ogni zona passa dalla cache del servizio meteo: al massimo una chiamata a OpenWeather
  // per zona ogni 10 minuti, con non più di 4 chiamate in parallelo.
  router.get(
    '/meteo',
    limiteMeteo,
    asincrono(async (req, res) => {
      const spiagge = await Beach.find({}, 'latitude longitude').lean();
      const risultati = await mappaConLimite(spiagge, 4, async (s) => {
        const spiaggiaId = String(s._id);
        try {
          return { spiaggiaId, ...(await servizioMeteo.ottieniMeteo(s.latitude, s.longitude)) };
        } catch (errore) {
          if (errore instanceof ErroreMeteo) return { spiaggiaId, codice: errore.codice, errore: errore.message };
          throw errore;
        }
      });
      res.json({ risultati });
    })
  );

  // Dati da OpenWeather per una spiaggia (con cache: vedi services/meteo.js).
  const datiMeteo = (ottieni) =>
    asincrono(async (req, res) => {
      const spiaggia = await Beach.findById(req.params.id, 'latitude longitude').lean();
      if (!spiaggia) return nonTrovata(res);
      try {
        const risultato = await ottieni(spiaggia.latitude, spiaggia.longitude);
        res.json({ spiaggiaId: req.params.id, ...risultato });
      } catch (errore) {
        if (errore instanceof ErroreMeteo) {
          return res.status(errore.statusHttp).json({ codice: errore.codice, errore: errore.message });
        }
        throw errore;
      }
    });

  // Meteo attuale.
  router.get('/:id/meteo', limiteMeteo, validaId, datiMeteo(servizioMeteo.ottieniMeteo));

  // Previsioni dei prossimi 5 giorni, riassunte per giorno.
  router.get('/:id/previsioni', limiteMeteo, validaId, datiMeteo(servizioMeteo.ottieniPrevisioni));

  router.post(
    '/',
    ...scrittura,
    validaSpiaggia(),
    asincrono(async (req, res) => {
      const nuova = await Beach.create(req.datiValidati);
      const { __v, ...pubblica } = nuova.toObject();
      res.status(201).json(pubblica);
    })
  );

  router.patch(
    '/:id',
    ...scrittura,
    validaId,
    validaSpiaggia({ parziale: true }),
    asincrono(async (req, res) => {
      // L'anno viene solo dall'elenco ufficiale: togliendo la Bandiera Blu dal modulo si azzera.
      const modifiche = { ...req.datiValidati };
      if (modifiche.bandiera_blu === false) modifiche.bandiera_blu_anno = null;
      const aggiornata = await Beach.findByIdAndUpdate(req.params.id, modifiche, {
        new: true,
        runValidators: true,
        projection: CAMPI_PUBBLICI,
      }).lean();
      if (!aggiornata) return nonTrovata(res);
      res.json(aggiornata);
    })
  );

  router.delete(
    '/:id',
    ...scrittura,
    validaId,
    asincrono(async (req, res) => {
      const cancellata = await Beach.findByIdAndDelete(req.params.id).lean();
      if (!cancellata) return nonTrovata(res);
      res.status(204).end();
    })
  );

  return router;
}

module.exports = { creaRouterSpiagge };
