import { useEffect, useState } from 'react';
import { RefreshCw, Search, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { fecha } from '../lib/formato.js';
import { Entrega, generar, iniciales } from './Usuarios.jsx';

const FILTROS = [['', 'Todas', () => true], ['activas', 'Activas', (u) => u.activo], ['abiertas', 'Con solicitud abierta', (u) => u.abiertas > 0],
  ['temporal', 'Sin estrenar', (u) => u.cambiar_clave], ['baja', 'Suspendidas', (u) => !u.activo]];

export default function UsuariosApp() {
  const [lista, setLista] = useState([]);
  const [log, setLog] = useState([]);
  const [pestana, setPestana] = useState('personas');
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('');
  const [area, setArea] = useState('');
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const cargar = () => Promise.all([api('/usuarios-app').then(setLista), api('/usuarios-app/bitacora').then(setLog)]).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);

  const pasa = FILTROS.find(([id]) => id === filtro)[2];
  const areas = [...new Set(lista.map((u) => u.area).filter(Boolean))].sort();
  const visibles = lista.filter((u) => pasa(u) && (!area || u.area === area)
    && `${u.nombre} ${u.correo} ${u.area} ${u.cargo ?? ''} ${u.telefono ?? ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="usr">
      {error && <div className="error" role="alert">{error}</div>}
      <div className="usr-roles">
        {FILTROS.slice(0, 4).map(([id, texto, cumple]) => (
          <button key={id} className="usr-rol r-admin" aria-pressed={filtro === id} onClick={() => { setFiltro(id); setPestana('personas'); }}>
            <b>{lista.filter(cumple).length}</b><span>{id ? texto : 'Personas registradas'}</span>
          </button>
        ))}
      </div>
      <div className="usr-barra">
        <div className="usr-pestanas" role="tablist">
          {[['personas', 'Personas'], ['bitacora', 'Bitácora']].map(([id, t]) => <button key={id} role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)}>{t}</button>)}
        </div>
        <button className="btn p" onClick={() => setEdit({ activo: true })}><UserPlus size={16} />Nueva persona</button>
      </div>

      {pestana === 'personas' && <>
        <div className="filtros">
          <label className="usr-buscar"><Search size={15} /><input aria-label="Buscar" placeholder="Buscar por nombre, correo, teléfono o cargo" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select aria-label="Área" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas las áreas</option>{areas.map((a) => <option key={a}>{a}</option>)}</select>
          <select aria-label="Estado" value={filtro} onChange={(e) => setFiltro(e.target.value)}>{FILTROS.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>
        </div>
        <div className="tarjeta usr-tabla">
          <table>
            <thead><tr><th>Persona</th><th>Contacto</th><th>Cargo y área</th><th>Solicitudes</th><th>Cuenta</th></tr></thead>
            <tbody>
              {visibles.map((u) => (
                <tr key={u.id} className={u.activo ? '' : 'baja'} onClick={() => setEdit(u)}>
                  <td><button className="usr-cab" aria-label={`Editar ${u.nombre}`}><i>{iniciales(u.nombre)}</i><b>{u.nombre}</b></button></td>
                  <td data-t="Contacto">{u.correo}<small>{u.telefono || 'Sin teléfono'}</small></td>
                  <td data-t="Cargo y área">{u.cargo || 'Sin cargo'}<small>{u.area || 'Sin área'}</small></td>
                  <td data-t="Solicitudes">{u.solicitudes}{u.abiertas > 0 && ` · ${u.abiertas} abierta${u.abiertas > 1 ? 's' : ''}`}<small>{u.ultima ? `Última: ${fecha(u.ultima)}` : 'Nunca ha pedido ayuda'}</small></td>
                  <td data-t="Cuenta"><span className={`pill ${u.activo ? 'ok' : 'mut'}`}>{u.activo ? 'Activa' : 'Suspendida'}</span>{u.cambiar_clave && <span className="pill warn">Sin estrenar</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibles.length && <p className="mut">{lista.length ? 'Nadie coincide con la búsqueda.' : 'Todavía no hay personas registradas.'}</p>}
        </div>
      </>}

      {pestana === 'bitacora' && (
        <div className="tarjeta">
          {!log.length && <p className="mut">Aquí quedará quién crea, cambia o suspende cada cuenta.</p>}
          <ol className="tk-linea">{log.map((x) => <li key={x.id}><b>{x.usuario}</b><span>{x.detalle}</span><small>{x.actor} · {fecha(x.creado)}</small></li>)}</ol>
        </div>
      )}

      {edit && <Persona inicial={edit} areas={areas} alCerrar={() => setEdit(null)} alGuardar={() => { setEdit(null); cargar(); }} />}
    </div>
  );
}

function Persona({ inicial, areas, alCerrar, alGuardar }) {
  const nueva = !inicial.id;
  const [d, setD] = useState(() => ({ nombre: '', correo: '', telefono: '', cargo: '', area: '', ...Object.fromEntries(Object.entries(inicial).filter(([, v]) => v !== null)), clave: nueva ? generar() : '' }));
  const [creada, setCreada] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const campo = (k, etiqueta, props) => <label>{etiqueta}<span className="usr-campo"><input value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} required {...props} /></span></label>;

  async function enviar(e) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      await api(nueva ? '/usuarios-app' : `/usuarios-app/${d.id}`, d);
      if (d.clave) setCreada(true); else alGuardar();
    } catch (err) { setError(err.message); }
    setEnviando(false);
  }

  return (
    <div className="velo">
      <form className="hoja usr-ficha" onSubmit={enviar}>
        <div className="encabezado"><h2>{creada ? 'Listo' : nueva ? 'Nueva persona' : d.nombre}</h2><button type="button" className="btn" onClick={creada ? alGuardar : alCerrar} aria-label="Cerrar"><X size={16} /></button></div>
        {creada ? <Entrega d={d} alTerminar={alGuardar} /> : <>
          <div className="usr-rejilla">
            <div className="ancho">{campo('nombre', 'Nombre completo', { placeholder: 'Nombre y apellidos', maxLength: 80, autoFocus: nueva })}</div>
            <div className="ancho">{campo('correo', 'Correo institucional', { type: 'email', maxLength: 120, readOnly: !nueva, placeholder: 'nombre@institucion.gob.mx' })}</div>
            {campo('telefono', 'Teléfono', { type: 'tel', inputMode: 'tel', placeholder: '10 dígitos' })}
            {campo('cargo', 'Cargo', { placeholder: 'Puesto que ocupa', maxLength: 80 })}
            <div className="ancho">{campo('area', 'Área', { placeholder: 'Dirección o departamento', maxLength: 80, list: 'areas' })}<datalist id="areas">{areas.map((a) => <option key={a} value={a} />)}</datalist></div>
          </div>
          <label>{nueva ? 'Contraseña temporal' : 'Restablecer contraseña (opcional)'}
            <span className="usr-campo"><input value={d.clave} onChange={(e) => setD({ ...d, clave: e.target.value })} minLength={8} required={nueva} autoComplete="off" placeholder="Déjala vacía para no cambiarla" />
              <button type="button" className="btn" onClick={() => setD({ ...d, clave: generar() })}><RefreshCw size={14} />Generar</button></span>
          </label>
          {!nueva && <label className="check"><input type="checkbox" checked={d.activo} onChange={(e) => setD({ ...d, activo: e.target.checked })} />Puede iniciar sesión</label>}
          {!d.activo && inicial.abiertas > 0 && <div className="usr-aviso">Tiene una solicitud abierta. Seguirá en Tickets para que el equipo la cierre.</div>}
          {error && <div className="error" role="alert">{error}</div>}
          <div className="usr-botones"><button className="btn p" disabled={enviando}>{nueva ? 'Crear cuenta' : 'Guardar cambios'}</button></div>
        </>}
      </form>
    </div>
  );
}
