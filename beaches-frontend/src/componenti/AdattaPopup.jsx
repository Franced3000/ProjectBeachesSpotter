// Comportamento comune a tutti i popup della mappa (card delle spiagge e nuova spiaggia).
import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

export default function AdattaPopup() {
  const map = useMap();

  useEffect(() => {
    const attivi = new Map(); // popup -> funzione che toglie i gestori

    const aperto = ({ popup }) => {
      const contenuto = popup.getElement() && popup.getElement().querySelector('.leaflet-popup-content');
      if (!contenuto || attivi.has(popup)) return;

      // 1) I clic dentro il popup non arrivano alla mappa. Altrimenti, quando React sostituisce il
      //    pulsante premuto (es. "Rimuovi" -> modulo di conferma), Leaflet non trova più il pulsante
      //    nella pagina, crede che il clic sia sulla mappa vuota e chiude il popup.
      L.DomEvent.on(contenuto, 'click', L.DomEvent.stopPropagation);

      // 2) Se il contenuto cambia altezza, la mappa si sposta per tenere il popup nello schermo.
      let osservatore = null;
      let frame = 0;
      if (typeof ResizeObserver !== 'undefined') {
        osservatore = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            if (popup.isOpen()) popup.update();
          });
        });
        osservatore.observe(contenuto);
      }

      attivi.set(popup, () => {
        L.DomEvent.off(contenuto, 'click', L.DomEvent.stopPropagation);
        cancelAnimationFrame(frame);
        if (osservatore) osservatore.disconnect();
      });
    };

    const chiuso = ({ popup }) => {
      const togli = attivi.get(popup);
      if (togli) togli();
      attivi.delete(popup);
    };

    map.on('popupopen', aperto);
    map.on('popupclose', chiuso);
    return () => {
      map.off('popupopen', aperto);
      map.off('popupclose', chiuso);
      attivi.forEach((togli) => togli());
      attivi.clear();
    };
  }, [map]);

  return null;
}
