import { test, expect } from 'vitest';
import { linkIndicazioni } from './indicazioni';

test('link alle indicazioni di Google Maps con le coordinate della spiaggia', () => {
  expect(linkIndicazioni({ latitude: 37.8735, longitude: 15.303 })).toBe(
    'https://www.google.com/maps/dir/?api=1&destination=37.8735%2C15.303'
  );
  expect(linkIndicazioni({ latitude: -33.5, longitude: -70.25 })).toBe(
    'https://www.google.com/maps/dir/?api=1&destination=-33.5%2C-70.25'
  );
});

test('senza coordinate valide nessun link', () => {
  expect(linkIndicazioni(null)).toBeNull();
  expect(linkIndicazioni({ latitude: '37', longitude: 15 })).toBeNull();
  expect(linkIndicazioni({ latitude: 95, longitude: 15 })).toBeNull();
  expect(linkIndicazioni({ latitude: 37, longitude: NaN })).toBeNull();
});
