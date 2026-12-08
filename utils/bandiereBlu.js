// Confronta l'elenco ufficiale delle Bandiere Blu di un anno (data/bandiere-blu-AAAA-regione.json)
// con le spiagge nel database e prepara le modifiche, senza scrivere nulla.
// Regole:
// - una spiaggia dell'elenco già presente (stessa località e stesso nome, o un suo alias) viene
//   solo segnata Bandiera Blu con l'anno: nome e posizione scelti dall'utente restano com'erano;
// - le altre vengono aggiunte;
// - una spiaggia della stessa regione segnata Bandiera Blu ma non più nell'elenco perde il badge
//   (resta sulla mappa); quelle fuori dalla regione non vengono toccate;
// - non si cancella mai nulla.

// Rettangolo che contiene la Sicilia con le isole minori (Pelagie, Pantelleria, Eolie, Egadi).
const REGIONI = {
  Sicilia: { latMin: 35.4, latMax: 38.9, lonMin: 11.8, lonMax: 15.7 },
};

const normalizza = (testo) =>
  String(testo)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const chiave = (nome, localita) => `${normalizza(localita)}|${normalizza(nome)}`;

function nellaRegione(spiaggia, regione) {
  const r = REGIONI[regione];
  if (!r) throw new Error(`Regione sconosciuta: ${regione}`);
  return (
    spiaggia.latitude >= r.latMin &&
    spiaggia.latitude <= r.latMax &&
    spiaggia.longitude >= r.lonMin &&
    spiaggia.longitude <= r.lonMax
  );
}

// Controlla il file dell'elenco prima di usarlo: meglio fermarsi che scrivere dati sbagliati.
function validaElenco(elenco) {
  const errori = [];
  if (!Number.isInteger(elenco.anno) || elenco.anno < 1987 || elenco.anno > 2100) errori.push('anno non valido');
  if (!REGIONI[elenco.regione]) errori.push(`regione sconosciuta: ${elenco.regione}`);
  if (!Array.isArray(elenco.spiagge) || elenco.spiagge.length === 0) errori.push('elenco delle spiagge vuoto');
  const viste = new Set();
  for (const [i, s] of (elenco.spiagge || []).entries()) {
    const dove = `spiaggia ${i + 1} (${s.name || '?'})`;
    for (const campo of ['name', 'location']) {
      if (typeof s[campo] !== 'string' || !s[campo].trim() || s[campo].length > 100) errori.push(`${dove}: ${campo} non valido`);
    }
    if (typeof s.latitude !== 'number' || typeof s.longitude !== 'number') errori.push(`${dove}: coordinate mancanti`);
    else if (REGIONI[elenco.regione] && !nellaRegione(s, elenco.regione)) errori.push(`${dove}: fuori dalla regione`);
    const k = chiave(s.name, s.location);
    if (viste.has(k)) errori.push(`${dove}: doppione`);
    viste.add(k);
  }
  if (errori.length) throw new Error(`Elenco non valido:\n- ${errori.join('\n- ')}`);
}

// esistenti: [{ _id, name, location, bandiera_blu, bandiera_blu_anno, latitude, longitude }]
function pianificaImportazione(esistenti, elenco) {
  validaElenco(elenco);
  const { anno, regione } = elenco;

  // Ogni spiaggia del database può corrispondere a una sola voce dell'elenco.
  const perChiave = new Map();
  for (const e of esistenti) {
    const k = chiave(e.name, e.location);
    if (!perChiave.has(k)) perChiave.set(k, e);
  }

  const nuove = [];
  const daSegnare = [];
  const giaAPosto = [];
  const trovate = new Set();

  for (const voce of elenco.spiagge) {
    const nomi = [voce.name, voce.nomeUfficiale, ...(voce.alias || [])].filter(Boolean);
    const esistente = nomi.map((n) => perChiave.get(chiave(n, voce.location))).find((e) => e && !trovate.has(String(e._id)));
    if (esistente) {
      trovate.add(String(esistente._id));
      if (esistente.bandiera_blu === true && esistente.bandiera_blu_anno === anno) giaAPosto.push(esistente);
      else daSegnare.push({ spiaggia: esistente, modifiche: { bandiera_blu: true, bandiera_blu_anno: anno } });
      continue;
    }
    nuove.push({
      name: voce.name.trim(),
      location: voce.location.trim(),
      latitude: voce.latitude,
      longitude: voce.longitude,
      bandiera_blu: true,
      bandiera_blu_anno: anno,
    });
  }

  const daTogliere = esistenti
    .filter((e) => e.bandiera_blu === true && !trovate.has(String(e._id)) && nellaRegione(e, regione))
    .map((spiaggia) => ({ spiaggia, modifiche: { bandiera_blu: false, bandiera_blu_anno: null } }));

  return { anno, regione, nuove, daSegnare, daTogliere, giaAPosto };
}

module.exports = { pianificaImportazione, validaElenco, normalizza, nellaRegione, REGIONI };
