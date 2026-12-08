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
import ElencoPreferiti from './componenti/ElencoPreferiti';
import GruppoMarker from './componenti/GruppoMarker';
import { IconaStella } from './componenti/Icone';
import { usePreferiti } from './logica/preferiti';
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

// Testo mostrato passando sul marker.
const titoloMarker = (beach, stato, preferita) =>
  `${beach.name}: ${stato.etichetta}${preferita ? ' · tra i preferiti' : ''}`;
const statoDi = (dati) => valutaSpiaggia(dati && !dati.errore ? dati.meteo : null);

// Zoom minimo quando si va su una spiaggia scelta dai preferiti.
export const ZOOM_SPIAGGIA = 11;

// Filtro "Solo Bandiera Blu", ricordato dal browser come i preferiti.
export const CHIAVE_FILTRO_BANDIERA_BLU = 'beach-spotter-solo-bandiera-blu';
const leggiFiltro = () => {
  try {
    return localStorage.getItem(CHIAVE_FILTRO_BANDIERA_BLU) === 'si';
  } catch {
    return false;
  }
};
const salvaFiltro = (attivo) => {
  try {
    if (attivo) localStorage.setItem(CHIAVE_FILTRO_BANDIERA_BLU, 'si');
    else localStorage.removeItem(CHIAVE_FILTRO_BANDIERA_BLU);
  } catch {
    // Navigazione privata o spazio pieno: il filtro vale solo finché la pagina è aperta.
  }
};

