const mongoose = require('mongoose');

// I vincoli qui sono una seconda difesa: la validazione principale è in middleware/validazione.js.
const beachSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  location: { type: String, required: true, trim: true, maxlength: 100 },
  bandiera_blu: { type: Boolean, default: false },
  // Anno dell'elenco ufficiale FEE da cui viene la Bandiera Blu (scripts/importaBandiereBlu.js).
  // null se la Bandiera Blu è stata segnata a mano dal modulo.
  bandiera_blu_anno: { type: Number, min: 1987, max: 2100, default: null },
  latitude: { type: Number, required: true, min: -90, max: 90 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
});

const Beach = mongoose.model('Beach', beachSchema);

module.exports = Beach;
