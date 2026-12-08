import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { elencoSpiagge, meteoTutte, aggiungiSpiaggia, messaggioErrore } from './api';
import { valutaSpiaggia } from './logica/valutaSpiaggia';
import { iconaMarker } from './componenti/iconaMarker';
import CardSpiaggia from './componenti/CardSpiaggia';
import AggiuntaSpiaggia from './componenti/AggiuntaSpiaggia';
import AdattaPopup from './componenti/AdattaPopup';
import SchedaDettaglio from './componenti/SchedaDettaglio';
import './index.css';

// Icona predefinita di Leaflet (usata per il segnaposto di una nuova spiaggia).
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

// Il meteo viene ricaricato tornando sulla scheda solo se ha più di 10 minuti (come la cache del backend).
const RICARICA_METEO_DOPO_MS = 10 * 60 * 1000;

// Telefono/tablet senza mouse: si aggiunge con la pressione lunga invece del doppio clic.
function soloTouch() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches;
}

export function SuggerimentoMappa() {
  const [touch] = useState(soloTouch);
  return (
    <p className="suggerimento-mappa">
      {touch ? 'Tieni premuto sulla mappa per aggiungere una spiaggia' : 'Doppio clic per aggiungere una spiaggia'}
    </p>
  );
}

// Margine in alto (px) lasciato libero quando la mappa si sposta per mostrare un popup: lo spazio
// dei pulsanti dello zoom. L'altezza massima delle card in index.css (--popup-altezza-max) ne tiene conto.
export const PADDING_POPUP_ALTO_SINISTRA = [16, 84];

// Un clic o doppio clic su un marker non deve arrivare alla mappa (niente segnaposto, niente zoom).
const fermaPropagazione = (e) => L.DomEvent.stopPropagation(e);
const EVENTI_MARKER = { click: fermaPropagazione, dblclick: fermaPropagazione };

export default function App() {
  const [beaches, setBeaches] = useState([]);
  const [meteo, setMeteo] = useState({}); // id spiaggia -> risultato del backend
  const [erroreElenco, setErroreElenco] = useState('');
  const [erroreMeteo, setErroreMeteo] = useState('');
  const [dettaglioId, setDettaglioId] = useState(null); // spiaggia aperta nella scheda di dettaglio
  const meteoCaricatoIl = useRef(0);
  const mappaRef = useRef(null);

  const caricaMeteo = useCallback(async () => {
    try {
      setMeteo(await meteoTutte());
      setErroreMeteo('');
      meteoCaricatoIl.current = Date.now();
    } catch (errore) {
      setErroreMeteo(messaggioErrore(errore));
    }
  }, []);

  // All'avvio: elenco e meteo (una richiesta ciascuno). Spostare o zoomare la mappa non fa richieste.
  useEffect(() => {
    let attivo = true;
    elencoSpiagge()
      .then((dati) => attivo && setBeaches(Array.isArray(dati) ? dati : []))
      .catch((errore) => attivo && setErroreElenco(messaggioErrore(errore)));
    caricaMeteo();
    return () => {
      attivo = false;
    };
  }, [caricaMeteo]);

  // Tornando sulla scheda dopo un po', aggiorna il meteo.
  useEffect(() => {
    const quandoVisibile = () => {
      if (document.visibilityState === 'visible' && Date.now() - meteoCaricatoIl.current > RICARICA_METEO_DOPO_MS) {
        caricaMeteo();
      }
    };
    document.addEventListener('visibilitychange', quandoVisibile);
    return () => document.removeEventListener('visibilitychange', quandoVisibile);
  }, [caricaMeteo]);

  const aggiungi = async (spiaggia, password) => {
    const nuova = await aggiungiSpiaggia(spiaggia, password);
    setBeaches((attuali) => [...attuali, nuova]);
    caricaMeteo(); // per colorare subito anche il nuovo marker
  };
  const sostituisci = (aggiornata) =>
    setBeaches((attuali) => attuali.map((b) => (b._id === aggiornata._id ? { ...b, ...aggiornata } : b)));
  const rimuovi = (id) => setBeaches((attuali) => attuali.filter((b) => b._id !== id));

  // "Dettagli" nella card: chiude il popup e apre la scheda.
  const apriDettagli = useCallback((id) => {
    if (mappaRef.current) mappaRef.current.closePopup();
    setDettaglioId(id);
  }, []);
  const chiudiDettagli = useCallback(() => {
    setDettaglioId(null);
    if (mappaRef.current) mappaRef.current.getContainer().focus();
  }, []);
  const spiaggiaAperta = dettaglioId ? beaches.find((b) => b._id === dettaglioId) : null;

  return (
    <div className="pagina">
      <header className="intestazione">
        <h1>Beach Spotter</h1>
      </header>
      {erroreElenco && (
        <p className="banner-errore" role="alert">
          {erroreElenco}
        </p>
      )}
      {!erroreElenco && erroreMeteo && (
        <p className="banner-errore" role="alert">
          Meteo non disponibile: {erroreMeteo}
        </p>
      )}
      <div className="contenitore-mappa">
        <MapContainer center={[37.6, 13.6]} zoom={8} doubleClickZoom={false} className="mappa" ref={mappaRef}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          {beaches.map((beach) => {
            const dati = meteo[beach._id];
            const stato = valutaSpiaggia(dati && !dati.errore ? dati.meteo : null);
            return (
              <Marker
                key={beach._id}
                position={[beach.latitude, beach.longitude]}
                icon={iconaMarker(stato.livello)}
                title={`${beach.name}: ${stato.etichetta}`}
                bubblingMouseEvents={false}
                eventHandlers={EVENTI_MARKER}
              >
                <Popup
                  className="popup-card"
                  maxWidth={320}
                  minWidth={260}
                  autoPanPadding={[16, 16]}
                  autoPanPaddingTopLeft={PADDING_POPUP_ALTO_SINISTRA}
                >
                  <CardSpiaggia
                    beach={beach}
                    datiMeteo={dati}
                    onModificata={sostituisci}
                    onRimossa={rimuovi}
                    onDettagli={apriDettagli}
                  />
                </Popup>
              </Marker>
            );
          })}
          <AggiuntaSpiaggia onAggiungi={aggiungi} />
          <AdattaPopup />
        </MapContainer>
        <SuggerimentoMappa />
      </div>
      {spiaggiaAperta && (
        <SchedaDettaglio beach={spiaggiaAperta} datiMeteo={meteo[spiaggiaAperta._id]} onChiudi={chiudiDettagli} />
      )}
    </div>
  );
}
