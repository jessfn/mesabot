import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bot, Download, MessageCircle, Ticket, User, WifiOff } from 'lucide-react';
import Chat from './components/Chat.jsx';
import MisTickets from './components/MisTickets.jsx';
import Login from './components/Login.jsx';
import Popup from './components/Popup.jsx';
import Avisos from './components/Avisos.jsx';
import Perfil from './components/Perfil.jsx';
import NuevaClave from './components/NuevaClave.jsx';
import { desuscribir, suscribir } from './lib/push.js';
import { api } from './lib/api.js';
import { borrarDatos, db } from './lib/db.js';
import { useConexion } from './lib/sync.js';
import { estaAbierto } from '@mesabot/shared';

export default function App() {
  const sesion = useLiveQuery(async () => (await db.meta.get('sesion'))?.valor ?? null);
  if (sesion === undefined) return null;
  if (!sesion) return <Login />;
  if (sesion.usuario.cambiar_clave) {
    const guardar = async (nueva) => {
      await api('/auth/clave', { nueva });
      await db.meta.put({ clave: 'sesion', valor: { ...sesion, usuario: { ...sesion.usuario, cambiar_clave: false } } });
    };
    const salir = () => { api('/auth/salir', {}).catch(() => {}); db.meta.delete('sesion'); };
    return <NuevaClave nombre={sesion.usuario.nombre} guardar={guardar} salir={salir} />;
  }
  return <Principal sesion={sesion} />;
}

function useInstalacion() {
  const [evento, setEvento] = useState(null);
  useEffect(() => {
    const guardar = (e) => { e.preventDefault(); setEvento(e); };
    addEventListener('beforeinstallprompt', guardar);
    return () => removeEventListener('beforeinstallprompt', guardar);
  }, []);
  return evento && (() => { evento.prompt(); setEvento(null); });
}

function Principal({ sesion }) {
  const [vista, setVista] = useState('chat');
  const [elegido, setElegido] = useState(null);
  const [saliendo, setSaliendo] = useState(false);
  const instalar = useInstalacion();
  const cerrarSesion = () => { desuscribir().catch(() => {}); return db.meta.delete('sesion'); };
  const { enLinea, escribiendo } = useConexion(sesion.token, cerrarSesion);
  const tickets = useLiveQuery(() => db.tickets.orderBy('creado').toArray(), [], []);
  const mensajes = useLiveQuery(() => db.mensajes.orderBy('creado').toArray(), [], []);
  const pendientes = mensajes.filter((m) => m.pendiente).length;
  useEffect(() => { if (enLinea) suscribir().catch(() => {}); }, [enLinea]);

  // Ticket que pidió abrir una notificación: con la app cerrada llega en la dirección, abierta llega como mensaje.
  const [pedido, setPedido] = useState(() => new URLSearchParams(location.search).get('ticket'));
  useEffect(() => {
    const recibir = (e) => e.data?.ticketId && setPedido(e.data.ticketId);
    navigator.serviceWorker?.addEventListener('message', recibir);
    return () => navigator.serviceWorker?.removeEventListener('message', recibir);
  }, []);
  useEffect(() => {
    const t = tickets.find((x) => x.id === pedido);
    if (!t) return;
    setElegido(t.id);
    setVista(estaAbierto(t.estado) ? 'chat' : 'historial');
    setPedido(null);
    history.replaceState(null, '', '/');
  }, [pedido, tickets]);

  async function salir() {
    await desuscribir().catch(() => {});
    await api('/auth/salir', {}).catch(() => {});
    await borrarDatos();
    await cerrarSesion();
  }

  const tabs = [['chat', 'Chat', MessageCircle], ['tickets', 'Mis tickets', Ticket], ['perfil', 'Perfil', User]];

  return (
    <div className="app">
      <header>
        <span className="avatar"><Bot size={20} /></span>
        <div><b>Mesa de Servicio</b><small>{escribiendo ? `${escribiendo.nombre} está escribiendo…` : enLinea ? 'En línea' : 'Sin conexión'}</small></div>
        {instalar && <button onClick={instalar}><Download size={18} />Instalar</button>}
      </header>
      {!enLinea && <div className="sinred"><WifiOff size={14} />Sin internet · el asistente sigue respondiendo</div>}

      {vista === 'chat' && <Avisos compacto enLinea={enLinea} />}
      {vista === 'chat' && <Chat tickets={tickets} mensajes={mensajes} enLinea={enLinea} elegido={elegido} setElegido={setElegido} escribiendo={escribiendo} verHistorial={() => setVista('historial')} />}

      {(vista === 'tickets' || vista === 'historial') && <MisTickets key={vista} inicial={vista === 'historial' ? 'historial' : 'curso'} tickets={tickets} mensajes={mensajes} abrir={(id) => { setElegido(id); setVista('chat'); }} />}

      {vista === 'perfil' && <Perfil usuario={sesion.usuario} tickets={tickets} enLinea={enLinea} pendientes={mensajes.filter((m) => m.pendiente && !tickets.some((t) => t.id === m.ticket_id && t.estado === 'diagnostico')).length} instalar={instalar}
        verTickets={(p) => setVista(p === 'historial' ? 'historial' : 'tickets')} salir={() => setSaliendo(true)} />}

      <nav>
        {tabs.map(([id, texto, Icono]) => (
          <button key={id} className={(vista === 'historial' ? 'tickets' : vista) === id ? 'activo' : ''} onClick={() => setVista(id)}><Icono size={20} />{texto}</button>
        ))}
      </nav>

      {saliendo && (
        <Popup titulo="¿Cerrar sesión?" alCerrar={() => setSaliendo(false)}
          texto={pendientes ? `Se perderán ${pendientes} mensajes que no se han enviado al servidor.` : 'Se borrarán los datos guardados en este celular.'}
          acciones={[{ texto: 'Cerrar sesión', principal: true, hacer: salir }, { texto: 'Cancelar' }]} />
      )}
    </div>
  );
}
