// Pannello "Preferiti": le spiagge preferite con lo stato di oggi; cliccandone una la mappa
// si sposta lì e si apre la sua card. Sotto il pulsante in alto su desktop, a tutta larghezza su telefono.
import { useCallback, useEffect, useRef } from 'react';
import { valutaSpiaggia } from '../logica/valutaSpiaggia';
import { IconaStato } from './Icone';
import PulsantePreferito from './PulsantePreferito';

export default function ElencoPreferiti({ spiagge, meteo, onScegli, onTogli, onChiudi, pulsanteApertura }) {
  const pannello = useRef(null);
  const chiudiRef = useRef(null);

  // Chiuso con Esc o con la X, il focus torna sul pulsante "Preferiti".
  const chiudiDaTastiera = useCallback(() => {
    onChiudi();
    if (pulsanteApertura && pulsanteApertura.current) pulsanteApertura.current.focus();
  }, [onChiudi, pulsanteApertura]);

  // All'apertura il focus va su Chiudi.
  useEffect(() => {
    if (chiudiRef.current) chiudiRef.current.focus();
  }, []);

  // Esc o un clic fuori dal pannello lo chiudono.
  useEffect(() => {
    const tasto = (e) => {
      if (e.key === 'Escape') chiudiDaTastiera();
    };
    const fuori = (e) => {
      const dentro = pannello.current && pannello.current.contains(e.target);
      const sulPulsante = pulsanteApertura && pulsanteApertura.current && pulsanteApertura.current.contains(e.target);
      if (!dentro && !sulPulsante) onChiudi();
    };
    document.addEventListener('keydown', tasto);
    document.addEventListener('pointerdown', fuori);
    return () => {
      document.removeEventListener('keydown', tasto);
      document.removeEventListener('pointerdown', fuori);
    };
  }, [onChiudi, chiudiDaTastiera, pulsanteApertura]);

  const ordinate = [...spiagge].sort((a, b) => a.name.localeCompare(b.name, 'it'));

  return (
    <div ref={pannello} id="pannello-preferiti" className="pannello-preferiti card" role="dialog" aria-labelledby="titolo-preferiti">
      <div className="pannello-testa">
        <h2 id="titolo-preferiti">Preferiti</h2>
        <button ref={chiudiRef} type="button" className="pulsante-chiudi" onClick={chiudiDaTastiera} aria-label="Chiudi i preferiti">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="pannello-corpo">
        {ordinate.length === 0 ? (
          <p className="testo-secondario">
            Non hai ancora spiagge preferite. Apri la card di una spiaggia e tocca la stella accanto al nome.
          </p>
        ) : (
          <ul className="elenco-preferiti">
            {ordinate.map((beach) => {
              const dati = meteo[beach._id];
              const stato = valutaSpiaggia(dati && !dati.errore ? dati.meteo : null);
              return (
                <li key={beach._id} className="voce-preferito">
                  <button
                    type="button"
                    className="apri-preferito"
                    onClick={() => onScegli(beach._id)}
                    aria-label={`${beach.name}, ${beach.location}: ${stato.etichetta}. Mostra sulla mappa`}
                  >
                    <strong>{beach.name}</strong>
                    <span className="testo-secondario">{beach.location}</span>
                    <span className={`chip-stato chip-${stato.livello}`}>
                      <IconaStato livello={stato.livello} />
                      {stato.etichetta}
                    </span>
                  </button>
                  <PulsantePreferito nome={beach.name} preferita onAlterna={() => onTogli(beach._id)} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
