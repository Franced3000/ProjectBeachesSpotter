import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { vi, test, expect, beforeEach, describe } from 'vitest';
import axios from 'axios';
import App, { CHIAVE_FILTRO_BANDIERA_BLU } from './App';
import { suMappaVuota, doppioClicDaMouse } from './componenti/AggiuntaSpiaggia';
import { CHIAVE_PREFERITI } from './logica/preferiti';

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

describe('preferiti', () => {
  const ALTRA = { _id: 'cccccccccccccccccccccccc', name: 'Altra Spiaggia', location: 'Altrove', bandiera_blu: false, latitude: 38, longitude: 13 };

  beforeEach(() => localStorage.clear());

  test('la stellina nella card aggiunge la spiaggia: stella sul marker, conteggio e elenco', async () => {
    rispondi();
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());
    expect(screen.getByRole('button', { name: 'Preferiti (0)' })).toBeInTheDocument();

    fireEvent.click(container.querySelector('.marker-stato'));
    fireEvent.click(await screen.findByRole('button', { name: 'Aggiungi «Cala Test» ai preferiti' }));

    expect(JSON.parse(localStorage.getItem(CHIAVE_PREFERITI))).toEqual([SPIAGGIA._id]);
    expect(container.querySelector('.marker-preferito .stella-marker')).not.toBeNull();
    expect(container.querySelector('.marker-preferito').getAttribute('title')).toContain('tra i preferiti');
    expect(container.querySelector('.leaflet-popup')).not.toBeNull(); // la card resta aperta
    expect(screen.getByRole('button', { name: 'Togli «Cala Test» dai preferiti' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Preferiti (1)' }));
    const pannello = screen.getByRole('dialog', { name: 'Preferiti' });
    expect(within(pannello).getByText('Cala Test')).toBeInTheDocument();
  });

  test('i preferiti salvati restano e quelli di spiagge non più esistenti spariscono', async () => {
    localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify([ALTRA._id, 'dddddddddddddddddddddddd']));
    rispondi({ spiagge: [SPIAGGIA, ALTRA] });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelectorAll('.marker-stato')).toHaveLength(2));

    expect(screen.getByRole('button', { name: 'Preferiti (1)' })).toBeInTheDocument();
    expect(container.querySelectorAll('.marker-preferito')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(CHIAVE_PREFERITI))).toEqual([ALTRA._id]);
  });

  test("scegliendo una spiaggia dall'elenco si apre la sua card", async () => {
    localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify([ALTRA._id]));
    rispondi({ spiagge: [SPIAGGIA, ALTRA] });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelectorAll('.marker-stato')).toHaveLength(2));

    fireEvent.click(screen.getByRole('button', { name: 'Preferiti (1)' }));
    fireEvent.click(screen.getByRole('button', { name: /^Altra Spiaggia, Altrove/ }));

    expect(screen.queryByRole('dialog', { name: 'Preferiti' })).toBeNull();
    await waitFor(() => expect(container.querySelector('.leaflet-popup')).not.toBeNull(), { timeout: 3000 });
    expect(within(container.querySelector('.leaflet-popup')).getByRole('heading', { name: 'Altra Spiaggia' })).toBeInTheDocument();
  });

  test('rimuovendo una spiaggia esce anche dai preferiti', async () => {
    localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify([SPIAGGIA._id]));
    sessionStorage.setItem('beach-spotter-password', 'segreta');
    rispondi();
    axios.delete.mockResolvedValue({ data: {} });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());

    fireEvent.click(container.querySelector('.marker-stato'));
    fireEvent.click(await screen.findByRole('button', { name: 'Rimuovi' }));
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'segreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sì, rimuovi' }));

    await waitFor(() => expect(container.querySelector('.marker-stato')).toBeNull());
    expect(JSON.parse(localStorage.getItem(CHIAVE_PREFERITI))).toEqual([]);
    expect(screen.getByRole('button', { name: 'Preferiti (0)' })).toBeInTheDocument();
  });
});

test('il titolo del marker si aggiorna quando il meteo arriva dopo le spiagge', async () => {
  let consegnaMeteo;
  axios.get.mockImplementation((url) => {
    if (url === '/api/beaches') return Promise.resolve({ data: [SPIAGGIA] });
    if (url === '/api/beaches/meteo') return new Promise((r) => (consegnaMeteo = r));
    return Promise.reject(new Error(`URL inatteso ${url}`));
  });
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());
  expect(container.querySelector('.marker-stato').getAttribute('title')).toBe('Cala Test: Meteo non disponibile');

  consegnaMeteo({
    data: {
      risultati: [{ spiaggiaId: SPIAGGIA._id, aggiornatoIl: new Date().toISOString(), meteo: { codice: 500, temperatura: 18, vento: { beaufort: 3 } } }],
    },
  });
  await waitFor(() =>
    expect(container.querySelector('.marker-stato').getAttribute('title')).toBe('Cala Test: Sconsigliata oggi')
  );
});

