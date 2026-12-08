import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, test, expect, beforeEach } from 'vitest';
import axios from 'axios';
import CardSpiaggia from './CardSpiaggia';

vi.mock('axios');

const SPIAGGIA = { _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Cala Rossa', location: 'Favignana', bandiera_blu: true };

const minutiFa = (m) => new Date(Date.now() - m * 60000).toISOString();

const METEO_BELLO = {
  origine: 'cache',
  aggiornatoIl: minutiFa(7),
  meteo: {
    codice: 800,
    icona: '01d',
    descrizione: 'cielo sereno',
    temperatura: 27.4,
    percepita: 28.2,
    umidita: 55,
    vento: { velocitaKmh: 11.2, gradi: 225, direzione: 'SO', descrizione: 'brezza leggera', beaufort: 2 },
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
});

function mostra(datiMeteo = METEO_BELLO, spiaggia = SPIAGGIA, extra = {}) {
  return render(
    <CardSpiaggia beach={spiaggia} datiMeteo={datiMeteo} onModificata={vi.fn()} onRimossa={vi.fn()} {...extra} />
  );
}

test('fascia verde con icona e testo, temperatura grande, riquadri e "aggiornato"', () => {
  const { container } = mostra();

  const fascia = container.querySelector('.fascia');
  expect(fascia).toHaveClass('fascia-ottima');
  expect(fascia.textContent).toContain('Ottima per il mare');
  expect(fascia.querySelector('svg')).not.toBeNull(); // icona oltre al colore

  expect(screen.getByText('27°')).toHaveClass('gradi');
  expect(screen.getByRole('img', { name: 'cielo sereno' })).toHaveTextContent('☀️');
  expect(screen.getByText('11')).toBeInTheDocument(); // km/h arrotondati
  expect(screen.getByText(/da SO · brezza leggera/)).toBeInTheDocument();
  expect(screen.getByText('55%')).toBeInTheDocument();
  expect(screen.getByText('28°')).toBeInTheDocument(); // percepita
  expect(screen.getByText('7 min fa')).toBeInTheDocument();
});

test('la freccia del vento punta dove va il vento (da SO -> verso NE)', () => {
  const { container } = mostra();
  // 225° (da SO) + 180 = 45°: verso nord-est
  expect(container.querySelector('.freccia-vento').getAttribute('data-rotazione')).toBe('45');
});

test('badge Bandiera Blu solo se presente', () => {
  mostra();
  expect(screen.getByText('Bandiera Blu')).toBeInTheDocument();
});

test('nessun badge senza Bandiera Blu', () => {
  mostra(METEO_BELLO, { ...SPIAGGIA, bandiera_blu: false });
  expect(screen.queryByText('Bandiera Blu')).toBeNull();
});

test('fascia rossa con il motivo; gialla con i motivi aggiuntivi', () => {
  const { container, unmount } = mostra({ ...METEO_BELLO, meteo: { ...METEO_BELLO.meteo, codice: 501 } });
  expect(container.querySelector('.fascia')).toHaveClass('fascia-sconsigliata');
  expect(container.querySelector('.fascia').textContent).toBe('Sconsigliata oggi · Pioggia');
  unmount();

  const giallo = mostra({
    ...METEO_BELLO,
    meteo: { ...METEO_BELLO.meteo, temperatura: 16, vento: { ...METEO_BELLO.meteo.vento, beaufort: 5 } },
  });
  expect(giallo.container.querySelector('.fascia').textContent).toBe('Vento forte · Fresco');
});

test('meteo in errore: fascia grigia e messaggio', () => {
  const { container } = mostra({ codice: 'METEO_LIMITE_RAGGIUNTO', errore: 'Raggiunto il limite.' });
  expect(container.querySelector('.fascia')).toHaveClass('fascia-sconosciuto');
  expect(screen.getByText('Raggiunto il limite.')).toBeInTheDocument();
});

test('dato vecchio: mostra l\'avviso', () => {
  mostra({ ...METEO_BELLO, origine: 'cache-vecchia', avviso: 'Il servizio meteo non risponde.' });
  expect(screen.getByText('Il servizio meteo non risponde.')).toHaveClass('avviso');
});

test('Dettagli in evidenza, poi Modifica, Rimuovi meno in evidenza', () => {
  const onDettagli = vi.fn();
  mostra(METEO_BELLO, SPIAGGIA, { onDettagli });
  expect(screen.getByRole('button', { name: 'Dettagli' })).toHaveClass('pulsante-primario');
  expect(screen.getByRole('button', { name: 'Modifica' })).toHaveClass('pulsante-secondario');
  expect(screen.getByRole('button', { name: 'Rimuovi' })).toHaveClass('pulsante-testo');

  fireEvent.click(screen.getByRole('button', { name: 'Dettagli' }));
  expect(onDettagli).toHaveBeenCalledWith(SPIAGGIA._id);
});

test('Modifica: salva con PATCH e la password, poi torna alla vista', async () => {
  const aggiornata = { ...SPIAGGIA, name: 'Cala Rossa (Favignana)' };
  axios.patch.mockResolvedValue({ data: aggiornata });
  const onModificata = vi.fn();
  mostra(METEO_BELLO, SPIAGGIA, { onModificata });

  fireEvent.click(screen.getByRole('button', { name: 'Modifica' }));
  expect(screen.getByLabelText('Nome della spiaggia')).toHaveValue('Cala Rossa');
  expect(screen.getByLabelText('Bandiera Blu')).toBeChecked();

  fireEvent.change(screen.getByLabelText('Nome della spiaggia'), { target: { value: 'Cala Rossa (Favignana)' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'la-mia-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }));

  await waitFor(() => expect(onModificata).toHaveBeenCalledWith(aggiornata));
  expect(axios.patch).toHaveBeenCalledWith(
    `/api/beaches/${SPIAGGIA._id}`,
    { name: 'Cala Rossa (Favignana)', location: 'Favignana', bandiera_blu: true },
    { headers: { Authorization: 'Bearer la-mia-password' } }
  );
  expect(screen.getByRole('button', { name: 'Modifica' })).toBeInTheDocument();
});

test('Modifica senza password: messaggio e nessuna richiesta', () => {
  mostra();
  fireEvent.click(screen.getByRole('button', { name: 'Modifica' }));
  fireEvent.click(screen.getByRole('button', { name: 'Salva modifiche' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Inserisci la password per salvare.');
  expect(axios.patch).not.toHaveBeenCalled();
});

test('stellina accanto al nome: aggiunge o toglie dai preferiti', () => {
  const onAlternaPreferito = vi.fn();
  const { rerender } = mostra(METEO_BELLO, SPIAGGIA, { onAlternaPreferito });
  const stella = screen.getByRole('button', { name: 'Aggiungi «Cala Rossa» ai preferiti' });
  expect(stella.closest('.riga-titolo')).toHaveTextContent('Cala Rossa');
  fireEvent.click(stella);
  expect(onAlternaPreferito).toHaveBeenCalledWith(SPIAGGIA._id);

  rerender(
    <CardSpiaggia beach={SPIAGGIA} datiMeteo={METEO_BELLO} onModificata={vi.fn()} onRimossa={vi.fn()} preferita onAlternaPreferito={onAlternaPreferito} />
  );
  expect(screen.getByRole('button', { name: 'Togli «Cala Rossa» dai preferiti' })).toHaveClass('attivo');
});

test('icona "Indicazioni" accanto al nome: Google Maps in una nuova scheda', () => {
  mostra(METEO_BELLO, { ...SPIAGGIA, latitude: 37.92, longitude: 12.36 });
  const link = screen.getByRole('link', { name: 'Indicazioni per «Cala Rossa» su Google Maps (si apre in una nuova scheda)' });
  expect(link).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=37.92%2C12.36');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(link.closest('.riga-titolo')).not.toBeNull();
});

test('senza coordinate niente icona delle indicazioni', () => {
  mostra(METEO_BELLO, SPIAGGIA);
  expect(screen.queryByRole('link', { name: /Indicazioni/ })).toBeNull();
});
