import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import {
  elencoSpiagge,
  meteoSpiaggia,
  aggiungiSpiaggia,
  cancellaSpiaggia,
  messaggioErrore,
  passwordRicordata,
  ricordaPassword,
  dimenticaPassword,
} from './api';
import './index.css';

// Fix marker icon issue with Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const formattaGradi = (t) => (typeof t === 'number' ? `${t.toFixed(1)} °C` : 'n.d.');
const formattaOra = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';

// Meteo di una spiaggia. Il componente viene montato solo quando il popup è aperto,
// quindi il meteo si chiede solo per le spiagge che l'utente guarda davvero.
export function MeteoSpiaggia({ id }) {
  const [stato, setStato] = useState({ caricamento: true });

  useEffect(() => {
    let attivo = true;
    meteoSpiaggia(id)
      .then((dati) => attivo && setStato({ dati }))
      .catch((errore) => attivo && setStato({ errore: messaggioErrore(errore) }));
    return () => {
      attivo = false;
    };
  }, [id]);

  if (stato.caricamento) return <p className="meteo-info">Caricamento meteo…</p>;
  if (stato.errore) return <p className="meteo-errore">{stato.errore}</p>;

  const { meteo, aggiornatoIl, avviso } = stato.dati;
  const vento = meteo.vento;
  return (
    <div className="meteo">
      {avviso && (
        <p className="meteo-avviso">
          {avviso} Mostro i dati delle {formattaOra(aggiornatoIl)}.
        </p>
      )}
      <p>
        <strong>Meteo:</strong> {meteo.descrizione || 'n.d.'}
      </p>
      <p>
        <strong>Temperatura:</strong> {formattaGradi(meteo.temperatura)}
        {typeof meteo.percepita === 'number' && ` (percepita ${formattaGradi(meteo.percepita)})`}
      </p>
      {vento && (
        <p>
          <strong>Vento:</strong> {vento.velocitaKmh} km/h{vento.direzione && ` da ${vento.direzione}`} –{' '}
          {vento.descrizione} (Beaufort {vento.beaufort})
          {typeof vento.raffiche === 'number' && `, raffiche fino a ${vento.raffiche} km/h`}
        </p>
      )}
      {typeof meteo.umidita === 'number' && (
        <p>
          <strong>Umidità:</strong> {meteo.umidita}%
        </p>
      )}
      {!avviso && <p className="meteo-info">Aggiornato alle {formattaOra(aggiornatoIl)}</p>}
    </div>
  );
}

function AddMarker({ onAdd }) {
  const [position, setPosition] = useState(null);

  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;
      setPosition({ latitude: lat, longitude: lng });
    },
  });

  if (position === null) return null;
  return (
    <Marker position={[position.latitude, position.longitude]}>
      <Popup>
        <AddBeachForm
          position={position}
          onAdd={async (dati, password) => {
            await onAdd(dati, password);
            setPosition(null); // spiaggia salvata: il marker temporaneo sparisce
          }}
        />
      </Popup>
    </Marker>
  );
}

function AddBeachForm({ onAdd, position }) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [bandieraBlu, setBandieraBlu] = useState(false);
  const [password, setPassword] = useState(passwordRicordata);
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      setErrore('Inserisci il nome della spiaggia e la località.');
      return;
    }
    setErrore('');
    setInvio(true);
    try {
      await onAdd({ ...position, name, location, bandiera_blu: bandieraBlu }, password);
      ricordaPassword(password);
    } catch (err) {
      if (err.response && err.response.status === 401) dimenticaPassword();
      setErrore(messaggioErrore(err));
      setInvio(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <label>
        Nome della Spiaggia:
        <input type="text" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Località:
        <input type="text" maxLength={100} value={location} onChange={(e) => setLocation(e.target.value)} />
      </label>
      <label id="bandiera_blu">
        Bandiera Blu
        <input type="checkbox" checked={bandieraBlu} onChange={(e) => setBandieraBlu(e.target.checked)} />
      </label>
      <label>
        Password:
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {errore && <p className="meteo-errore">{errore}</p>}
      <button type="submit" disabled={invio}>
        {invio ? 'Salvataggio…' : 'Aggiungi Spiaggia'}
      </button>
    </form>
  );
}

