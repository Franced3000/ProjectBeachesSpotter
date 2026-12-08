// "Aggiornato X min fa" a partire da una data ISO.
export function tempoTrascorso(iso, ora = Date.now()) {
  const istante = Date.parse(iso);
  if (Number.isNaN(istante)) return '';
  const minuti = Math.floor(Math.max(0, ora - istante) / 60000);
  if (minuti < 1) return 'adesso';
  if (minuti < 60) return `${minuti} min fa`;
  const ore = Math.floor(minuti / 60);
  if (ore < 24) return ore === 1 ? '1 ora fa' : `${ore} ore fa`;
  const giorni = Math.floor(ore / 24);
  return giorni === 1 ? '1 giorno fa' : `${giorni} giorni fa`;
}
