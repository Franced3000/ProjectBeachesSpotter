// Esegue fn su ogni elemento con al massimo `limite` operazioni contemporanee.
// Restituisce i risultati nello stesso ordine degli elementi.
async function mappaConLimite(elementi, limite, fn) {
  const risultati = new Array(elementi.length);
  let prossimo = 0;
  async function lavoratore() {
    while (prossimo < elementi.length) {
      const i = prossimo++;
      risultati[i] = await fn(elementi[i], i);
    }
  }
  const lavoratori = Array.from({ length: Math.min(limite, elementi.length) }, lavoratore);
  await Promise.all(lavoratori);
  return risultati;
}

module.exports = { mappaConLimite };
