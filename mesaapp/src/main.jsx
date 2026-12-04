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

// iOS ignora la etiqueta viewport al pellizcar: se cancela el gesto.
for (const gesto of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(gesto, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

createRoot(document.getElementById('root')).render(<App />);
