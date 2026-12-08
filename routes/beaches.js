const express = require('express');
const Beach = require('../models/beach');
const { validaSpiaggia, validaId } = require('../middleware/validazione');
const { limiteMeteo, limiteScrittura } = require('../middleware/limiti');
const { ErroreMeteo } = require('../services/meteo');

// Campi restituiti al client (niente __v).
const CAMPI_PUBBLICI = 'name location bandiera_blu latitude longitude';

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
      const aggiornata = await Beach.findByIdAndUpdate(req.params.id, req.datiValidati, {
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
