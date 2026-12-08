// Marker a goccia colorato secondo lo stato della spiaggia, con un simbolo dentro
// (✓ ! ✕ ?) così il colore non è mai l'unica informazione. I colori sono nel CSS (index.css).
import L from 'leaflet';
import { LIVELLI } from '../logica/valutaSpiaggia';

const cache = new Map();

export function iconaMarker(livello) {
  const chiave = LIVELLI[livello] ? livello : 'sconosciuto';
  if (cache.has(chiave)) return cache.get(chiave);
  const { simbolo } = LIVELLI[chiave];
  const icona = L.divIcon({
    className: `marker-stato marker-${chiave}`,
    html: `<svg viewBox="0 0 32 44" width="32" height="44" aria-hidden="true" focusable="false">
        <path class="goccia" d="M16 1.5C8 1.5 1.5 8 1.5 16c0 10.5 14.5 26.5 14.5 26.5S30.5 26.5 30.5 16C30.5 8 24 1.5 16 1.5z"/>
        <text class="simbolo" x="16" y="21.5" text-anchor="middle">${simbolo}</text>
      </svg>`,
    iconSize: [32, 44],
    iconAnchor: [16, 43],
    popupAnchor: [0, -38],
  });
  cache.set(chiave, icona);
  return icona;
}
