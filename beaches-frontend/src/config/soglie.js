// Soglie per lo stato "spiaggia oggi". Cambia qui i valori: la logica è in src/logica/valutaSpiaggia.js.
//
// Regole, dalla più grave:
//   ROSSO  "Sconsigliata oggi" – temporale, pioggia, neve, oppure vento oltre il grado Beaufort indicato
//   GIALLO "Vento forte"       – vento dal grado Beaufort indicato in su
//   GIALLO "Fresco"            – temperatura sotto la soglia indicata
//   VERDE  "Ottima per il mare" – altrimenti

export const SOGLIE = {
  // Rosso se il vento SUPERA questo grado Beaufort (6 = "vento fresco", 39–49 km/h).
  beaufortSconsigliataOltre: 6,

  // Giallo "Vento forte" da questo grado Beaufort in su (5 = "vento teso", 29–38 km/h).
  beaufortVentoForteDa: 5,

  // Giallo "Fresco" sotto questa temperatura (°C).
  temperaturaFrescaSotto: 22,

  // Codici condizione di OpenWeather che rendono la spiaggia sconsigliata.
  // https://openweathermap.org/weather-conditions
  codiciSconsigliati: [
    { da: 200, a: 299, motivo: 'Temporale' },
    { da: 300, a: 399, motivo: 'Pioviggine' },
    { da: 500, a: 599, motivo: 'Pioggia' },
    { da: 600, a: 699, motivo: 'Neve' },
    { da: 771, a: 771, motivo: 'Raffiche improvvise' },
    { da: 781, a: 781, motivo: 'Tromba d\'aria' },
  ],
};
