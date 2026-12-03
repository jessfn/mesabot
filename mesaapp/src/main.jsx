import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import '@mesabot/shared/theme.css';
import './estilos.css';

// Actualización automática: busca versión nueva cada minuto y al recuperar señal.
// Los datos viven en IndexedDB, así que recargar no pierde nada.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const buscar = () => navigator.onLine && reg.update().catch(() => {});
    setInterval(buscar, 60_000);
    addEventListener('online', buscar);
  }
});

createRoot(document.getElementById('root')).render(<App />);
