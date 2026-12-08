// Raggruppa i marker vicini (leaflet.markercluster): da lontano un cerchio con il numero di
// spiagge, che si apre avvicinandosi o cliccandoci sopra. I <Marker> figli entrano nel gruppo
// invece che direttamente nella mappa.
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { createElementObject, createLayerComponent, extendContext } from '@react-leaflet/core';

// Oltre questo zoom i marker non si raggruppano più (le spiagge della costa ionica distano 1-2 km).
export const ZOOM_SENZA_GRUPPI = 13;

// Cerchio con il numero; il testo completo è nel title (mouse) e in .sr-solo (lettori di schermo).
export function iconaGruppo(gruppo) {
  const quante = gruppo.getChildCount();
  const testo = `${quante} spiagge: clic per avvicinarti`;
  return L.divIcon({
    className: 'gruppo-marker',
    html: `<span class="gruppo-numero" title="${testo}" aria-hidden="true">${quante}</span><span class="sr-solo">${testo}</span>`,
    iconSize: [44, 44],
  });
}

const GruppoMarker = createLayerComponent(function creaGruppo({ children: _figli, ...opzioni }, contesto) {
  const gruppo = L.markerClusterGroup({
    maxClusterRadius: 44,
    disableClusteringAtZoom: ZOOM_SENZA_GRUPPI,
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    iconCreateFunction: iconaGruppo,
    ...opzioni,
  });
  return createElementObject(gruppo, extendContext(contesto, { layerContainer: gruppo }));
});

export default GruppoMarker;
