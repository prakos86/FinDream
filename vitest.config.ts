import path from 'path';
import { defineConfig } from 'vitest/config';

// Pruebas unitarias (las de reglas de Firestore van aparte: vitest.rules.config.ts).
export default defineConfig({
  resolve: {
    alias: [
      // pdfjs-dist moderno no corre en Node; ver tests/helpers/pdfjs-node.ts
      { find: /^pdfjs-dist$/, replacement: path.resolve(__dirname, 'tests/helpers/pdfjs-node.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'cloudflare/email-worker/test/**/*.test.ts'],
    restoreMocks: true,
  },
});