const menoMovimento = () =>
  typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const [beaches, setBeaches] = useState([]);
  const [meteo, setMeteo] = useState({}); // id spiaggia -> risultato del backend
  const [erroreElenco, setErroreElenco] = useState('');
  const [erroreMeteo, setErroreMeteo] = useState('');
  const [dettaglioId, setDettaglioId] = useState(null); // spiaggia aperta nella scheda di dettaglio
  const [pannelloPreferiti, setPannelloPreferiti] = useState(false);
  const [soloBandieraBlu, setSoloBandieraBlu] = useState(leggiFiltro);
  const [daMostrare, setDaMostrare] = useState(null); // spiaggia scelta dai preferiti, da raggiungere sulla mappa
  const { preferiti, alterna: alternaPreferito, togli: togliPreferito, tieniSolo } = usePreferiti();
  const meteoCaricatoIl = useRef(0);
  const mappaRef = useRef(null);
  const markerRef = useRef(new Map()); // id spiaggia -> marker di Leaflet
  const gruppoRef = useRef(null); // gruppo che raggruppa i marker vicini
  const pulsantePreferitiRef = useRef(null);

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
      .then((dati) => {
        if (!attivo || !Array.isArray(dati)) return;
        setBeaches(dati);
        tieniSolo(dati.map((b) => b._id)); // via dai preferiti le spiagge che non esistono più
      })
      .catch((errore) => attivo && setErroreElenco(messaggioErrore(errore)));
    caricaMeteo();
    return () => {
      attivo = false;
    };
  }, [caricaMeteo, tieniSolo]);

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
  const rimuovi = (id) => {
    setBeaches((attuali) => attuali.filter((b) => b._id !== id));
    togliPreferito(id);
  };

  // "Dettagli" nella card: chiude il popup e apre la scheda.
  const apriDettagli = useCallback((id) => {
    if (mappaRef.current) mappaRef.current.closePopup();
    setPannelloPreferiti(false);
    setDettaglioId(id);
  }, []);
  const chiudiDettagli = useCallback(() => {
    setDettaglioId(null);
    if (mappaRef.current) mappaRef.current.getContainer().focus();
  }, []);
  const spiaggiaAperta = dettaglioId ? beaches.find((b) => b._id === dettaglioId) : null;

  // Pulsante "Preferiti": apre o chiude l'elenco (e chiude la scheda di dettaglio, che starebbe sopra).
  const alternaPannello = () => {
    setDettaglioId(null);
    setPannelloPreferiti((aperto) => !aperto);
  };
  const chiudiPannello = useCallback(() => setPannelloPreferiti(false), []);

  // Scelta una spiaggia dall'elenco: la mappa si sposta lì e si apre la sua card. Se il filtro
  // la nasconde, il filtro si spegne; il viaggio parte appena il suo marker è sulla mappa.
  const mostraSuMappa = useCallback(
    (id) => {
      setPannelloPreferiti(false);
      setDettaglioId(null);
      const spiaggia = beaches.find((b) => b._id === id);
      if (soloBandieraBlu && spiaggia && !spiaggia.bandiera_blu) {
        setSoloBandieraBlu(false);
        salvaFiltro(false);
      }
      setDaMostrare(id);
    },
    [beaches, soloBandieraBlu]
  );

  useEffect(() => {
    if (!daMostrare) return;
    const mappa = mappaRef.current;
    const marker = markerRef.current.get(daMostrare);
    if (!mappa || !marker) return; // il marker arriva al prossimo render
    setDaMostrare(null);
    const gruppo = gruppoRef.current;
    // Dentro un gruppo il marker non è sulla mappa: il gruppo si apre fino a mostrarlo.
    const apri = () => {
      if (gruppo && gruppo.getVisibleParent(marker) !== marker) gruppo.zoomToShowLayer(marker, () => marker.openPopup());
      else marker.openPopup();
    };
    const zoom = Math.max(mappa.getZoom(), ZOOM_SPIAGGIA);
    mappa.closePopup();
    if (menoMovimento()) {
      mappa.setView(marker.getLatLng(), zoom, { animate: false });
      apri();
      return;
    }
    mappa.once('moveend', apri);
    mappa.flyTo(marker.getLatLng(), zoom, { duration: 0.8 });
  }, [daMostrare, soloBandieraBlu, beaches]);

  const alternaFiltro = () => {
    const attivo = !soloBandieraBlu;
    setSoloBandieraBlu(attivo);
    salvaFiltro(attivo);
  };
  const spiaggeVisibili = soloBandieraBlu ? beaches.filter((b) => b.bandiera_blu) : beaches;

  const spiaggePreferite = beaches.filter((b) => preferiti.includes(b._id));

  // react-leaflet imposta il titolo del marker solo alla creazione: quando arriva il meteo o cambia
  // un preferito lo aggiorniamo noi (anche nelle opzioni, che Leaflet riusa se cambia l'icona).
  useEffect(() => {
    for (const beach of beaches) {
      const marker = markerRef.current.get(beach._id);
      if (!marker) continue;
      const titolo = titoloMarker(beach, statoDi(meteo[beach._id]), preferiti.includes(beach._id));
      marker.options.title = titolo;
      const elemento = marker.getElement();
      if (elemento && elemento.title !== titolo) elemento.title = titolo;
    }
  }, [beaches, meteo, preferiti]);

  return (
    <div className="pagina">
      <header className="intestazione">
        <button
          type="button"
          className="pulsante-filtro"
          aria-pressed={soloBandieraBlu}
          aria-label="Solo Bandiera Blu"
          title={soloBandieraBlu ? 'Mostra tutte le spiagge' : 'Mostra solo le spiagge Bandiera Blu'}
          onClick={alternaFiltro}
        >
          <span aria-hidden="true">⚑</span>
          <span className="etichetta-filtro">Solo Bandiera Blu</span>
        </button>
        <h1>Beach Spotter</h1>
        <button
          ref={pulsantePreferitiRef}
          type="button"
          className="pulsante-preferiti"
          aria-expanded={pannelloPreferiti}
          aria-controls="pannello-preferiti"
          aria-label={`Preferiti (${spiaggePreferite.length})`}
          onClick={alternaPannello}
        >
          <IconaStella piena dimensione={20} />
          <span className="etichetta-preferiti">Preferiti</span>
          <span className="conteggio-preferiti">{spiaggePreferite.length}</span>
        </button>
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
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          <GruppoMarker ref={gruppoRef}>
          {spiaggeVisibili.map((beach) => {
            const dati = meteo[beach._id];
            const stato = statoDi(dati);
            const preferita = preferiti.includes(beach._id);
            return (
              <Marker
                key={beach._id}
                ref={(m) => {
                  if (m) markerRef.current.set(beach._id, m);
                  else markerRef.current.delete(beach._id);
                }}
                position={[beach.latitude, beach.longitude]}
                icon={iconaMarker(stato.livello, preferita)}
                title={titoloMarker(beach, stato, preferita)}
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
                    preferita={preferita}
                    onAlternaPreferito={alternaPreferito}
                  />
                </Popup>
              </Marker>
            );
          })}
          </GruppoMarker>
          <AggiuntaSpiaggia onAggiungi={aggiungi} />
          <AdattaPopup />
        </MapContainer>
        <SuggerimentoMappa />
        {pannelloPreferiti && (
          <ElencoPreferiti
            spiagge={spiaggePreferite}
            meteo={meteo}
            onScegli={mostraSuMappa}
            onTogli={togliPreferito}
            onChiudi={chiudiPannello}
            pulsanteApertura={pulsantePreferitiRef}
          />
        )}
      </div>
      {spiaggiaAperta && (
        <SchedaDettaglio
          beach={spiaggiaAperta}
          datiMeteo={meteo[spiaggiaAperta._id]}
          onChiudi={chiudiDettagli}
          preferita={preferiti.includes(spiaggiaAperta._id)}
          onAlternaPreferito={alternaPreferito}
        />
      )}
    </div>
  );
}
