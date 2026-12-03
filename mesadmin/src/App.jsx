import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Bot, LogOut, Ticket } from 'lucide-react';
import Login from './components/Login.jsx';
import Tablero from './components/Tablero.jsx';
import Detalle from './components/Detalle.jsx';
import EditorBot from './components/EditorBot.jsx';
import { API, api, sesion } from './lib/api.js';

export default function App() {
  const [s, setS] = useState(sesion.leer);
  const salir = () => { sesion.borrar(); setS(null); };
  if (!s) return <Login alEntrar={(n) => { sesion.guardar(n); setS(n); }} />;
  return <Panel s={s} salir={salir} />;
}

function Panel({ s, salir }) {
  const [vista, setVista] = useState('tickets');
  const [tickets, setTickets] = useState([]);
  const [abierto, setAbierto] = useState(null);
  const [revision, setRevision] = useState(0);
  const [enVivo, setEnVivo] = useState(false);

  useEffect(() => {
    const socket = io(API, { auth: { token: s.token } });
    const refrescar = () => {
      setRevision((r) => r + 1);
      api('/tickets').then(setTickets).catch((e) => e.status === 401 && salir());
    };
    socket.on('connect', () => { setEnVivo(true); refrescar(); });
    socket.on('disconnect', () => setEnVivo(false));
    socket.on('connect_error', (e) => { setEnVivo(false); if (e.message === 'sin sesión') salir(); });
    socket.on('cambio', refrescar);
    return () => socket.disconnect();
  }, [s.token]);

  const cerrarSesion = () => { api('/auth/salir', {}).catch(() => {}); salir(); };

  return (
    <div className="panel">
      <nav>
        <strong>MesaBot</strong>
        <button className={vista === 'tickets' ? 'activo' : ''} onClick={() => setVista('tickets')}><Ticket size={18} />{s.usuario.rol === 'tecnico' ? 'Visitas' : 'Tickets'}</button>
        {s.usuario.rol === 'admin' && <button className={vista === 'bot' ? 'activo' : ''} onClick={() => setVista('bot')}><Bot size={18} />Editor del bot</button>}
        <div className="quien"><span>{s.usuario.nombre}</span><small className={enVivo ? '' : 'error'}>{enVivo ? 'En vivo' : 'Reconectando…'}</small></div>
        <button onClick={cerrarSesion}><LogOut size={18} />Salir</button>
      </nav>
      <main>
        {vista === 'tickets' ? <Tablero tickets={tickets} alAbrir={setAbierto} /> : <EditorBot />}
      </main>
      {abierto && <Detalle id={abierto} rol={s.usuario.rol} revision={revision} alCerrar={() => setAbierto(null)} />}
    </div>
  );
}
