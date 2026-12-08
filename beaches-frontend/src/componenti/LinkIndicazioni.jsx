// Apre le indicazioni stradali di Google Maps verso la spiaggia, in una nuova scheda.
// "icona": piccolo, accanto alla stellina nella card; "pulsante": con la scritta, nella scheda.
import { linkIndicazioni } from '../logica/indicazioni';
import { IconaIndicazioni } from './Icone';

export default function LinkIndicazioni({ beach, variante = 'icona' }) {
  const href = linkIndicazioni(beach);
  if (!href) return null;
  const descrizione = `Indicazioni per «${beach.name}» su Google Maps (si apre in una nuova scheda)`;
  const comuni = { href, target: '_blank', rel: 'noopener noreferrer' };

  if (variante === 'pulsante') {
    return (
      <a {...comuni} className="pulsante-indicazioni" aria-label={descrizione}>
        <IconaIndicazioni />
        Indicazioni su Google Maps
      </a>
    );
  }
  return (
    <a {...comuni} className="link-indicazioni" aria-label={descrizione} title="Indicazioni su Google Maps">
      <IconaIndicazioni />
    </a>
  );
}
