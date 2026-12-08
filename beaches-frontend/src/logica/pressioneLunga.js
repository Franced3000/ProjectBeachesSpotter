// Riconosce la pressione lunga con un dito (telefono). Logica pura, senza DOM: facile da testare.
//
// Scatta dopo `durataMs` se il dito resta fermo (entro `tolleranzaPx`). Si annulla se:
// il dito si sposta, si alza prima del tempo, si appoggia un secondo dito (pinch/zoom)
// o viene chiamato annulla() (per esempio quando la mappa inizia a muoversi).
export function creaPressioneLunga({
  durataMs = 500,
  tolleranzaPx = 10,
  onPressione,
  setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
  clearTimeoutFn = (id) => clearTimeout(id),
}) {
  const dita = new Map(); // pointerId -> { x, y }
  let timer = null;
  let inizio = null;
  let scattata = false;

  function annulla() {
    if (timer !== null) clearTimeoutFn(timer);
    timer = null;
    inizio = null;
  }

  return {
    // tipo: 'touch' | 'pen' | 'mouse'. Il mouse non usa la pressione lunga (c'è il doppio clic).
    giu({ id, x, y, tipo }) {
      if (tipo === 'mouse') return;
      dita.set(id, { x, y });
      scattata = false;
      if (dita.size > 1) return annulla(); // due dita: è uno zoom, non una pressione lunga
      inizio = { x, y };
      timer = setTimeoutFn(() => {
        timer = null;
        scattata = true;
        onPressione({ x: inizio.x, y: inizio.y });
        inizio = null;
      }, durataMs);
    },
    sposta({ id, x, y }) {
      if (!dita.has(id)) return;
      dita.set(id, { x, y });
      if (inizio && Math.hypot(x - inizio.x, y - inizio.y) > tolleranzaPx) annulla();
    },
    su({ id }) {
      dita.delete(id);
      annulla();
    },
    annulla() {
      dita.clear();
      annulla();
    },
    // true subito dopo che la pressione è scattata: serve a ignorare il clic/menu che segue.
    eAppenaScattata: () => scattata,
  };
}
