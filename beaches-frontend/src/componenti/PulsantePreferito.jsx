// Stellina per aggiungere o togliere una spiaggia dai preferiti (nella card e nella scheda).
import { IconaStella } from './Icone';

export default function PulsantePreferito({ nome, preferita, onAlterna }) {
  const etichetta = preferita ? `Togli «${nome}» dai preferiti` : `Aggiungi «${nome}» ai preferiti`;
  return (
    <button
      type="button"
      className={preferita ? 'pulsante-preferito attivo' : 'pulsante-preferito'}
      aria-label={etichetta}
      title={preferita ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}
      onClick={onAlterna}
    >
      <IconaStella piena={preferita} />
    </button>
  );
}
