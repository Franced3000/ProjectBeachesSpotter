import { useEffect, useRef, useState } from 'react';
import { cancellaSpiaggia, messaggioErrore, passwordRicordata, ricordaPassword, dimenticaPassword } from '../api';

// Pulsante "Rimuovi" (poco in evidenza) con conferma dentro la card: niente finestre del browser.
export default function RimuoviSpiaggia({ beach, onRimossa, onConfermaAperta }) {
  const [conferma, setConferma] = useState(false);
  const [password, setPassword] = useState(passwordRicordata);
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);
  const modulo = useRef(null);

  // Aperta la conferma: la card scorre fino ai pulsanti (sugli schermi piccoli resterebbero
  // sotto il bordo) e il cursore va nel campo password. Niente scrollIntoView/focus semplice:
  // farebbero scorrere anche il contenitore della mappa, che deve restare fermo.
  useEffect(() => {
    if (!conferma || !modulo.current) return;
    const corpo = modulo.current.closest('.card-corpo');
    if (corpo) corpo.scrollTop = corpo.scrollHeight;
    const campo = modulo.current.querySelector('input');
    if (campo) campo.focus({ preventScroll: true });
  }, [conferma]);

  const apri = (valore) => {
    setConferma(valore);
    setErrore('');
    if (onConfermaAperta) onConfermaAperta(valore);
  };

  if (!conferma) {
    return (
      <button type="button" className="pulsante-testo pulsante-rimuovi" onClick={() => apri(true)}>
        Rimuovi
      </button>
    );
  }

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
    <form ref={modulo} className="conferma-rimozione" onSubmit={rimuovi}>
      <p>
        Rimuovere per sempre <strong>«{beach.name}»</strong>?
      </p>
      <label className="riga-password">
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
        <button type="submit" className="pulsante-pericolo" disabled={invio || !password}>
          {invio ? 'Rimozione…' : 'Sì, rimuovi'}
        </button>
        <button type="button" className="pulsante-testo" onClick={() => apri(false)} disabled={invio}>
          Annulla
        </button>
      </div>
    </form>
  );
}