describe('Bandiere Blu e gruppi di marker', () => {
  const BB = { _id: 'eeeeeeeeeeeeeeeeeeeeeeee', name: 'Mazzeo', location: 'Taormina', bandiera_blu: true, bandiera_blu_anno: 2026, latitude: 37.8735, longitude: 15.303 };
  const NORMALE = { _id: 'ffffffffffffffffffffffff', name: 'Cala Rossa', location: 'Favignana', bandiera_blu: false, latitude: 37.92, longitude: 12.36 };
  const VICINA = { _id: '111111111111111111111111', name: 'Letojanni Centro', location: 'Letojanni', bandiera_blu: true, bandiera_blu_anno: 2026, latitude: 37.8797, longitude: 15.3077 };

  beforeEach(() => localStorage.clear());

  test('"Solo Bandiera Blu" nasconde le altre spiagge e il browser lo ricorda', async () => {
    rispondi({ spiagge: [BB, NORMALE] });
    const { container, unmount } = render(<App />);
    await waitFor(() => expect(container.querySelectorAll('.marker-stato')).toHaveLength(2));

    const filtro = screen.getByRole('button', { name: 'Solo Bandiera Blu' });
    expect(filtro).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(filtro);
    expect(filtro).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(container.querySelectorAll('.marker-stato')).toHaveLength(1));
    expect(container.querySelector('.marker-stato').title).toMatch(/^Mazzeo/);
    expect(localStorage.getItem(CHIAVE_FILTRO_BANDIERA_BLU)).toBe('si');

    unmount();
    const secondo = render(<App />);
    await waitFor(() => expect(secondo.container.querySelectorAll('.marker-stato')).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Solo Bandiera Blu' })).toHaveAttribute('aria-pressed', 'true');
  });

  test("il badge mostra l'anno dell'elenco ufficiale", async () => {
    rispondi({ spiagge: [BB] });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.marker-stato')).not.toBeNull());
    fireEvent.click(container.querySelector('.marker-stato'));
    expect(await screen.findByText('Bandiera Blu 2026', { exact: false })).toHaveClass('badge-blu');
  });

  test('da lontano le spiagge vicine diventano un cerchio con il numero', async () => {
    rispondi({ spiagge: [BB, VICINA, NORMALE] });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.gruppo-marker')).not.toBeNull());
    const gruppo = container.querySelector('.gruppo-marker');
    expect(gruppo.textContent).toContain('2');
    expect(gruppo.querySelector('.sr-solo').textContent).toBe('2 spiagge: clic per avvicinarti');
    expect(container.querySelectorAll('.marker-stato')).toHaveLength(1); // Cala Rossa, lontana, resta da sola
  });

  test('una preferita nascosta dal filtro: scegliendola il filtro si spegne e si apre la sua card', async () => {
    localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify([NORMALE._id]));
    localStorage.setItem(CHIAVE_FILTRO_BANDIERA_BLU, 'si');
    rispondi({ spiagge: [BB, NORMALE] });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelectorAll('.marker-stato')).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Preferiti (1)' }));
    fireEvent.click(screen.getByRole('button', { name: /^Cala Rossa, Favignana/ }));

    expect(screen.getByRole('button', { name: 'Solo Bandiera Blu' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(container.querySelector('.leaflet-popup')).not.toBeNull(), { timeout: 3000 });
    expect(within(container.querySelector('.leaflet-popup')).getByRole('heading', { name: 'Cala Rossa' })).toBeInTheDocument();
  });

  test('una preferita dentro un gruppo: il gruppo si apre e si apre la sua card', async () => {
    localStorage.setItem(CHIAVE_PREFERITI, JSON.stringify([VICINA._id]));
    rispondi({ spiagge: [BB, VICINA, NORMALE] });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.gruppo-marker')).not.toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Preferiti (1)' }));
    fireEvent.click(screen.getByRole('button', { name: /^Letojanni Centro, Letojanni/ }));

    await waitFor(() => expect(container.querySelector('.leaflet-popup')).not.toBeNull(), { timeout: 4000 });
    expect(within(container.querySelector('.leaflet-popup')).getByRole('heading', { name: 'Letojanni Centro' })).toBeInTheDocument();
  });
});
