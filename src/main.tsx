import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { scrubStoredProfiles } from './security';

// Borra PINs/contraseñas que versiones anteriores dejaron en localStorage
scrubStoredProfiles();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
