import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { PaginaLegal } from './components/PaginaLegal';
import './index.css';
import { scrubStoredProfiles } from './security';
import { esRutaLegal } from './legal/rutas';

// Borra PINs/contraseñas que versiones anteriores dejaron en localStorage
scrubStoredProfiles();

const paginaLegal = typeof window !== 'undefined' && esRutaLegal(window.location.pathname);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {paginaLegal ? <PaginaLegal /> : <App />}
  </StrictMode>,
);
