import { render, screen, fireEvent, within } from '@testing-library/react';
import { vi, test, expect, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import SchedaDettaglio from './SchedaDettaglio';
import { dimenticaPrevisioni } from '../api';

vi.mock('axios');

const SPIAGGIA = { _id: 'cccccccccccccccccccccccc', name: 'San Vito', location: 'San Vito Lo Capo', bandiera_blu: true };

const METEO = {
  origine: 'cache',
  aggiornatoIl: '2026-12-08T09:55:00Z',
  meteo: {
    codice: 800,
    icona: '01d',
    descrizione: 'cielo sereno',
    temperatura: 24.6,
    percepita: 25,
    minima: 22,
    massima: 26,
    umidita: 50,
    nuvolosita: 0,
    pressione: 1018,
    visibilitaKm: 10,
    alba: '2026-12-08T06:05:00Z',
    tramonto: '2026-12-08T15:45:00Z',
    fusoOrarioSec: 3600,
    vento: { velocitaKmh: 14, raffiche: 22, gradi: 0, direzione: 'N', beaufort: 3, descrizione: 'brezza tesa' },
  },
};

const vento = (beaufort, gradi = 90) => ({ velocitaKmh: beaufort * 6, gradi, direzione: 'E', beaufort, descrizione: '' });
const giorno = (data, extra = {}) => ({
  data, codice: 800, icona: '01d', descrizione: 'sereno', minima: 20, massima: 27, ventoMassimo: vento(2),
  probabilitaPioggia: 0, fasceOrarie: 8, ...extra,
});
const PREVISIONI = {
  origine: 'openweather',
  aggiornatoIl: '2026-12-08T09:50:00Z',
  previsioni: {
    fusoOrarioSec: 3600,
    giorni: [
      giorno('2026-12-08', { fasceOrarie: 4, massima: 21 }), // Fresco
      giorno('2026-12-09', { codice: 501, probabilitaPioggia: 90 }), // Pioggia
      giorno('2026-12-10', { probabilitaPioggia: 20 }),
      giorno('2026-12-11', { probabilitaPioggia: 0, massima: 28 }), // il migliore
      giorno('2026-12-12', { ventoMassimo: vento(5) }), // Vento forte
      giorno('2026-12-13', { fasceOrarie: 1 }),
    ],
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  dimenticaPrevisioni();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-08T10:00:00Z'));
});
afterEach(() => vi.useRealTimers());

function mostra(onChiudi = vi.fn()) {
  axios.get.mockResolvedValue({ data: PREVISIONI });
  render(<SchedaDettaglio beach={SPIAGGIA} datiMeteo={METEO} onChiudi={onChiudi} />);
  return onChiudi;
}

test('meteo attuale completo', async () => {
  mostra();
  const adesso = screen.getByRole('region', { name: 'Adesso' });
  expect(adesso.querySelector('.gradi')).toHaveTextContent('25°');
  expect(within(adesso).getByText('Percepita').nextSibling).toHaveTextContent('25°');
  expect(within(adesso).getByText('Nuvole').nextSibling).toHaveTextContent('0%');
  expect(within(adesso).getByText(/min 22° \/ max 26°/)).toBeInTheDocument();
  expect(within(adesso).getByText(/Beaufort 3 · brezza tesa · raffiche 22 km\/h/)).toBeInTheDocument();
  expect(within(adesso).getByText('1018')).toBeInTheDocument();
  expect(within(adesso).getByText('10')).toBeInTheDocument(); // km di visibilità
  expect(within(adesso).getByText('07:05')).toBeInTheDocument(); // alba ora locale
  expect(within(adesso).getByText('16:45')).toBeInTheDocument(); // tramonto
  expect(screen.getByText('Ottima per il mare')).toBeInTheDocument(); // fascia in alto
  expect(screen.getByText('Bandiera Blu')).toBeInTheDocument();
  await screen.findByRole('list');
});

test('previsioni: 5 giorni in italiano, ciascuno con stato colorato, icona, min/max, vento e pioggia', async () => {
  mostra();
  expect(axios.get).toHaveBeenCalledWith(`/api/beaches/${SPIAGGIA._id}/previsioni`);
  const giorni = within(await screen.findByRole('list')).getAllByRole('listitem');
  expect(giorni).toHaveLength(5);
  expect(giorni.map((g) => g.getAttribute('aria-label'))).toEqual([
    'martedì 8 dicembre: Fresco',
    'mercoledì 9 dicembre: Sconsigliata oggi',
    'giovedì 10 dicembre: Ottima per il mare',
    'venerdì 11 dicembre: Ottima per il mare',
    'sabato 12 dicembre: Vento forte',
  ]);
  expect(within(giorni[0]).getByText('Oggi')).toBeInTheDocument();
  expect(within(giorni[1]).getByText('Domani')).toBeInTheDocument();
  expect(within(giorni[2]).getByText('Giovedì')).toBeInTheDocument();

  const pioggia = giorni[1];
  expect(pioggia.querySelector('.chip-stato')).toHaveClass('chip-sconsigliata');
  expect(pioggia.querySelector('.chip-stato svg')).not.toBeNull(); // icona, non solo colore
  expect(within(pioggia).getByText('· Pioggia')).toBeInTheDocument();
  expect(within(pioggia).getByText('90%')).toBeInTheDocument();
  expect(within(pioggia).getByRole('img', { name: 'sereno' })).toHaveTextContent('🌧️');
  expect(within(pioggia).getByText('20°')).toBeInTheDocument();
  expect(within(pioggia).getByText('27°')).toBeInTheDocument();
  expect(within(pioggia).getByText('12 km/h E')).toBeInTheDocument();
  // vento da est (90°) -> la freccia punta a ovest (270°)
  expect(pioggia.querySelector('.freccia-vento').getAttribute('data-rotazione')).toBe('270');
});

test('evidenzia il giorno migliore', async () => {
  mostra();
  const giorni = within(await screen.findByRole('list')).getAllByRole('listitem');
  expect(giorni[3]).toHaveClass('giorno-migliore');
  expect(within(giorni[3]).getByText('Giorno migliore')).toBeInTheDocument();
  expect(giorni.filter((g) => g.classList.contains('giorno-migliore'))).toHaveLength(1);
  expect(screen.getByText(/Il giorno migliore per andare in spiaggia/)).toHaveTextContent('venerdì 11 dicembre');
});

test('nessun giorno adatto se piove sempre', async () => {
  axios.get.mockResolvedValue({
    data: { ...PREVISIONI, previsioni: { fusoOrarioSec: 0, giorni: [giorno('2026-12-08', { codice: 500 }), giorno('2026-12-09', { codice: 211 })] } },
  });
  render(<SchedaDettaglio beach={SPIAGGIA} datiMeteo={METEO} onChiudi={vi.fn()} />);
  expect(await screen.findByText("Nei prossimi giorni non c'è un giorno adatto per il mare.")).toBeInTheDocument();
  expect(document.querySelector('.giorno-migliore')).toBeNull();
});

test('errore delle previsioni: messaggio leggibile', async () => {
  axios.get.mockRejectedValue({ response: { status: 503, data: { errore: 'Servizio meteo non disponibile.' } } });
  render(<SchedaDettaglio beach={SPIAGGIA} datiMeteo={METEO} onChiudi={vi.fn()} />);
  expect(await screen.findByText('Servizio meteo non disponibile.')).toHaveClass('messaggio-errore');
});

test('si chiude con il pulsante e con Esc; il focus parte dal pulsante Chiudi', async () => {
  const onChiudi = mostra();
  const chiudi = screen.getByRole('button', { name: 'Chiudi i dettagli' });
  expect(chiudi).toHaveFocus();
  fireEvent.click(chiudi);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onChiudi).toHaveBeenCalledTimes(2);
  await screen.findByRole('list');
});

