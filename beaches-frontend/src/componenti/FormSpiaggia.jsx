import { useState } from 'react';
import { messaggioErrore, passwordRicordata, ricordaPassword, dimenticaPassword } from '../api';

// Modulo usato sia per aggiungere sia per modificare una spiaggia.
// onInvia(dati, password) deve restituire una Promise; se fallisce, l'errore viene mostrato.
export default function FormSpiaggia({ iniziali = {}, titolo, etichettaInvio, onInvia, onAnnulla }) {
  const [name, setName] = useState(iniziali.name || '');
  const [location, setLocation] = useState(iniziali.location || '');
  const [bandieraBlu, setBandieraBlu] = useState(Boolean(iniziali.bandiera_blu));
  const [password, setPassword] = useState(passwordRicordata);
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);

  const invia = async (e) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      setErrore('Inserisci il nome della spiaggia e la località.');
      return;
    }
    if (!password) {
      setErrore('Inserisci la password per salvare.');
      return;
    }
    setErrore('');
    setInvio(true);
    try {
      await onInvia({ name, location, bandiera_blu: bandieraBlu }, password);
      ricordaPassword(password);
    } catch (err) {
      if (err.response && err.response.status === 401) dimenticaPassword();
      setErrore(messaggioErrore(err));
      setInvio(false);
    }
  };

  return (
    <form className="form-spiaggia" onSubmit={invia} noValidate>
      {titolo && <h3>{titolo}</h3>}
      <label>
        Nome della spiaggia
        <input type="text" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Località
        <input type="text" maxLength={100} value={location} onChange={(e) => setLocation(e.target.value)} />
      </label>
      <label className="riga-casella">
        <input type="checkbox" checked={bandieraBlu} onChange={(e) => setBandieraBlu(e.target.checked)} />
        Bandiera Blu
      </label>
      <label>
        Password
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {errore && (
        <p className="messaggio-errore" role="alert">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="submit" className="pulsante-primario" disabled={invio}>
          {invio ? 'Salvataggio…' : etichettaInvio}
        </button>
        {onAnnulla && (
          <button type="button" className="pulsante-testo" onClick={onAnnulla} disabled={invio}>
            Annulla
          </button>
        )}
      </div>
    </form>
  );
}
