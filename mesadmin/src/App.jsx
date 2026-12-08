import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Archive, Bell, Bot, CalendarClock, Headset, LayoutDashboard, LogOut, Settings, ShieldCheck, Smartphone, Ticket, Users, UsersRound } from 'lucide-react';
import { estaAbierto, puedeAtender } from '@mesabot/shared';
import Login from './components/Login.jsx';
import Inicio from './components/Inicio.jsx';
import Tablero from './components/Tablero.jsx';
import Visitas from './components/Visitas.jsx';
import Equipo from './components/Equipo.jsx';
import Historial from './components/Historial.jsx';
import Usuarios from './components/Usuarios.jsx';
import UsuariosApp from './components/UsuariosApp.jsx';
import Ajustes from './components/Ajustes.jsx';
import Detalle from './components/Detalle.jsx';
import EditorBot from './components/EditorBot.jsx';
import Vacunas from './components/Vacunas.jsx';
import NuevaClave from './components/NuevaClave.jsx';
import { API, api, sesion } from './lib/api.js';

const ROLES = { agente: 'Mesa de ayuda · N1', tecnico: 'Soporte técnico · N2', subdirector: 'Subdirección · N3', admin: 'Administrador' };

const VISTAS = [
  ['inicio', 'Inicio', 'Resumen de la mesa de servicio', LayoutDashboard, ['agente', 'subdirector', 'admin']],
  ['tickets', 'Tickets', 'Casos en atención', Ticket, ['agente', 'tecnico', 'subdirector', 'admin']],
  ['equipo', 'Equipo', 'Quién está disponible y qué atiende', UsersRound, ['agente', 'tecnico', 'subdirector', 'admin']],
  ['visitas', 'Visitas', 'Soporte en sitio', CalendarClock, ['agente', 'tecnico', 'admin']],
  ['historial', 'Historial', 'Tickets cerrados y reportes PDF', Archive, ['agente', 'tecnico', 'subdirector', 'admin']],
  ['vacunas', 'Vacunas', 'Soluciones que el asistente aplica solo', ShieldCheck, ['agente', 'tecnico', 'subdirector', 'admin']],
  ['usuarios', 'Usuarios y permisos', 'Equipo de atención, niveles y accesos', Users, ['admin']],
  ['usuariosapp', 'Usuarios de la app', 'Personas que piden ayuda desde su dispositivo', Smartphone, ['admin']],
  ['bot', 'Chatbot', 'Preguntas y soluciones del asistente', Bot, ['admin']],
  ['ajustes', 'Configuración', 'Logotipos de los reportes', Settings, ['admin']]
];

export default function App() {
  const [s, setS] = useState(sesion.leer);
  const salir = () => { sesion.borrar(); setS(null); };
  if (!s) return <Login alEntrar={(n) => { sesion.guardar(n); setS(n); }} />;
  if (s.usuario.cambiar_clave) {
    const guardar = async (nueva) => {
      await api('/auth/clave', { nueva });
      const n = { ...s, usuario: { ...s.usuario, cambiar_clave: false } };
      sesion.guardar(n);
      setS(n);
    };
    return <NuevaClave nombre={s.usuario.nombre} guardar={guardar} salir={() => { api('/auth/salir', {}).catch(() => {}); salir(); }} />;
  }
  return <Panel s={s} salir={salir} />;
}

