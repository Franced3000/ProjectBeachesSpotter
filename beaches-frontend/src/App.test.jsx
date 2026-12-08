import { render, screen, waitFor } from '@testing-library/react';
import { vi, test, expect } from 'vitest';
import axios from 'axios';
import App from './App';

// Simula axios: il test non deve dipendere dal backend acceso.
vi.mock('axios');

test("mostra il titolo e carica le spiagge dall'API", async () => {
  axios.get.mockResolvedValue({ data: [] });

  render(<App />);

  expect(screen.getByRole('heading', { name: /beach spotter/i })).toBeInTheDocument();
  await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/'));
});
