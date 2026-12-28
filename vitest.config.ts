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
    env: {
      VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY || 'test-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: process.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: process.env.VITE_FIREBASE_PROJECT_ID || 'demo-findream',
      VITE_FIREBASE_APP_ID: process.env.VITE_FIREBASE_APP_ID || '1:1:web:demo',
    },
  },
});