function Panel({ s, salir }) {
  const vistas = VISTAS.filter((v) => v[4].includes(s.usuario.rol));
  const [vista, setVista] = useState(() => vistas.find((v) => v[0] === location.hash.slice(1))?.[0] ?? vistas[0][0]);
  const [tickets, setTickets] = useState([]);
  const [equipo, setEquipo] = useState([]);
  const [abierto, setAbierto] = useState(null);
  const [revision, setRevision] = useState(0);
  const [cambiosVacunas, setCambiosVacunas] = useState(0);
  const [enVivo, setEnVivo] = useState(false);
  const [escribiendo, setEscribiendo] = useState(null);
  const conexion = useRef(null);
  const ultimo = useRef(0);
  const ir = (v) => { setVista(v); history.replaceState(null, '', `#${v}`); };

  useEffect(() => {
    const socket = io(API, { auth: { token: s.token } });
    conexion.current = socket;
    let espera;
    const verEquipo = () => api('/equipo').then(setEquipo).catch(() => {});
    const refrescar = () => {
      verEquipo();
      setRevision((r) => r + 1);
      api('/tickets').then(setTickets).catch((e) => e.status === 401 && salir());
    };
    socket.on('connect', () => { setEnVivo(true); refrescar(); });
    socket.on('disconnect', () => setEnVivo(false));
    socket.on('equipo', verEquipo);
    socket.on('bot', () => setCambiosVacunas((n) => n + 1));
    socket.on('connect_error', (e) => { setEnVivo(false); if (e.message === 'sin sesión') salir(); });
    socket.on('cambio', () => { setEscribiendo(null); refrescar(); });
    socket.on('escribiendo', (e) => { setEscribiendo(e); clearTimeout(espera); espera = setTimeout(() => setEscribiendo(null), 3000); });
    return () => { clearTimeout(espera); socket.disconnect(); };
  }, [s.token]);

  const avisarEscribiendo = (id) => {
    if (Date.now() - ultimo.current < 1500) return;
    ultimo.current = Date.now();
    conexion.current?.emit('escribiendo', id);
  };

  // Mi cola: lo que me asignaron más lo que nadie ha podido recibir en mi nivel.
  const miCola = tickets.filter((t) => t.estado === 'en_cola' && puedeAtender(s.usuario.rol, t.nivel) && (s.usuario.rol === 'admin' || !t.asignado_id || t.asignado_id === s.usuario.id));
  const yo = equipo.find((u) => u.id === s.usuario.id);
  const cambiarDisponible = () => api('/equipo/disponible', { disponible: !yo.disponible }).catch(() => {});
  const enCola = miCola.length;
  // Aviso cuando me asignan un caso.
  const conocidos = useRef(null);
  const [llegada, setLlegada] = useState(null);
  useEffect(() => {
    if (!tickets.length) return;
    const mios = tickets.filter((t) => t.estado === 'en_cola' && t.asignado_id === s.usuario.id);
    const nuevo = conocidos.current && mios.find((t) => !conocidos.current.has(t.id));
    if (nuevo) setLlegada(nuevo);
    conocidos.current = new Set(mios.map((t) => t.id));
  }, [tickets]);
  useEffect(() => { document.title = `${enCola ? `(${enCola}) ` : ''}Mesa de Servicio · Panel`; }, [enCola]);
  const insignia = { tickets: enCola, visitas: tickets.filter((t) => t.visita && t.nivel === 2 && estaAbierto(t.estado)).length };
  const actual = vistas.find((v) => v[0] === vista) ?? vistas[0];
  const Icono = actual[3];
  const iniciales = s.usuario.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const cerrarSesion = () => { api('/auth/salir', {}).catch(() => {}); salir(); };

  return (
    <div className="panel">
      <nav>
        <strong><Headset />Mesa de Servicio</strong>
        {vistas.map(([id, nombre, , Icono]) => (
          <button key={id} className={actual[0] === id ? 'activo' : ''} onClick={() => ir(id)}>
            <Icono />{nombre}{insignia[id] > 0 && <em>{insignia[id]}</em>}
          </button>
        ))}
        <button className="salir" onClick={cerrarSesion} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut /></button>
      </nav>
      <main>
        <header className="superior">
          <span className="icono"><Icono /></span>
          <div className="titulo"><h1>{actual[1]}</h1><p>{actual[2]}</p></div>
          <span className={`pill estado ${enVivo ? 'ok' : 'warn'}`}>{enVivo ? '● En vivo' : 'Reconectando…'}</span>
          {yo && (
            <button className={`disponible ${yo.disponible ? 'si' : ''}`} onClick={cambiarDisponible} aria-pressed={yo.disponible} title={yo.disponible ? 'Estás recibiendo casos' : 'No se te asignan casos'}>
              <i />{yo.disponible ? 'Disponible' : 'Ausente'}
            </button>
          )}
          {vistas.some((v) => v[0] === 'tickets') && (
            <button className="redondo" onClick={() => ir('tickets')} aria-label={`${enCola} tickets en cola`} title="Tickets en cola"><Bell />{enCola > 0 && <em>{enCola}</em>}</button>
          )}
          <span className="avatar" aria-hidden="true">{iniciales}</span>
          <span className="quien"><b>{s.usuario.nombre}</b><small>{ROLES[s.usuario.rol]}</small></span>
        </header>
        <div className="contenido">
        {actual[0] === 'inicio' && <Inicio tickets={tickets} ir={ir} />}
        {actual[0] === 'tickets' && <Tablero rol={s.usuario.rol} yo={s.usuario.id} tickets={tickets} alAbrir={setAbierto} escribiendo={escribiendo} />}
        {actual[0] === 'equipo' && <Equipo equipo={equipo} tickets={tickets} yo={s.usuario.id} alAbrir={setAbierto} />}
        {actual[0] === 'visitas' && <Visitas tickets={tickets} alAbrir={setAbierto} />}
        {actual[0] === 'historial' && <Historial tickets={tickets} alAbrir={setAbierto} />}
        {actual[0] === 'vacunas' && <Vacunas rol={s.usuario.rol} cambios={cambiosVacunas} alAbrir={setAbierto} />}
        {actual[0] === 'usuarios' && <Usuarios yo={s.usuario.id} />}
        {actual[0] === 'usuariosapp' && <UsuariosApp />}
        {actual[0] === 'bot' && <EditorBot />}
        {actual[0] === 'ajustes' && <Ajustes />}
        </div>
      </main>
      {llegada && (
        <div className="llegada" role="status">
          <Bell size={16} />
          <span>Te asignaron <b>{llegada.folio}</b></span>
          <button className="btn p" onClick={() => { setAbierto(llegada.id); setLlegada(null); }}>Abrir</button>
          <button className="btn" onClick={() => setLlegada(null)}>Cerrar</button>
        </div>
      )}
      {abierto && <Detalle key={abierto} id={abierto} equipo={equipo} rol={s.usuario.rol} revision={revision} alCerrar={() => setAbierto(null)} escribiendo={escribiendo} avisarEscribiendo={avisarEscribiendo} />}
    </div>
  );
}
