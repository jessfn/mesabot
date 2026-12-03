import { useEffect, useState } from 'react';
import { validarArbol } from '@mesabot/shared';
import { api } from '../lib/api.js';

export default function EditorBot() {
  const [texto, setTexto] = useState('');
  const [version, setVersion] = useState(null);
  const [aviso, setAviso] = useState({});

  useEffect(() => {
    api('/bot').then((b) => { setVersion(b.version); setTexto(JSON.stringify(b.arbol, null, 2)); })
      .catch((e) => setAviso({ error: e.message }));
  }, []);

  async function publicar() {
    try {
      const arbol = JSON.parse(texto);
      const errores = validarArbol(arbol);
      if (errores.length) return setAviso({ error: errores.join(' ') });
      const b = await api('/bot', { arbol });
      setVersion(b.version);
      setAviso({ ok: `Versión ${b.version} publicada. Los celulares conectados ya la están descargando.` });
    } catch (e) {
      setAviso({ error: e instanceof SyntaxError ? `El texto no es JSON válido: ${e.message}` : e.message });
    }
  }

  return (
    <div className="editor">
      <h2>Árbol del chatbot {version && <span className="pill">versión {version}</span>}</h2>
      <p className="mut">Cada nodo es una <b>pregunta</b> con opciones o una <b>solucion</b> con "siFalla". Usa "escalar" para pasar a un agente.</p>
      <textarea id="arbol" aria-label="Árbol del chatbot en JSON" spellCheck={false} value={texto} onChange={(e) => { setTexto(e.target.value); setAviso({}); }} />
      {aviso.error && <div className="error" role="alert">{aviso.error}</div>}
      {aviso.ok && <div role="status" className="pill ok">{aviso.ok}</div>}
      <button className="btn p" onClick={publicar} disabled={!texto}>Publicar cambios</button>
    </div>
  );
}
