import { useEffect, useRef, useState } from 'react';
import { Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import { creaPressioneLunga } from '../logica/pressioneLunga';
import FormSpiaggia from './FormSpiaggia';

// Elementi sopra la mappa su cui un doppio clic / pressione lunga NON deve creare un segnaposto.
const ELEMENTI_MAPPA = '.leaflet-marker-icon, .leaflet-marker-shadow, .leaflet-popup, .leaflet-control, .suggerimento-mappa';

export function suMappaVuota(target) {
  return !(target && typeof target.closest === 'function' && target.closest(ELEMENTI_MAPPA));
}

// Il doppio clic vale solo con mouse/trackpad: su telefono si usa la pressione lunga.
export function doppioClicDaMouse(evento) {
  if (!evento) return false;
  if (evento.pointerType === 'touch') return false;
  if (evento.sourceCapabilities && evento.sourceCapabilities.firesTouchEvents) return false;
  return true;
}

// Aggiunta di una spiaggia: doppio clic (desktop) o pressione lunga di 500 ms (telefono)
// sulla mappa vuota. Il segnaposto apre subito il modulo; chiudendo il popup sparisce.
export default function AggiuntaSpiaggia({ onAggiungi }) {
  const map = useMap();
  const [posizione, setPosizione] = useState(null);
  const markerRef = useRef(null);

  useMapEvents({
    dblclick(e) {
      if (!suMappaVuota(e.originalEvent && e.originalEvent.target)) return;
      if (!doppioClicDaMouse(e.originalEvent)) return;
      setPosizione(e.latlng.wrap());
    },
  });

  // Pressione lunga con un dito.
  useEffect(() => {
    const contenitore = map.getContainer();
    const pressione = creaPressioneLunga({
      durataMs: 500,
      onPressione: ({ x, y }) => {
        setPosizione(map.containerPointToLatLng([x, y]).wrap());
        if (navigator.vibrate) navigator.vibrate(15);
      },
    });
    const punto = (e) => {
      const r = contenitore.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const giu = (e) => {
      if (suMappaVuota(e.target)) pressione.giu({ id: e.pointerId, tipo: e.pointerType, ...punto(e) });
    };
    const sposta = (e) => pressione.sposta({ id: e.pointerId, ...punto(e) });

    // Quando il dito si alza dopo una pressione lunga, il browser genera un clic: Leaflet lo
    // interpreterebbe come "clic sulla mappa" e chiuderebbe subito il popup appena aperto.
    // Per un attimo quel clic (e mousedown/mouseup emulati) viene quindi ignorato.
    let ignoraClicFinoA = 0;
    const su = (e) => {
      if (pressione.eAppenaScattata()) ignoraClicFinoA = Date.now() + 600;
      pressione.su({ id: e.pointerId });
    };
    const ignoraClic = (e) => {
      if (Date.now() < ignoraClicFinoA && suMappaVuota(e.target)) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    // Evita anche il menu contestuale del telefono subito dopo la pressione lunga.
    const menu = (e) => {
      if (pressione.eAppenaScattata()) e.preventDefault();
    };
    const annulla = () => pressione.annulla();

    const ascoltatori = [
      ['pointerdown', giu],
      ['pointermove', sposta],
      ['pointerup', su],
      ['pointercancel', su],
      ['contextmenu', menu],
    ];
    const daIgnorare = ['click', 'mousedown', 'mouseup'];
    ascoltatori.forEach(([tipo, fn]) => contenitore.addEventListener(tipo, fn));
    // In fase di cattura: passa prima dei gestori di Leaflet.
    daIgnorare.forEach((tipo) => contenitore.addEventListener(tipo, ignoraClic, true));
    map.on('movestart zoomstart', annulla);
    return () => {
      annulla();
      ascoltatori.forEach(([tipo, fn]) => contenitore.removeEventListener(tipo, fn));
      daIgnorare.forEach((tipo) => contenitore.removeEventListener(tipo, ignoraClic, true));
      map.off('movestart zoomstart', annulla);
    };
  }, [map]);

  // Apre subito il modulo sul nuovo segnaposto. Il setTimeout lascia a react-leaflet il tempo di
  // collegare il contenuto del popup (in sviluppo React monta gli effetti due volte: StrictMode).
  useEffect(() => {
    if (!posizione) return undefined;
    const id = setTimeout(() => {
      if (markerRef.current) markerRef.current.openPopup();
    }, 0);
    return () => clearTimeout(id);
  }, [posizione]);

  if (!posizione) return null;
  return (
    <Marker
      ref={markerRef}
      position={posizione}
      bubblingMouseEvents={false}
      eventHandlers={{ popupclose: () => setPosizione(null) }}
    >
      <Popup
        className="popup-card"
        maxWidth={320}
        minWidth={260}
        autoPanPadding={[16, 16]}
        autoPanPaddingTopLeft={[16, 84]} // spazio per i pulsanti dello zoom (come in App.jsx)
      >
        <article className="card" aria-label="Nuova spiaggia">
          <div className="fascia fascia-nuova">
            <span aria-hidden="true">＋</span>
            <strong>Nuova spiaggia</strong>
          </div>
          <div className="card-corpo">
            <FormSpiaggia
              etichettaInvio="Aggiungi spiaggia"
              onAnnulla={() => setPosizione(null)}
              onInvia={async (dati, password) => {
                await onAggiungi({ ...dati, latitude: posizione.lat, longitude: posizione.lng }, password);
                setPosizione(null);
              }}
            />
          </div>
        </article>
      </Popup>
    </Marker>
  );
}
