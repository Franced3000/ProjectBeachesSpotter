// Aggiunge a Vitest i matcher di jest-dom, ad esempio:
// expect(element).toBeInTheDocument()
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Ripulisce il DOM dopo ogni test (Vitest non lo fa da solo senza l'opzione "globals").
afterEach(() => cleanup());
