import { useEffect, useState } from 'react';
import { Pencil, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api.js';

const ROLES = { usuario: 'Usuario de la app', agente: 'Nivel 1 · Mesa de ayuda', tecnico: 'Nivel 2 · Soporte técnico', subdirector: 'Nivel 3 · Subdirector', admin: 'Administrador' };

export default function Usuarios() {
  const [lista, setLista] = useState([]);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const cargar = () => api('/usuarios').then(setLista).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);

  async function guardar(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.activo = e.target.elements.activo ? e.target.elements.activo.checked : true;
    try {
      await api(edit.id ? `/usuarios/${edit.id}` : '/usuarios', d);
      setEdit(null);
      cargar();
    } catch (err) { setError(err.message); }
  }
  const abrir = (u) => { setError(''); setEdit(u); };

  return (
    <>
      <div className="filtros">
        <input id="u-q" aria-label="Buscar usuario" placeholder="Buscar por nombre, correo o área" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn p" onClick={() => abrir({ rol: 'usuario', activo: true })}><UserPlus size={16} />Nuevo usuario</button>
      </div>
      <div className="tabla tarjeta">
        <table>
          <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Área</th><th>Acceso</th><th></th></tr></thead>
          <tbody>
            {lista.filter((u) => `${u.nombre} ${u.correo} ${u.area}`.toLowerCase().includes(q.toLowerCase())).map((u) => (
              <tr key={u.id}>
                <td><b>{u.nombre}</b></td><td>{u.correo}</td><td>{ROLES[u.rol]}</td><td>{u.area}</td>
                <td><span className={`pill ${u.activo ? 'ok' : 'mut'}`}>{u.activo ? 'Activo' : 'Suspendido'}</span></td>
                <td><button className="btn" onClick={() => abrir(u)} aria-label={`Editar ${u.nombre}`}><Pencil size={16} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <div className="velo">
          <form className="hoja" onSubmit={guardar}>
            <div className="encabezado"><h2>{edit.id ? 'Editar usuario' : 'Nuevo usuario'}</h2><button type="button" className="btn" onClick={() => setEdit(null)} aria-label="Cerrar"><X size={16} /></button></div>
            <label>Nombre<input name="nombre" defaultValue={edit.nombre} required /></label>
            <label>Correo<input name="correo" type="email" defaultValue={edit.correo} readOnly={!!edit.id} required /></label>
            <label>Rol<select name="rol" defaultValue={edit.rol}>{Object.entries(ROLES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            <label>Área<input name="area" defaultValue={edit.area} /></label>
            <label>{edit.id ? 'Nueva contraseña (opcional)' : 'Contraseña (mínimo 8 caracteres)'}<input name="clave" type="password" minLength={8} required={!edit.id} autoComplete="new-password" /></label>
            {edit.id && <label className="check"><input name="activo" type="checkbox" defaultChecked={edit.activo} />Puede iniciar sesión</label>}
            {error && <div className="error" role="alert">{error}</div>}
            <button className="btn p">Guardar</button>
          </form>
        </div>
      )}
    </>
  );
}
