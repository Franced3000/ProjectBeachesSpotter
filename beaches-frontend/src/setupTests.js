// Aggiunge a Vitest i matcher di jest-dom, ad esempio:
// expect(element).toBeInTheDocument()
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Ripulisce il DOM dopo ogni test (Vitest non lo fa da solo senza l'opzione "globals").
afterEach(() => cleanup());

// jsdom non calcola le dimensioni: la mappa risulterebbe di 0x0 pixel e il gruppo dei marker
// (leaflet.markercluster) non mostrerebbe nessun marker, perché mostra solo quelli nell'area visibile.
for (const [proprieta, valore] of [['clientWidth', 800], ['clientHeight', 600]]) {
  const originale = Object.getOwnPropertyDescriptor(HTMLElement.prototype, proprieta);
  Object.defineProperty(HTMLElement.prototype, proprieta, {
    configurable: true,
    get() {
      return this.classList && this.classList.contains('leaflet-container') ? valore : originale.get.call(this);
    },
  });
}
