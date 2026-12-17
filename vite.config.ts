import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    // Versión que se adjunta a «Reportar un problema»: commit con el que se compiló (Vercel lo define en el build).
    define: {
      __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id: string) => {
            // React core: siempre necesario. Antes (forma de objeto) react-dom acababa dentro de vendor-charts, así que la
            // librería de gráficos (~115 kB gzip) se descargaba siempre al abrir, incluso en la portada.
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
            // Firebase
            if (/node_modules\/(firebase|@firebase|idb|re2js)\//.test(id)) return 'vendor-firebase';
            // Charts y sus dependencias: solo en Movimientos/Sueños (carga diferida)
            if (/node_modules\/(recharts|recharts-scale|d3-[^/]+|@reduxjs\/toolkit|react-redux|redux|redux-thunk|reselect|immer|decimal\.js-light|es-toolkit|victory-vendor|internmap|eventemitter3|react-is|clsx|tiny-invariant|use-sync-external-store)\//.test(id)) return 'vendor-charts';
            // Animaciones
            if (/node_modules\/(motion|motion-dom|motion-utils|framer-motion)\//.test(id)) return 'vendor-motion';
            // Iconos
            if (/node_modules\/lucide-react\//.test(id)) return 'vendor-lucide';
            // PDF y Excel: se cargan bajo demanda al importar documentos
            if (/node_modules\/pdfjs-dist\//.test(id)) return 'vendor-pdf';
            if (/node_modules\/xlsx\//.test(id)) return 'vendor-xlsx';
            return undefined;
          },
        },
      },
      // Aumentar warning threshold para chunks grandes
      chunkSizeWarningLimit: 1000,
    },
  };
});
