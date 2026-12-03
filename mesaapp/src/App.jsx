import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bot, Download, LogOut, MessageCircle, Ticket, User, WifiOff } from 'lucide-react';
import { ESTADOS, estaAbierto } from '@mesabot/shared';
import Chat from './components/Chat.jsx';
import Login from './components/Login.jsx';
import Popup from './components/Popup.jsx';
import { api } from './lib/api.js';
import { db } from './lib/db.js';
import { useConexion } from './lib/sync.js';
import { folioDe } from './lib/conversacion.js';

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
  const enLinea = useConexion(sesion.token, cerrarSesion);
  const tickets = useLiveQuery(() => db.tickets.orderBy('creado').toArray(), [], []);
  const mensajes = useLiveQuery(() => db.mensajes.orderBy('creado').toArray(), [], []);
  const pendientes = mensajes.filter((m) => m.pendiente).length;

  async function salir() {
    await api('/auth/salir', {}).catch(() => {});
    await Promise.all([db.tickets.clear(), db.mensajes.clear()]);
    await cerrarSesion();
  }

  const tabs = [['chat', 'Chat', MessageCircle], ['tickets', 'Mis tickets', Ticket], ['perfil', 'Perfil', User]];

  return (
    <div className="app">
      <header>
        <span className="avatar"><Bot size={20} /></span>
        <div><b>MesaBot</b><small>{enLinea ? 'En línea' : 'Sin conexión'}</small></div>
        {instalar && <button onClick={instalar}><Download size={18} />Instalar</button>}
      </header>
      {!enLinea && <div className="sinred"><WifiOff size={14} />Sin internet · el asistente sigue respondiendo</div>}

      {vista === 'chat' && <Chat tickets={tickets} mensajes={mensajes} enLinea={enLinea} elegido={elegido} setElegido={setElegido} />}

      {vista === 'tickets' && (
        <div className="lista">
          {!tickets.length && <p className="mut">Aquí aparecerán tus solicitudes de ayuda.</p>}
          {[...tickets].reverse().map((t) => (
            <button key={t.id} className="fila" disabled={!estaAbierto(t.estado)} onClick={() => { setElegido(t.id); setVista('chat'); }}>
              <span><b>{folioDe(t)}</b><small className="mut">{t.categoria} · {new Date(t.creado).toLocaleDateString('es-MX')}</small></span>
              <span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span>
            </button>
          ))}
        </div>
      )}

      {vista === 'perfil' && (
        <div className="lista">
          <h2>{sesion.usuario.nombre}</h2>
          <p className="mut">{sesion.usuario.correo}<br />{sesion.usuario.area}</p>
          <button className="btn peligro" onClick={() => setSaliendo(true)}><LogOut size={18} />Cerrar sesión</button>
        </div>
      )}

      <nav>
        {tabs.map(([id, texto, Icono]) => (
          <button key={id} className={vista === id ? 'activo' : ''} onClick={() => setVista(id)}><Icono size={20} />{texto}</button>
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
