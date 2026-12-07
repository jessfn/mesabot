import { useState } from 'react';
import { LayoutDashboard } from 'lucide-react';
import { api } from '../lib/api.js';

export default function Login({ alEntrar }) {
  const [error, setError] = useState('');
  async function entrar(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const s = await api('/auth/entrar', { correo: f.get('correo'), clave: f.get('clave') });
      if (s.usuario.rol === 'usuario') throw new Error('Tu cuenta usa la app móvil, no el panel.');
      alEntrar(s);
    } catch (err) { setError(err.message); }
  }
  return (
    <div className="login">
      <form onSubmit={entrar}>
        <h1><LayoutDashboard /> Panel · Mesa de Servicio</h1>
        <input id="correo" name="correo" type="email" placeholder="Correo" aria-label="Correo" autoComplete="username" required />
        <input id="clave" name="clave" type="password" placeholder="Contraseña" aria-label="Contraseña" autoComplete="current-password" required />
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn p">Entrar</button>
      </form>
    </div>
  );
}
