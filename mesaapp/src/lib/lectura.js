import { useEffect, useState } from 'react';
import { porMarcar } from '@mesabot/shared';
import { api } from './api.js';
import { sincronizar } from './sync.js';

const enviados = new Set();

// Avisa a la mesa que sus mensajes se vieron: solo con la app a la vista y con conexión.
export function useLectura(mensajes, activo) {
  const [aLaVista, setALaVista] = useState(() => !document.hidden);
  useEffect(() => {
    const cambiar = () => setALaVista(!document.hidden);
    document.addEventListener('visibilitychange', cambiar);
    return () => document.removeEventListener('visibilitychange', cambiar);
  }, []);
  useEffect(() => {
    if (!activo || !aLaVista) return;
    for (const [ticket, todos] of porMarcar(mensajes, ['agente', 'tecnico'])) {
      const ids = todos.filter((i) => !enviados.has(i)).slice(0, 500);
      if (!ids.length) continue;
      ids.forEach((i) => enviados.add(i));
      api(`/tickets/${ticket}/leido`, { ids }).then(sincronizar).catch(() => ids.forEach((i) => enviados.delete(i)));
    }
  }, [mensajes, activo, aLaVista]);
}
