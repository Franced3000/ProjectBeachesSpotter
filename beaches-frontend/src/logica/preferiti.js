// Spiagge preferite: un elenco di id salvato nel browser (localStorage), quindi resta anche
// chiudendo la pagina ma vale solo per questo browser. Il backend non ne sa nulla.
import { useCallback, useEffect, useState } from 'react';

export const CHIAVE_PREFERITI = 'beach-spotter-preferiti';

// Legge gli id salvati; se il dato manca, è rovinato o il browser blocca localStorage, nessun preferito.
export function leggiPreferiti() {
  try {
    const dati = JSON.parse(localStorage.getItem(CHIAVE_PREFERITI));
    return Array.isArray(dati) ? [...new Set(dati.filter((id) => typeof id === 'string' && id))] : [];
  } catch {
    return [];
  }
}

export function salvaPreferiti(ids) {
  try {
    localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify(ids));
  } catch {
    // Spazio pieno o navigazione privata: i preferiti restano solo finché la pagina è aperta.
  }
}

export function usePreferiti() {
  const [preferiti, setPreferiti] = useState(leggiPreferiti);

  // Cambia l'elenco e lo salva subito.
  const aggiorna = useCallback((trasforma) => {
    setPreferiti((attuali) => {
      const nuovi = trasforma(attuali);
      if (nuovi === attuali) return attuali;
      salvaPreferiti(nuovi);
      return nuovi;
    });
  }, []);

  const alterna = useCallback(
    (id) => aggiorna((attuali) => (attuali.includes(id) ? attuali.filter((x) => x !== id) : [...attuali, id])),
    [aggiorna]
  );

  const togli = useCallback(
    (id) => aggiorna((attuali) => (attuali.includes(id) ? attuali.filter((x) => x !== id) : attuali)),
    [aggiorna]
  );

  // Tiene solo le spiagge che esistono ancora (per esempio rimosse da un altro dispositivo).
  const tieniSolo = useCallback(
    (idEsistenti) =>
      aggiorna((attuali) => {
        const esistenti = new Set(idEsistenti);
        const rimasti = attuali.filter((id) => esistenti.has(id));
        return rimasti.length === attuali.length ? attuali : rimasti;
      }),
    [aggiorna]
  );

  // Con due schede aperte, una stellina toccata in una si vede anche nell'altra.
  useEffect(() => {
    const quandoCambia = (e) => {
      if (e.key === CHIAVE_PREFERITI || e.key === null) setPreferiti(leggiPreferiti());
    };
    window.addEventListener('storage', quandoCambia);
    return () => window.removeEventListener('storage', quandoCambia);
  }, []);

  return { preferiti, alterna, togli, tieniSolo };
}
