import { render, screen, waitFor } from '@testing-library/react';
import { vi, test, expect, beforeEach } from 'vitest';
import axios from 'axios';
import App, { MeteoSpiaggia } from './App';

// Simula axios: i test non dipendono dal backend acceso.
vi.mock('axios');

beforeEach(() => {
  vi.resetAllMocks();
});

test("mostra il titolo e carica le spiagge dall'API", async () => {
  axios.get.mockResolvedValue({ data: [] });

  render(<App />);

  expect(screen.getByRole('heading', { name: /beach spotter/i })).toBeInTheDocument();
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/beaches'));
  // All'avvio si carica solo l'elenco: nessuna richiesta di meteo.
  expect(axios.get).toHaveBeenCalledTimes(1);
});

test('mostra meteo, vento e temperatura (anche 0 °C)', async () => {
  axios.get.mockResolvedValue({
    data: {
      origine: 'openweather',
      aggiornatoIl: '2026-12-08T10:00:00Z',
      meteo: {
        descrizione: 'cielo sereno',
        temperatura: 0,
        percepita: -2.5,
        umidita: 60,
        vento: { velocitaKmh: 18, direzione: 'SO', descrizione: 'brezza tesa', beaufort: 3, raffiche: 28.8 },
      },
    },
  });

  render(<MeteoSpiaggia id="aaaaaaaaaaaaaaaaaaaaaaaa" />);

  expect(await screen.findByText(/cielo sereno/)).toBeInTheDocument();
  expect(screen.getByText(/0\.0 °C/)).toBeInTheDocument();
  expect(screen.getByText(/18 km\/h da SO – brezza tesa \(Beaufort 3\), raffiche fino a 28\.8 km\/h/)).toBeInTheDocument();
  expect(axios.get).toHaveBeenCalledWith('/api/beaches/aaaaaaaaaaaaaaaaaaaaaaaa/meteo');
});

test("con OpenWeather in errore mostra il dato vecchio e l'avviso", async () => {
  axios.get.mockResolvedValue({
    data: {
      origine: 'cache-vecchia',
      aggiornatoIl: '2026-12-08T09:00:00Z',
      avviso: 'Raggiunto il limite di richieste al servizio meteo. Riprova tra qualche minuto.',
      meteo: { descrizione: 'nubi sparse', temperatura: 14, vento: null },
    },
  });

  render(<MeteoSpiaggia id="bbbbbbbbbbbbbbbbbbbbbbbb" />);

  expect(await screen.findByText(/Raggiunto il limite di richieste/)).toBeInTheDocument();
  expect(screen.getByText(/nubi sparse/)).toBeInTheDocument();
});

test('mostra un messaggio chiaro se il meteo non è disponibile', async () => {
  axios.get.mockRejectedValue({
    response: { status: 502, data: { codice: 'METEO_CHIAVE_NON_VALIDA', errore: 'Il servizio meteo rifiuta la chiave.' } },
  });

  render(<MeteoSpiaggia id="cccccccccccccccccccccccc" />);

  expect(await screen.findByText('Il servizio meteo rifiuta la chiave.')).toBeInTheDocument();
});
