// Scheda di dettaglio di una spiaggia: meteo attuale completo e previsioni dei prossimi 5 giorni.
// Pannello laterale su desktop, a tutto schermo su telefono (vedi .scheda in index.css).
import { useEffect, useRef, useState } from 'react';
import { valutaSpiaggia } from '../logica/valutaSpiaggia';
import { preparaPrevisioni, oraLocale } from '../logica/previsioni';
import { tempoTrascorso } from '../logica/tempo';
import { iconaMeteo } from '../logica/iconeMeteo';
import { previsioniSpiaggia, messaggioErrore } from '../api';
import { IconaStato, FrecciaVento } from './Icone';
import { FasciaStato } from './CardSpiaggia';
import PulsantePreferito from './PulsantePreferito';
import LinkIndicazioni from './LinkIndicazioni';

const gradi = (t) => (typeof t === 'number' ? `${Math.round(t)}°` : '–');
const kmh = (v) => (typeof v === 'number' ? Math.round(v) : '–');

function Riquadro({ titolo, children, largo = false }) {
  return (
    <div className={largo ? 'riquadro riquadro-largo' : 'riquadro'}>
      <dt>{titolo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function MeteoAttuale({ dati }) {
  if (!dati) return <p className="testo-secondario">Caricamento meteo…</p>;
  if (dati.errore) return <p className="messaggio-errore">{dati.errore}</p>;

  const { meteo, aggiornatoIl, avviso } = dati;
  const vento = meteo.vento;
  const fuso = meteo.fusoOrarioSec || 0;
  return (
    <section className="sezione" aria-labelledby="titolo-meteo-attuale">
      <h3 id="titolo-meteo-attuale">Adesso</h3>
      {avviso && <p className="avviso">{avviso}</p>}
      <div className="temperatura">
        <span className="icona-meteo" role="img" aria-label={meteo.descrizione || 'meteo'}>
          {iconaMeteo(meteo.codice, meteo.icona)}
        </span>
        <span className="gradi">{gradi(meteo.temperatura)}</span>
        <span className="descrizione">
          {meteo.descrizione}
          {typeof meteo.minima === 'number' && ` · min ${gradi(meteo.minima)} / max ${gradi(meteo.massima)}`}
        </span>
      </div>

      <dl className="riquadri riquadri-dettaglio">
        <Riquadro titolo="Vento" largo>
          {vento ? (
            <>
              <span className="riga-vento">
                <FrecciaVento gradi={vento.gradi} />
                <span>
                  <strong>{kmh(vento.velocitaKmh)}</strong> km/h
                  {vento.direzione && <> da {vento.direzione}</>}
                </span>
              </span>
              <span className="dettaglio">
                Beaufort {vento.beaufort} · {vento.descrizione}
                {typeof vento.raffiche === 'number' && ` · raffiche ${kmh(vento.raffiche)} km/h`}
              </span>
            </>
          ) : (
            'n.d.'
          )}
        </Riquadro>
        <Riquadro titolo="Percepita">
          <strong>{gradi(meteo.percepita)}</strong>
        </Riquadro>
        <Riquadro titolo="Umidità">
          <strong>{typeof meteo.umidita === 'number' ? `${meteo.umidita}%` : 'n.d.'}</strong>
        </Riquadro>
        <Riquadro titolo="Nuvole">
          <strong>{typeof meteo.nuvolosita === 'number' ? `${meteo.nuvolosita}%` : 'n.d.'}</strong>
        </Riquadro>
        <Riquadro titolo="Pressione">
          <strong>{typeof meteo.pressione === 'number' ? meteo.pressione : 'n.d.'}</strong>
          {typeof meteo.pressione === 'number' && ' hPa'}
        </Riquadro>
        <Riquadro titolo="Visibilità">
          <strong>{typeof meteo.visibilitaKm === 'number' ? meteo.visibilitaKm : 'n.d.'}</strong>
          {typeof meteo.visibilitaKm === 'number' && ' km'}
        </Riquadro>
        {(meteo.alba || meteo.tramonto) && (
          <Riquadro titolo="Alba e tramonto">
            <strong>{oraLocale(meteo.alba, fuso)}</strong> – <strong>{oraLocale(meteo.tramonto, fuso)}</strong>
          </Riquadro>
        )}
      </dl>
      <p className="aggiornato">
        Aggiornato <time dateTime={aggiornatoIl}>{tempoTrascorso(aggiornatoIl)}</time>
      </p>
    </section>
  );
}

function Giorno({ giorno, migliore }) {
  const { etichetta, stato, ventoMassimo: vento } = giorno;
  const altri = stato.livello === 'attenzione' ? stato.motivi.slice(1) : stato.motivi;
  return (
    <li className={migliore ? 'giorno giorno-migliore' : 'giorno'} aria-label={`${etichetta.completa}: ${stato.etichetta}`}>
      <div className="giorno-intestazione">
        <span className="giorno-nome">
          <strong>{etichetta.nome}</strong> <span className="testo-secondario">{etichetta.data}</span>
        </span>
        {migliore && (
          <span className="badge-migliore">
            <span aria-hidden="true">★</span> Giorno migliore
          </span>
        )}
      </div>

      <div className="giorno-dati">
        <span className="icona-giorno" role="img" aria-label={giorno.descrizione || 'meteo'}>
          {iconaMeteo(giorno.codice, giorno.icona)}
        </span>
        <span className="giorno-temperature">
          <span className="sr-solo">minima </span>
          <span className="testo-secondario">{gradi(giorno.minima)}</span>
          <span aria-hidden="true"> / </span>
          <span className="sr-solo"> massima </span>
          <strong>{gradi(giorno.massima)}</strong>
        </span>
        <span className="giorno-vento">
          {vento ? (
            <>
              <FrecciaVento gradi={vento.gradi} dimensione={22} />
              <span>
                {kmh(vento.velocitaKmh)} km/h{vento.direzione && ` ${vento.direzione}`}
              </span>
            </>
          ) : (
            <span className="testo-secondario">vento n.d.</span>
          )}
        </span>
        <span className="giorno-pioggia">
          <span aria-hidden="true">💧</span>
          <span className="sr-solo">probabilità di pioggia </span>
          {typeof giorno.probabilitaPioggia === 'number' ? `${giorno.probabilitaPioggia}%` : 'n.d.'}
        </span>
      </div>

      <div className={`chip-stato chip-${stato.livello}`}>
        <IconaStato livello={stato.livello} />
        <span>
          <strong>{stato.etichetta}</strong>
          {altri.length > 0 && <span className="motivi"> · {altri.join(' · ')}</span>}
        </span>
      </div>
      {giorno.parziale && <p className="nota">Previsione parziale: restano poche ore di dati per questo giorno.</p>}
    </li>
  );
}

function Previsioni({ beachId }) {
  const [stato, setStato] = useState({ caricamento: true });

  useEffect(() => {
    let attivo = true;
    setStato({ caricamento: true });
    previsioniSpiaggia(beachId)
      .then((dati) => attivo && setStato({ dati, ...preparaPrevisioni(dati.previsioni) }))
      .catch((errore) => attivo && setStato({ errore: messaggioErrore(errore) }));
    return () => {
      attivo = false;
    };
  }, [beachId]);

  let contenuto;
  if (stato.caricamento) contenuto = <p className="testo-secondario">Caricamento previsioni…</p>;
  else if (stato.errore) contenuto = <p className="messaggio-errore">{stato.errore}</p>;
  else if (!stato.giorni.length) contenuto = <p className="testo-secondario">Nessuna previsione disponibile.</p>;
  else {
    const migliore = stato.giorni[stato.migliore];
    contenuto = (
      <>
        {stato.dati.avviso && <p className="avviso">{stato.dati.avviso}</p>}
        <p className={migliore ? 'riepilogo-migliore' : 'riepilogo-migliore riepilogo-nessuno'}>
          {migliore ? (
            <>
              <span aria-hidden="true">★ </span>Il giorno migliore per andare in spiaggia:{' '}
              <strong>{migliore.etichetta.completa}</strong>
              {['Oggi', 'Domani'].includes(migliore.etichetta.nome) && ` (${migliore.etichetta.nome.toLowerCase()})`}
            </>
          ) : (
            'Nei prossimi giorni non c\'è un giorno adatto per il mare.'
          )}
        </p>
        <ol className="giorni">
          {stato.giorni.map((g, i) => (
            <Giorno key={g.data} giorno={g} migliore={i === stato.migliore} />
          ))}
        </ol>
        <p className="aggiornato">
          Previsioni aggiornate <time dateTime={stato.dati.aggiornatoIl}>{tempoTrascorso(stato.dati.aggiornatoIl)}</time>
        </p>
      </>
    );
  }

  return (
    <section className="sezione" aria-labelledby="titolo-previsioni">
      <h3 id="titolo-previsioni">Prossimi 5 giorni</h3>
      {contenuto}
    </section>
  );
}

export default function SchedaDettaglio({ beach, datiMeteo, onChiudi, preferita = false, onAlternaPreferito }) {
  const chiudiRef = useRef(null);
  const stato = valutaSpiaggia(datiMeteo && !datiMeteo.errore ? datiMeteo.meteo : null);

  // All'apertura il focus va sul pulsante Chiudi; Esc chiude la scheda.
  useEffect(() => {
    if (chiudiRef.current) chiudiRef.current.focus();
    const tasto = (e) => {
      if (e.key === 'Escape') onChiudi();
    };
    document.addEventListener('keydown', tasto);
    return () => document.removeEventListener('keydown', tasto);
  }, [beach._id, onChiudi]);

  return (
    <aside className="scheda card" role="dialog" aria-labelledby="titolo-scheda">
      <div className="scheda-testa">
        <FasciaStato stato={stato} />
        <button ref={chiudiRef} type="button" className="pulsante-chiudi" onClick={onChiudi} aria-label="Chiudi i dettagli">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="card-corpo scheda-corpo">
        <header className="card-intestazione">
          <div className="riga-titolo">
            <h2 id="titolo-scheda">{beach.name}</h2>
            {onAlternaPreferito && (
              <PulsantePreferito nome={beach.name} preferita={preferita} onAlterna={() => onAlternaPreferito(beach._id)} />
            )}
          </div>
          <p className="testo-secondario">{beach.location}</p>
          {beach.bandiera_blu && (
            <span className="badge-blu">
              <span aria-hidden="true">⚑</span> Bandiera Blu{beach.bandiera_blu_anno ? ` ${beach.bandiera_blu_anno}` : ''}
            </span>
          )}
          <LinkIndicazioni beach={beach} variante="pulsante" />
        </header>
        <MeteoAttuale dati={datiMeteo} />
        <Previsioni beachId={beach._id} />
      </div>
    </aside>
  );
}
