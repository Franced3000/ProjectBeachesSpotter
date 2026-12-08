// Protezione delle operazioni di scrittura (aggiungi/modifica/cancella) con una password unica,
// letta da WRITE_PASSWORD. Il client la invia nell'intestazione: Authorization: Bearer <password>
const crypto = require('crypto');

// Confronto a tempo costante (sugli hash, così anche lunghezze diverse non trapelano).
function uguali(a, b) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function creaRichiediPassword(passwordAttesa) {
  return function richiediPassword(req, res, next) {
    if (!passwordAttesa) {
      return res.status(503).json({
        codice: 'SCRITTURA_DISATTIVATA',
        errore: 'Le modifiche sono disattivate: sul server non è configurata una password.',
      });
    }
    const intestazione = req.get('authorization') || '';
    const [schema, ...resto] = intestazione.split(' ');
    const fornita = schema === 'Bearer' ? resto.join(' ') : '';
    if (!fornita || !uguali(fornita, passwordAttesa)) {
      return res.status(401).json({ codice: 'PASSWORD_ERRATA', errore: 'Password mancante o errata.' });
    }
    next();
  };
}

module.exports = { creaRichiediPassword };
