// Marker a goccia colorato secondo lo stato della spiaggia, con un simbolo dentro
// (✓ ! ✕ ?) così il colore non è mai l'unica informazione. I colori sono nel CSS (index.css).
// Le spiagge preferite hanno in più una piccola stella in alto a destra.
import L from 'leaflet';
import { LIVELLI } from '../logica/valutaSpiaggia';

const cache = new Map();

const STELLA = `<svg class="stella-marker" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
        <circle cx="10" cy="10" r="9.2"/>
        <path d="M10 3.6l1.9 3.9 4.3.6-3.1 3 .7 4.3L10 13.4l-3.8 2 .7-4.3-3.1-3 4.3-.6L10 3.6z"/>
      </svg>`;

export function iconaMarker(livello, preferita = false) {
  const chiave = LIVELLI[livello] ? livello : 'sconosciuto';
  const chiaveCache = `${chiave}${preferita ? '-preferita' : ''}`;
  if (cache.has(chiaveCache)) return cache.get(chiaveCache);
  const { simbolo } = LIVELLI[chiave];
  const icona = L.divIcon({
    className: `marker-stato marker-${chiave}${preferita ? ' marker-preferito' : ''}`,
    html: `<svg viewBox="0 0 32 44" width="32" height="44" aria-hidden="true" focusable="false">
        <path class="goccia" d="M16 1.5C8 1.5 1.5 8 1.5 16c0 10.5 14.5 26.5 14.5 26.5S30.5 26.5 30.5 16C30.5 8 24 1.5 16 1.5z"/>
        <text class="simbolo" x="16" y="21.5" text-anchor="middle">${simbolo}</text>
      </svg>${preferita ? STELLA : ''}`,
    iconSize: [32, 44],
    iconAnchor: [16, 43],
    popupAnchor: [0, -38],
  });
  cache.set(chiaveCache, icona);
  return icona;
}
