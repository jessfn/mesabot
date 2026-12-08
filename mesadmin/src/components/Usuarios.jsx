import { useEffect, useState } from 'react';
import { Briefcase, Building2, Check, Copy, Headset, Mail, Phone, RefreshCw, ShieldCheck, Smartphone, UserPlus, Wrench, X, Landmark, Search } from 'lucide-react';
import { ROLES_NOMBRE } from '@mesabot/shared';
import { api } from '../lib/api.js';
import { fecha } from '../lib/formato.js';

const ROLES = {
  agente: ['N1', 'Mesa de ayuda', Headset, 'Responde por mensaje y escala a Soporte técnico.'],
  tecnico: ['N2', 'Soporte técnico', Wrench, 'Ayuda por mensaje, programa visitas y escala a Subdirección.'],
  subdirector: ['N3', 'Subdirección', Landmark, 'Registra decisiones y aprueba vacunas.'],
  admin: ['AD', 'Administrador', ShieldCheck, 'Acceso a todo, incluidas cuentas y configuración.'],
  usuario: ['AP', 'Usuario de la app', Smartphone, 'Pide ayuda desde el celular y ve solo sus casos.']
};
const NO = '—';
const PERMISOS = [
  // función, N1, N2, N3, admin, usuario
  ['Pedir ayuda desde la app', NO, NO, NO, NO, 'Sí'],
  ['Responder casos', 'Los de su nivel', 'Los de su nivel', 'Los de su nivel', 'Todos', 'Los propios'],
  ['Escalar o devolver', 'Escala a N2', 'Escala o devuelve', 'Devuelve a N2', 'Todos', NO],
  ['Visitas', 'Consulta', 'Programa', NO, 'Todas', NO],
  ['Registrar decisiones', NO, NO, 'Sí', 'Sí', NO],
  ['Vacunas', 'Propone', 'Propone', 'Aprueba', 'Aprueba', NO],
  ['Resumen e indicadores', 'Sí', NO, 'Sí', 'Sí', NO],
  ['Usuarios, chatbot y configuración', NO, NO, NO, 'Sí', NO]
];
const iniciales = (n = '') => n.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
// Sin caracteres que se confundan al dictarla.
const generar = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 54]).join('');

