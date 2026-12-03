import { useState } from 'react';
import { Bot } from 'lucide-react';
import { api } from '../lib/api.js';
import { db, guardarMeta } from '../lib/db.js';

export default function Login() {
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setCargando(true);
    setError('');
    try {
      const s = await api('/auth/entrar', { correo: f.get('correo'), clave: f.get('clave') });
      if (s.usuario.rol !== 'usuario') throw new Error('Esta cuenta se usa en el panel administrativo.');
      // Si entra otra persona en el mismo celular, no ve los datos de la anterior.
      const previo = (await db.meta.get('duenio'))?.valor;
      if (previo && previo !== s.usuario.id) await Promise.all([db.tickets.clear(), db.mensajes.clear()]);
      await guardarMeta('duenio', s.usuario.id);
      await guardarMeta('sesion', s);
    } catch (err) {
      setError(err.message);
      setCargando(false);
    }
  }

  return (
    <div className="login">
      <form onSubmit={entrar}>
        <h1><Bot /> MesaBot</h1>
        <span className="mut">La primera vez necesitas internet. Después el asistente funciona sin señal.</span>
        <input id="correo" name="correo" type="email" placeholder="Correo" aria-label="Correo" autoComplete="username" required />
        <input id="clave" name="clave" type="password" placeholder="Contraseña" aria-label="Contraseña" autoComplete="current-password" required />
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn p" disabled={cargando}>{cargando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