test('riaprendo la scheda entro 10 minuti non rifà la richiesta', async () => {
  mostra();
  await screen.findByRole('list');
  render(<SchedaDettaglio beach={SPIAGGIA} datiMeteo={METEO} onChiudi={vi.fn()} />);
  await screen.findAllByRole('list');
  expect(axios.get).toHaveBeenCalledTimes(1);
});

test('pulsante "Indicazioni su Google Maps" sotto il nome della spiaggia', async () => {
  axios.get.mockResolvedValue({ data: { origine: 'cache', aggiornatoIl: new Date().toISOString(), previsioni: { fusoOrarioSec: 0, giorni: [] } } });
  render(<SchedaDettaglio beach={{ ...SPIAGGIA, latitude: 38.1759, longitude: 12.7347 }} datiMeteo={METEO} onChiudi={vi.fn()} />);
  const link = screen.getByRole('link', { name: 'Indicazioni per «San Vito» su Google Maps (si apre in una nuova scheda)' });
  expect(link).toHaveTextContent('Indicazioni su Google Maps');
  expect(link).toHaveClass('pulsante-indicazioni');
  expect(link).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=38.1759%2C12.7347');
  expect(link).toHaveAttribute('target', '_blank');
  await screen.findByText('Nessuna previsione disponibile.');
});