export default function Usuarios({ yo }) {
  const [lista, setLista] = useState([]);
  const [pestana, setPestana] = useState('personas');
  const [filtro, setFiltro] = useState({ q: '', rol: '', estado: '' });
  const [edit, setEdit] = useState(null);
  const [log, setLog] = useState([]);
  const [error, setError] = useState('');
  const cargar = () => Promise.all([api('/usuarios').then(setLista), api('/bitacora').then(setLog)]).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);

  const cuantos = (rol) => lista.filter((u) => u.rol === rol && u.activo).length;
  const vacios = ['agente', 'tecnico', 'subdirector'].filter((r) => lista.length && !cuantos(r));
  const visibles = lista.filter((u) => (!filtro.rol || u.rol === filtro.rol)
    && (!filtro.estado || (filtro.estado === 'activos') === u.activo)
    && `${u.nombre} ${u.correo} ${u.area} ${u.cargo ?? ''} ${u.telefono ?? ''}`.toLowerCase().includes(filtro.q.toLowerCase()));

  return (
    <div className="usr">
      {error && <div className="error" role="alert">{error}</div>}
      <div className="usr-roles">
        {Object.entries(ROLES).map(([id, [corto, nombre, Icono]]) => (
          <button key={id} className={`usr-rol r-${id}`} aria-pressed={filtro.rol === id} onClick={() => { setFiltro({ ...filtro, rol: filtro.rol === id ? '' : id }); setPestana('personas'); }}>
            <i><Icono size={18} /></i><b>{cuantos(id)}</b><span>{id === 'admin' || id === 'usuario' ? nombre : `${corto} · ${nombre}`}</span>
          </button>
        ))}
      </div>
      {vacios.length > 0 && <div className="usr-aviso" role="status">No hay nadie activo en {vacios.map((r) => ROLES[r][1]).join(' ni en ')}: los casos de ese nivel se quedarían sin atender.</div>}

      <div className="usr-barra">
        <div className="usr-pestanas" role="tablist">
          {[['personas', 'Personas'], ['permisos', 'Permisos'], ['bitacora', 'Bitácora']].map(([id, t]) => (
            <button key={id} role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)}>{t}</button>
          ))}
        </div>
        <button className="btn p" onClick={() => setEdit({ rol: '', activo: true })}><UserPlus size={16} />Nueva cuenta</button>
      </div>

      {pestana === 'personas' && <>
        <div className="filtros">
          <label className="usr-buscar"><Search size={15} /><input aria-label="Buscar" placeholder="Buscar por nombre, correo, teléfono, cargo o área" value={filtro.q} onChange={(e) => setFiltro({ ...filtro, q: e.target.value })} /></label>
          <select aria-label="Estado de la cuenta" value={filtro.estado} onChange={(e) => setFiltro({ ...filtro, estado: e.target.value })}>
            <option value="">Todas las cuentas</option><option value="activos">Activas</option><option value="suspendidos">Suspendidas</option>
          </select>
        </div>
        <div className="usr-lista">
          {visibles.map((u) => (
            <button key={u.id} className={`usr-persona r-${u.rol} ${u.activo ? '' : 'baja'}`} onClick={() => setEdit(u)} aria-label={`Editar ${u.nombre}`}>
              <div className="usr-cab">
                <i>{iniciales(u.nombre)}</i>
                <div><b>{u.nombre}</b><small>{u.cargo || 'Sin cargo registrado'}</small></div>
              </div>
              <span className="usr-chip">{ROLES_NOMBRE[u.rol]}</span>
              <p><Mail size={13} />{u.correo}</p>
              <p><Phone size={13} />{u.telefono || 'Sin teléfono'}</p>
              <p><Building2 size={13} />{u.area || 'Sin área'}</p>
              <div className="usr-pie">
                <span className={`pill ${u.activo ? 'ok' : 'mut'}`}>{u.activo ? 'Activa' : 'Suspendida'}</span>
                {u.cambiar_clave && <span className="pill warn">Contraseña temporal</span>}
                {u.casos > 0 && <span className="pill">{u.casos} {u.casos === 1 ? 'caso' : 'casos'}</span>}
              </div>
            </button>
          ))}
          {lista.length > 0 && !visibles.length && <p className="mut">Nadie coincide con la búsqueda.</p>}
        </div>
      </>}

      {pestana === 'permisos' && (
        <div className="tabla tarjeta usr-matriz">
          <table>
            <thead><tr><th>Función</th><th>N1</th><th>N2</th><th>N3</th><th>Administrador</th><th>Usuario app</th></tr></thead>
            <tbody>{PERMISOS.map(([f, ...v]) => <tr key={f}><td><b>{f}</b></td>{v.map((x, i) => <td key={i} className={x === NO ? 'mut' : 'si'}>{x}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}

      {pestana === 'bitacora' && (
        <div className="tarjeta">
          {!log.length && <p className="mut">Aquí quedará quién crea, cambia o suspende cada cuenta.</p>}
          <ol className="tk-linea">{log.map((x) => <li key={x.id}><b>{x.usuario}</b><span>{x.detalle}</span><small>{x.actor} · {fecha(x.creado)}</small></li>)}</ol>
        </div>
      )}

      {edit && <Ficha inicial={edit} yo={yo} alCerrar={() => setEdit(null)} alGuardar={() => { setEdit(null); cargar(); }} />}
    </div>
  );
}

const PASOS = ['Datos', 'Rol', 'Acceso'];

function Ficha({ inicial, yo, alCerrar, alGuardar }) {
  const nueva = !inicial.id;
  const [d, setD] = useState(() => ({ nombre: '', correo: '', telefono: '', cargo: '', area: '', ...Object.fromEntries(Object.entries(inicial).filter(([, v]) => v !== null)), clave: nueva ? generar() : '' }));
  const [paso, setPaso] = useState(0);
  const [error, setError] = useState('');
  const [creada, setCreada] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const cambiar = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const soyYo = d.id === yo;
  const suelta = !nueva && inicial.casos > 0 && (!d.activo || (d.rol !== inicial.rol && d.rol !== 'admin'));

  async function enviar(e) {
    e.preventDefault();
    setError('');
    if (paso === 1 && !d.rol) return setError('Elige un rol.');
    if (paso < 2) return setPaso(paso + 1);
    setEnviando(true);
    try {
      await api(nueva ? '/usuarios' : `/usuarios/${d.id}`, d);
      if (d.clave) setCreada(true); else alGuardar();
    } catch (err) {
      setError(err.message);
      if (/nombre|teléfono|correo|cargo|área/i.test(err.message)) setPaso(0);
    }
    setEnviando(false);
  }
  const copiar = () => navigator.clipboard.writeText(`Correo: ${d.correo}\nContraseña temporal: ${d.clave}`).then(() => setCopiado(true)).catch(() => {});
  const entrada = (k, etiqueta, Icono, props) => (
    <label>{etiqueta}<span className="usr-campo"><Icono size={15} /><input value={d[k]} onChange={cambiar(k)} required {...props} /></span></label>
  );

  return (
    <div className="velo">
      <form className="hoja usr-ficha" onSubmit={enviar}>
        <div className="encabezado"><h2>{creada ? 'Listo' : nueva ? 'Nueva cuenta' : d.nombre}</h2><button type="button" className="btn" onClick={creada ? alGuardar : alCerrar} aria-label="Cerrar"><X size={16} /></button></div>
        {creada ? <>
          <div className="usr-listo"><i><Check size={28} /></i><p>Entrega estos datos a {d.nombre}. La contraseña no se vuelve a mostrar y deberá cambiarla al entrar.</p></div>
          <div className="usr-credencial"><small>Correo</small><b>{d.correo}</b><small>Contraseña temporal</small><code>{d.clave}</code></div>
          <button type="button" className="btn" onClick={copiar}><Copy size={15} />{copiado ? 'Copiado' : 'Copiar datos'}</button>
          <button type="button" className="btn p" onClick={alGuardar}>Terminar</button>
        </> : <>
          <ol className="usr-pasos">{PASOS.map((p, i) => <li key={p} className={i === paso ? 'actual' : i < paso ? 'hecho' : ''}><b>{i < paso ? <Check size={12} /> : i + 1}</b>{p}</li>)}</ol>

          {paso === 0 && <div className="usr-rejilla">
            <div className="ancho">{entrada('nombre', 'Nombre completo', UserPlus, { placeholder: 'Nombre y apellidos', maxLength: 80, autoFocus: true })}</div>
            <div className="ancho">{entrada('correo', 'Correo institucional', Mail, { type: 'email', placeholder: 'nombre@institucion.gob.mx', maxLength: 120, readOnly: !nueva })}</div>
            {entrada('telefono', 'Teléfono', Phone, { type: 'tel', inputMode: 'tel', placeholder: '10 dígitos', pattern: '(\\+52)?(?:\\D*\\d){10}\\D*', title: '10 dígitos' })}
            {entrada('cargo', 'Cargo', Briefcase, { placeholder: 'Puesto que ocupa', maxLength: 80 })}
            <div className="ancho">{entrada('area', 'Área', Building2, { placeholder: 'Dirección o departamento', maxLength: 80 })}</div>
          </div>}

          {paso === 1 && <div className="usr-opciones" role="radiogroup" aria-label="Rol">
            {Object.entries(ROLES).map(([id, [corto, nombre, Icono, texto]]) => (
              <button type="button" key={id} role="radio" aria-checked={d.rol === id} className={`r-${id}`} disabled={soyYo && id !== 'admin'} onClick={() => setD({ ...d, rol: id })}>
                <i><Icono size={18} /></i><span><b>{id === 'admin' || id === 'usuario' ? nombre : `${corto} · ${nombre}`}</b><small>{texto}</small></span>
              </button>
            ))}
          </div>}

          {paso === 2 && <>
            <div className="usr-resumen"><b>{d.nombre}</b><span>{ROLES_NOMBRE[d.rol]} · {d.cargo}</span><small>{d.correo} · {d.telefono} · {d.area}</small></div>
            <label>{nueva ? 'Contraseña temporal' : 'Restablecer contraseña (opcional)'}
              <span className="usr-campo"><input value={d.clave} onChange={cambiar('clave')} minLength={8} required={nueva} autoComplete="off" placeholder="Déjala vacía para no cambiarla" />
                <button type="button" className="btn" onClick={() => setD({ ...d, clave: generar() })}><RefreshCw size={14} />Generar</button></span>
            </label>
            {!nueva && !soyYo && <label className="check"><input type="checkbox" checked={d.activo} onChange={(e) => setD({ ...d, activo: e.target.checked })} />Puede iniciar sesión</label>}
            {suelta && <div className="usr-aviso">Tiene {inicial.casos} {inicial.casos === 1 ? 'caso' : 'casos'} en atención. Al guardar vuelven a la cola y se reparten a otra persona.</div>}
          </>}

          {error && <div className="error" role="alert">{error}</div>}
          <div className="usr-botones">
            {paso > 0 && <button type="button" className="btn" onClick={() => { setError(''); setPaso(paso - 1); }}>Atrás</button>}
            <button className="btn p" disabled={enviando}>{paso < 2 ? 'Continuar' : nueva ? 'Crear cuenta' : 'Guardar cambios'}</button>
          </div>
        </>}
      </form>
    </div>
  );
}
