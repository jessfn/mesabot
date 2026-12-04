import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, Bot, Download, LogOut, MessageCircle, Ticket, User, WifiOff } from 'lucide-react';
import Chat from './components/Chat.jsx';
import MisTickets from './components/MisTickets.jsx';
import Login from './components/Login.jsx';
import Popup from './components/Popup.jsx';
import { api } from './lib/api.js';
import { borrarDatos, db } from './lib/db.js';
import { useConexion } from './lib/sync.js';

export default function App() {
  const sesion = useLiveQuery(async () => (await db.meta.get('sesion'))?.valor ?? null);
  if (sesion === undefined) return null;
  return sesion ? <Principal sesion={sesion} /> : <Login />;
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
  const cerrarSesion = () => db.meta.delete('sesion');
  const { enLinea, escribiendo } = useConexion(sesion.token, cerrarSesion);
  const tickets = useLiveQuery(() => db.tickets.orderBy('creado').toArray(), [], []);
  const mensajes = useLiveQuery(() => db.mensajes.orderBy('creado').toArray(), [], []);
  const pendientes = mensajes.filter((m) => m.pendiente).length;

  // Notificación del sistema cuando llega respuesta y la app está en segundo plano.
  const ultimo = mensajes.filter((m) => ['agente', 'tecnico', 'sistema'].includes(m.autor) && !m.pendiente).at(-1);
  const visto = useRef(null);
  useEffect(() => {
    if (!ultimo) return;
    if (visto.current && ultimo.creado > visto.current && document.hidden && globalThis.Notification?.permission === 'granted') {
      navigator.serviceWorker?.ready.then((r) => r.showNotification(ultimo.nombre || 'MesaBot', { body: ultimo.texto, icon: '/icono.svg' }));
    }
    visto.current = Math.max(visto.current || 0, ultimo.creado);
  }, [ultimo?.id]);
  const [permiso, setPermiso] = useState(globalThis.Notification?.permission);

  async function salir() {
    await api('/auth/salir', {}).catch(() => {});
    await borrarDatos();
    await cerrarSesion();
  }

  const tabs = [['chat', 'Chat', MessageCircle], ['tickets', 'Mis tickets', Ticket], ['perfil', 'Perfil', User]];

  return (
    <div className="app">
      <header>
        <span className="avatar"><Bot size={20} /></span>
        <div><b>MesaBot</b><small>{escribiendo ? `${escribiendo.nombre} está escribiendo…` : enLinea ? 'En línea' : 'Sin conexión'}</small></div>
        {instalar && <button onClick={instalar}><Download size={18} />Instalar</button>}
      </header>
      {!enLinea && <div className="sinred"><WifiOff size={14} />Sin internet · el asistente sigue respondiendo</div>}

      {vista === 'chat' && <Chat tickets={tickets} mensajes={mensajes} enLinea={enLinea} elegido={elegido} setElegido={setElegido} escribiendo={escribiendo} verHistorial={() => setVista('historial')} />}

      {(vista === 'tickets' || vista === 'historial') && <MisTickets key={vista} inicial={vista === 'historial' ? 'historial' : 'curso'} tickets={tickets} mensajes={mensajes} abrir={(id) => { setElegido(id); setVista('chat'); }} />}

      {vista === 'perfil' && (
        <div className="lista">
          <h2>{sesion.usuario.nombre}</h2>
          <p className="mut">{sesion.usuario.correo}<br />{sesion.usuario.area}</p>
          {permiso === 'default' && <button className="btn" onClick={() => Notification.requestPermission().then(setPermiso)}><Bell size={18} />Activar notificaciones</button>}
          <button className="btn peligro" onClick={() => setSaliendo(true)}><LogOut size={18} />Cerrar sesión</button>
        </div>
      )}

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
