const mongoose = require('mongoose');

// I vincoli qui sono una seconda difesa: la validazione principale è in middleware/validazione.js.
const beachSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  location: { type: String, required: true, trim: true, maxlength: 100 },
  bandiera_blu: { type: Boolean, default: false },
  latitude: { type: Number, required: true, min: -90, max: 90 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
});

const Beach = mongoose.model('Beach', beachSchema);

module.exports = Beach;
