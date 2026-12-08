import { useEffect, useState } from 'react';
import { valutaSpiaggia } from '../logica/valutaSpiaggia';
import { tempoTrascorso } from '../logica/tempo';
import { iconaMeteo } from '../logica/iconeMeteo';
import { modificaSpiaggia } from '../api';
import { IconaStato, FrecciaVento } from './Icone';
import FormSpiaggia from './FormSpiaggia';
import RimuoviSpiaggia from './RimuoviSpiaggia';
import PulsantePreferito from './PulsantePreferito';
import LinkIndicazioni from './LinkIndicazioni';

const gradi = (t) => (typeof t === 'number' ? `${Math.round(t)}°` : '–');

// Aggiorna "X min fa" ogni 30 secondi finché la card è aperta.
function useOra(intervalloMs = 30000) {
  const [ora, setOra] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setOra(Date.now()), intervalloMs);
    return () => clearInterval(id);
  }, [intervalloMs]);
  return ora;
}

export function FasciaStato({ stato }) {
  // Nel giallo l'etichetta è già il primo motivo: mostro solo gli altri.
  const altri = stato.livello === 'attenzione' ? stato.motivi.slice(1) : stato.motivi;
  return (
    <div className={`fascia fascia-${stato.livello}`}>
      <IconaStato livello={stato.livello} />
      <span>
        <strong>{stato.etichetta}</strong>
        {altri.length > 0 && <span className="motivi"> · {altri.join(' · ')}</span>}
      </span>
    </div>
  );
}

function Meteo({ dati, ora }) {
  if (!dati) return <p className="testo-secondario">Caricamento meteo…</p>;
  if (dati.errore) return <p className="messaggio-errore">{dati.errore}</p>;

  const { meteo, aggiornatoIl, avviso } = dati;
  const vento = meteo.vento;
  return (
    <>
      {avviso && <p className="avviso">{avviso}</p>}
      <div className="temperatura">
        <span className="icona-meteo" role="img" aria-label={meteo.descrizione || 'meteo'}>
          {iconaMeteo(meteo.codice, meteo.icona)}
        </span>
        <span className="gradi">{gradi(meteo.temperatura)}</span>
        <span className="descrizione">{meteo.descrizione}</span>
      </div>

      <dl className="riquadri">
        <div className="riquadro">
          <dt>Vento</dt>
          <dd>
            {vento ? (
              <>
                <span className="riga-vento">
                  <FrecciaVento gradi={vento.gradi} />
                  <span>
                    <strong>{Math.round(vento.velocitaKmh)}</strong> km/h
                  </span>
                </span>
                <span className="dettaglio">
                  {vento.direzione ? `da ${vento.direzione}` : ''} · {vento.descrizione}
                </span>
              </>
            ) : (
              'n.d.'
            )}
          </dd>
        </div>
        <div className="riquadro">
          <dt>Umidità</dt>
          <dd>
            <strong>{typeof meteo.umidita === 'number' ? `${meteo.umidita}%` : 'n.d.'}</strong>
          </dd>
        </div>
        <div className="riquadro">
          <dt>Percepita</dt>
          <dd>
            <strong>{gradi(meteo.percepita)}</strong>
          </dd>
        </div>
      </dl>

      <p className="aggiornato">
        Aggiornato <time dateTime={aggiornatoIl}>{tempoTrascorso(aggiornatoIl, ora)}</time>
      </p>
    </>
  );
}

export default function CardSpiaggia({
  beach,
  datiMeteo,
  onModificata,
  onRimossa,
  onDettagli,
  preferita = false,
  onAlternaPreferito,
}) {
  const ora = useOra();
  const [inModifica, setInModifica] = useState(false);
  const [confermaRimozione, setConfermaRimozione] = useState(false);
  const stato = valutaSpiaggia(datiMeteo && !datiMeteo.errore ? datiMeteo.meteo : null);

  return (
    <article className="card" aria-label={`${beach.name}: ${stato.etichetta}`}>
      <FasciaStato stato={stato} />
      <div className="card-corpo">
        <header className="card-intestazione">
          <div className="riga-titolo">
            <h2>{beach.name}</h2>
            <span className="azioni-titolo">
              <LinkIndicazioni beach={beach} />
              {onAlternaPreferito && (
                <PulsantePreferito nome={beach.name} preferita={preferita} onAlterna={() => onAlternaPreferito(beach._id)} />
              )}
            </span>
          </div>
          <p className="testo-secondario">{beach.location}</p>
          {beach.bandiera_blu && (
            <span className="badge-blu">
              <span aria-hidden="true">⚑</span> Bandiera Blu{beach.bandiera_blu_anno ? ` ${beach.bandiera_blu_anno}` : ''}
            </span>
          )}
        </header>

        {inModifica ? (
          <FormSpiaggia
            titolo="Modifica spiaggia"
            iniziali={beach}
            etichettaInvio="Salva modifiche"
            onAnnulla={() => setInModifica(false)}
            onInvia={async (dati, password) => {
              const aggiornata = await modificaSpiaggia(beach._id, dati, password);
              onModificata(aggiornata);
              setInModifica(false);
            }}
          />
        ) : (
          <>
            <Meteo dati={datiMeteo} ora={ora} />
            <div className="azioni azioni-card">
              {!confermaRimozione && onDettagli && (
                <button type="button" className="pulsante-primario" onClick={() => onDettagli(beach._id)}>
                  Dettagli
                </button>
              )}
              {!confermaRimozione && (
                <button type="button" className="pulsante-secondario" onClick={() => setInModifica(true)}>
                  Modifica
                </button>
              )}
              <RimuoviSpiaggia beach={beach} onRimossa={onRimossa} onConfermaAperta={setConfermaRimozione} />
            </div>
          </>
        )}
      </div>
    </article>
  );
}
