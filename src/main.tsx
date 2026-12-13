import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';

// Service Worker (vite-plugin-pwa): cachea la app para abrirla sin conexión
// y se actualiza solo cuando hay un nuevo despliegue en Vercel.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
