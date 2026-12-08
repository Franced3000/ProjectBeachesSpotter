import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { StrictMode } from 'react';
import { vi, test, expect, beforeEach } from 'vitest';
import axios from 'axios';
import App from './App';
import { suMappaVuota, doppioClicDaMouse } from './componenti/AggiuntaSpiaggia';

// Simula axios: i test non dipendono dal backend acceso.
vi.mock('axios');

const SPIAGGIA = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Cala Test', location: 'Testopoli', bandiera_blu: true, latitude: 37.5, longitude: 15.1 };

function rispondi({ spiagge = [SPIAGGIA], meteo = [] } = {}) {
  axios.get.mockImplementation(async (url) => {
    if (url === '/api/beaches') return { data: spiagge };
    if (url === '/api/beaches/meteo') return { data: { risultati: meteo } };
    throw new Error(`URL inatteso ${url}`);
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

test("all'avvio: una richiesta per l'elenco e UNA per il meteo di tutte le spiagge", async () => {
  rispondi();
  render(<App />);

  expect(screen.getByRole('heading', { name: /beach spotter/i })).toBeInTheDocument();
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/beaches'));
  expect(axios.get).toHaveBeenCalledWith('/api/beaches/meteo');
  expect(axios.get).toHaveBeenCalledTimes(2);
});

test('il marker prende il colore e il simbolo dello stato', async () => {
  rispondi({
    meteo: [
      {
        spiaggiaId: SPIAGGIA._id,
        origine: 'cache',
        aggiornatoIl: new Date().toISOString(),
        meteo: { codice: 500, temperatura: 18, vento: { beaufort: 3 } },
      },
    ],
  });
  const { container } = render(<App />);

  await waitFor(() => expect(container.querySelector('.marker-sconsigliata')).not.toBeNull());
  const marker = container.querySelector('.marker-sconsigliata');
  expect(marker.textContent).toContain('✕'); // non solo colore: anche un simbolo
  expect(marker.getAttribute('title')).toBe('Cala Test: Sconsigliata oggi');
});

test('suggerimento sulla mappa per il doppio clic', async () => {
  rispondi();
  render(<App />);
  expect(screen.getByText('Doppio clic per aggiungere una spiaggia')).toBeInTheDocument();
});

test('doppio clic sulla mappa vuota apre il modulo di una nuova spiaggia (anche in StrictMode)', async () => {
  rispondi({ spiagge: [] });
  // StrictMode come in main.jsx: in sviluppo React monta gli effetti due volte.
  const { container } = render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(2));

  const pannelloMappa = container.querySelector('.leaflet-container');
  fireEvent.dblClick(pannelloMappa, { clientX: 50, clientY: 50 });

  expect(await screen.findByText('Nuova spiaggia')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Aggiungi spiaggia' })).toBeInTheDocument();
});

test('doppio clic su un marker esistente NON crea un segnaposto', async () => {
  rispondi();
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());

  fireEvent.dblClick(container.querySelector('.marker-stato'));
  fireEvent.click(container.querySelector('.marker-stato'));

  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText('Nuova spiaggia')).toBeNull();
});

test('riconosce gli elementi sopra la mappa e il doppio tocco', () => {
  const marker = document.createElement('div');
  marker.className = 'leaflet-marker-icon';
  const dentro = document.createElement('span');
  marker.appendChild(dentro);
  const popup = document.createElement('div');
  popup.className = 'leaflet-popup';
  expect(suMappaVuota(dentro)).toBe(false);
  expect(suMappaVuota(popup)).toBe(false);
  expect(suMappaVuota(document.createElement('div'))).toBe(true);

  expect(doppioClicDaMouse({ pointerType: 'mouse' })).toBe(true);
  expect(doppioClicDaMouse({})).toBe(true);
  expect(doppioClicDaMouse({ pointerType: 'touch' })).toBe(false);
  expect(doppioClicDaMouse({ sourceCapabilities: { firesTouchEvents: true } })).toBe(false);
});

test('"Dettagli" nella card apre la scheda con le previsioni e chiude il popup', async () => {
  axios.get.mockImplementation(async (url) => {
    if (url === '/api/beaches') return { data: [SPIAGGIA] };
    if (url === '/api/beaches/meteo') return { data: { risultati: [] } };
    if (url === `/api/beaches/${SPIAGGIA._id}/previsioni`) {
      return { data: { origine: 'cache', aggiornatoIl: new Date().toISOString(), previsioni: { fusoOrarioSec: 0, giorni: [] } } };
    }
    throw new Error(`URL inatteso ${url}`);
  });
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());

  fireEvent.click(container.querySelector('.marker-stato'));
  fireEvent.click(await screen.findByRole('button', { name: 'Dettagli' }));

  const scheda = await screen.findByRole('dialog', { name: 'Cala Test' });
  expect(scheda).toHaveClass('scheda');
  expect(await screen.findByText('Nessuna previsione disponibile.')).toBeInTheDocument();
  expect(container.querySelector('.leaflet-popup')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Chiudi i dettagli' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test.each(['Rimuovi', 'Modifica'])('cliccando "%s" la card resta aperta', async (pulsante) => {
  rispondi();
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());
  fireEvent.click(container.querySelector('.marker-stato'));
  fireEvent.click(await screen.findByRole('button', { name: pulsante }));

  await new Promise((r) => setTimeout(r, 300)); // oltre la dissolvenza di chiusura di Leaflet (200 ms)
  expect(container.querySelector('.leaflet-popup')).not.toBeNull();
  expect(screen.getByLabelText('Password')).toBeInTheDocument(); // conferma o modulo di modifica
});
