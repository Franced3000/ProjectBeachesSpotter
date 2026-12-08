import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, test, expect, beforeEach } from 'vitest';
import axios from 'axios';
import RimuoviSpiaggia from './RimuoviSpiaggia';

vi.mock('axios');

const spiaggia = { _id: 'dddddddddddddddddddddddd', name: 'Cala di Prova' };

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
});

const apriConferma = () => fireEvent.click(screen.getByRole('button', { name: 'Rimuovi' }));
const scriviPassword = (p) => fireEvent.change(screen.getByLabelText(/password/i), { target: { value: p } });
const conferma = () => fireEvent.click(screen.getByRole('button', { name: 'Sì, rimuovi' }));

test('chiede conferma prima di cancellare, e Annulla non cancella nulla', () => {
  const onRimossa = vi.fn();
  render(<RimuoviSpiaggia beach={spiaggia} onRimossa={onRimossa} />);

  apriConferma();
  expect(screen.getByText(/Cala di Prova/)).toBeInTheDocument();
  // Senza password il pulsante di conferma è disattivato.
  expect(screen.getByRole('button', { name: 'Sì, rimuovi' })).toBeDisabled();

  fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
  expect(screen.getByRole('button', { name: 'Rimuovi' })).toBeInTheDocument();
  expect(axios.delete).not.toHaveBeenCalled();
  expect(onRimossa).not.toHaveBeenCalled();
});

test('con la password giusta cancella, ricorda la password e toglie la spiaggia', async () => {
  axios.delete.mockResolvedValue({ status: 204 });
  const onRimossa = vi.fn();
  render(<RimuoviSpiaggia beach={spiaggia} onRimossa={onRimossa} />);

  apriConferma();
  scriviPassword('password-di-prova');
  conferma();

  await waitFor(() => expect(onRimossa).toHaveBeenCalledWith(spiaggia._id));
  expect(axios.delete).toHaveBeenCalledWith(`/api/beaches/${spiaggia._id}`, {
    headers: { Authorization: 'Bearer password-di-prova' },
  });
  expect(sessionStorage.getItem('beachSpotter.password')).toBe('password-di-prova');
});

test('password errata: mostra il messaggio e non toglie la spiaggia', async () => {
  sessionStorage.setItem('beachSpotter.password', 'vecchia');
  axios.delete.mockRejectedValue({
    response: { status: 401, data: { codice: 'PASSWORD_ERRATA', errore: 'Password mancante o errata.' } },
  });
  const onRimossa = vi.fn();
  render(<RimuoviSpiaggia beach={spiaggia} onRimossa={onRimossa} />);

  apriConferma();
  expect(screen.getByLabelText(/password/i)).toHaveValue('vecchia'); // precompilata
  conferma();

  expect(await screen.findByText('Password mancante o errata.')).toBeInTheDocument();
  expect(onRimossa).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('beachSpotter.password')).toBeNull(); // password sbagliata dimenticata
});

test('scrittura disattivata sul server: messaggio chiaro', async () => {
  axios.delete.mockRejectedValue({
    response: { status: 503, data: { codice: 'SCRITTURA_DISATTIVATA', errore: 'Le modifiche sono disattivate.' } },
  });
  render(<RimuoviSpiaggia beach={spiaggia} onRimossa={vi.fn()} />);

  apriConferma();
  scriviPassword('qualsiasi');
  conferma();

  expect(await screen.findByText('Le modifiche sono disattivate.')).toBeInTheDocument();
});

test('spiaggia già cancellata (404): viene tolta comunque dalla mappa', async () => {
  axios.delete.mockRejectedValue({ response: { status: 404, data: { codice: 'SPIAGGIA_NON_TROVATA' } } });
  const onRimossa = vi.fn();
  render(<RimuoviSpiaggia beach={spiaggia} onRimossa={onRimossa} />);

  apriConferma();
  scriviPassword('qualsiasi');
  conferma();

  await waitFor(() => expect(onRimossa).toHaveBeenCalledWith(spiaggia._id));
});

test('aperta la conferma, la card scorre fino ai pulsanti e il cursore va sulla password', () => {
  render(
    <div className="card-corpo" data-testid="corpo">
      <RimuoviSpiaggia beach={spiaggia} onRimossa={vi.fn()} />
    </div>
  );
  const corpo = screen.getByTestId('corpo');
  Object.defineProperty(corpo, 'scrollHeight', { value: 500 });
  fireEvent.click(screen.getByRole('button', { name: 'Rimuovi' }));
  expect(screen.getByLabelText(/password/i)).toHaveFocus();
  expect(corpo.scrollTop).toBe(500);
});
