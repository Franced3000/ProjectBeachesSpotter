// Link alle indicazioni stradali di Google Maps verso una spiaggia ("Maps URLs" ufficiali:
// https://developers.google.com/maps/documentation/urls/get-started, nessuna chiave API).
// Google Maps calcola il percorso dalla posizione dell'utente: la nostra app non la conosce mai.
const coordinataValida = (v, limite) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limite;

export function linkIndicazioni(spiaggia) {
  if (!spiaggia || !coordinataValida(spiaggia.latitude, 90) || !coordinataValida(spiaggia.longitude, 180)) return null;
  const destinazione = `${spiaggia.latitude},${spiaggia.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinazione)}`;
}
