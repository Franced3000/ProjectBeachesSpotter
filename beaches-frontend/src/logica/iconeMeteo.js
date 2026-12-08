// Icona del meteo (emoji) dal codice condizione e dall'icona di OpenWeather ("01d", "10n"…).
// Usiamo emoji locali: le immagini di OpenWeather obbligherebbero il browser a contattare il loro sito.
export function iconaMeteo(codice, icona) {
  const notte = typeof icona === 'string' && icona.endsWith('n');
  if (typeof codice !== 'number') return '🌡️';
  if (codice >= 200 && codice < 300) return '⛈️';
  if (codice >= 300 && codice < 400) return '🌦️';
  if (codice >= 500 && codice < 600) return '🌧️';
  if (codice >= 600 && codice < 700) return '❄️';
  if (codice === 781) return '🌪️';
  if (codice >= 700 && codice < 800) return '🌫️';
  if (codice === 800) return notte ? '🌙' : '☀️';
  if (codice === 801) return notte ? '☁️' : '🌤️';
  if (codice === 802) return '⛅';
  return '☁️';
}
