import { defineConfig } from 'vitest/config';

// Pruebas de reglas de Firestore. Necesitan el emulador: `npm run test:rules`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
