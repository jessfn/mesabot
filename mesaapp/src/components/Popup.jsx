import { useEffect, useRef } from 'react';

export default function Popup({ titulo, texto, acciones, children, alCerrar }) {
  const hoja = useRef(null);
  useEffect(() => { hoja.current?.focus(); }, []);
  return (
    <div className="velo" onClick={alCerrar}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={hoja}
        onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
        <h2>{titulo}</h2>
        {texto && <p>{texto}</p>}
        {children}
        {acciones.map((a) => (
          <button key={a.texto} className={`btn ${a.principal ? 'p' : ''}`} onClick={() => { alCerrar(); a.hacer?.(); }}>{a.texto}</button>
        ))}
      </div>
    </div>
  );
}
