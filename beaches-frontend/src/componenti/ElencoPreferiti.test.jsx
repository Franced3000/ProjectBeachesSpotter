import { render, screen, fireEvent, within } from '@testing-library/react';
import { createRef } from 'react';
import { vi, test, expect } from 'vitest';
import ElencoPreferiti from './ElencoPreferiti';

const SPIAGGE = [
  { _id: 'b', name: 'Scala dei Turchi', location: 'Realmonte' },
  { _id: 'a', name: 'Cala Rossa', location: 'Favignana' },
];
const METEO = {
  a: { meteo: { codice: 800, temperatura: 28, vento: { beaufort: 2 } } },
  b: { meteo: { codice: 500, temperatura: 20, vento: { beaufort: 2 } } },
};

function mostra(props = {}) {
  const funzioni = { onScegli: vi.fn(), onTogli: vi.fn(), onChiudi: vi.fn() };
  const pulsante = createRef();
  render(
    <>
      <button ref={pulsante}>Preferiti</button>
      <ElencoPreferiti spiagge={SPIAGGE} meteo={METEO} pulsanteApertura={pulsante} {...funzioni} {...props} />
    </>
  );
  return { ...funzioni, pulsante };
}

test('elenco in ordine alfabetico con nome, località e stato di oggi colorato', () => {
  const { onScegli } = mostra();
  const pannello = screen.getByRole('dialog', { name: 'Preferiti' });
  const voci = within(pannello).getAllByRole('listitem');
  expect(voci).toHaveLength(2);
  expect(voci[0]).toHaveTextContent('Cala Rossa');
  expect(voci[0]).toHaveTextContent('Favignana');
  expect(voci[0].querySelector('.chip-stato')).toHaveClass('chip-ottima');
  expect(voci[1].querySelector('.chip-stato')).toHaveClass('chip-sconsigliata');

  fireEvent.click(screen.getByRole('button', { name: /^Scala dei Turchi, Realmonte: Sconsigliata oggi/ }));
  expect(onScegli).toHaveBeenCalledWith('b');
});

test('senza meteo lo stato è "non disponibile"', () => {
  mostra({ meteo: {} });
  expect(screen.getAllByText('Meteo non disponibile')).toHaveLength(2);
});

test('la stella nella voce toglie la spiaggia dai preferiti', () => {
  const { onTogli } = mostra();
  fireEvent.click(screen.getByRole('button', { name: 'Togli «Cala Rossa» dai preferiti' }));
  expect(onTogli).toHaveBeenCalledWith('a');
});

test('senza preferiti spiega come aggiungerli', () => {
  mostra({ spiagge: [] });
  expect(screen.getByText(/Non hai ancora spiagge preferite/)).toBeInTheDocument();
});

test('focus su Chiudi; Esc chiude e riporta il focus sul pulsante Preferiti', () => {
  const { onChiudi, pulsante } = mostra();
  expect(screen.getByRole('button', { name: 'Chiudi i preferiti' })).toHaveFocus();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onChiudi).toHaveBeenCalledTimes(1);
  expect(pulsante.current).toHaveFocus();
});

test('un clic fuori dal pannello lo chiude, un clic dentro no', () => {
  const { onChiudi } = mostra();
  fireEvent.pointerDown(screen.getByText('Favignana'));
  expect(onChiudi).not.toHaveBeenCalled();
  fireEvent.pointerDown(document.body);
  expect(onChiudi).toHaveBeenCalledTimes(1);
});

test('un clic sul pulsante Preferiti non lo chiude due volte (ci pensa il pulsante)', () => {
  const { onChiudi, pulsante } = mostra();
  fireEvent.pointerDown(pulsante.current);
  expect(onChiudi).not.toHaveBeenCalled();
});