// Pulsante "Rimuovi" con conferma dentro il popup (niente finestre di dialogo del browser).
export function RimuoviSpiaggia({ beach, onRimossa }) {
  const [conferma, setConferma] = useState(false);
  const [password, setPassword] = useState(passwordRicordata);
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);

  if (!conferma) {
    return (
      <button type="button" className="pulsante-secondario" onClick={() => setConferma(true)}>
        Rimuovi
      </button>
    );
  }

  const annulla = () => {
    setConferma(false);
    setErrore('');
  };

  const rimuovi = async (e) => {
    e.preventDefault();
    setErrore('');
    setInvio(true);
    try {
      await cancellaSpiaggia(beach._id, password);
      ricordaPassword(password);
      onRimossa(beach._id); // il marker sparisce e con lui il popup
    } catch (err) {
      if (err.response && err.response.status === 401) dimenticaPassword();
      // Già cancellata (es. da un'altra scheda): la si toglie comunque dalla mappa.
      if (err.response && err.response.status === 404) return onRimossa(beach._id);
      setErrore(messaggioErrore(err));
      setInvio(false);
    }
  };

  return (
    <form className="conferma-rimozione" onSubmit={rimuovi}>
      <p>
        Rimuovere <strong>«{beach.name}»</strong>? L&apos;operazione non si può annullare.
      </p>
      <label>
        Password:
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {errore && <p className="meteo-errore">{errore}</p>}
      <div className="pulsanti">
        <button type="submit" className="pulsante-pericolo" disabled={invio || !password}>
          {invio ? 'Rimozione…' : 'Sì, rimuovi'}
        </button>
        <button type="button" className="pulsante-secondario" onClick={annulla} disabled={invio}>
          Annulla
        </button>
      </div>
    </form>
  );
}

function App() {
  const [beaches, setBeaches] = useState([]);
  const [erroreElenco, setErroreElenco] = useState('');

  // Elenco caricato una sola volta all'avvio: nessuna richiesta quando si sposta o si zooma la mappa.
  useEffect(() => {
    let attivo = true;
    elencoSpiagge()
      .then((dati) => attivo && setBeaches(Array.isArray(dati) ? dati : []))
      .catch((errore) => attivo && setErroreElenco(messaggioErrore(errore)));
    return () => {
      attivo = false;
    };
  }, []);

  const handleAddBeach = async (beach, password) => {
    const nuova = await aggiungiSpiaggia(beach, password);
    setBeaches((attuali) => [...attuali, nuova]);
  };

  const handleRemoveBeach = (id) => {
    setBeaches((attuali) => attuali.filter((b) => b._id !== id));
  };

  return (
    <div>
      <h1>BEACH SPOTTER</h1>
      {erroreElenco && <p className="banner-errore">{erroreElenco}</p>}
      <MapContainer center={[37.6, 13.6]} zoom={8} style={{ height: '600px', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        {beaches.map((beach) => (
          <Marker key={beach._id} position={[beach.latitude, beach.longitude]}>
            <Popup>
              <div>
                <h2>{beach.name}</h2>
                <p>Posizione: {beach.location}</p>
                <p>Bandiera Blu: {beach.bandiera_blu ? 'sì' : 'no'}</p>
                <MeteoSpiaggia id={beach._id} />
                <RimuoviSpiaggia beach={beach} onRimossa={handleRemoveBeach} />
              </div>
            </Popup>
          </Marker>
        ))}
        <AddMarker onAdd={handleAddBeach} />
      </MapContainer>
    </div>
  );
}

export default App;
