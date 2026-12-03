import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { blobDeArchivo, descargar } from '../lib/archivos.js';

export default function Adjunto({ m }) {
  const [url, setUrl] = useState(null);
  const esImagen = m.archivo_tipo?.startsWith('image/');
  useEffect(() => {
    if (!esImagen) return;
    let creado, vivo = true;
    blobDeArchivo(m.archivo_id).then((b) => { if (vivo) setUrl((creado = URL.createObjectURL(b))); }).catch(() => {});
    return () => { vivo = false; if (creado) URL.revokeObjectURL(creado); };
  }, [m.archivo_id]);
  const abrir = () => blobDeArchivo(m.archivo_id).then((b) => descargar(b, m.archivo_nombre)).catch((e) => alert(e.message));
  return (
    <button type="button" className="adjunto" onClick={abrir} aria-label={`Descargar ${m.archivo_nombre}`}>
      {url ? <img src={url} alt={m.archivo_nombre} /> : (
        <span className="doc"><FileText size={26} /><span>{m.archivo_nombre}<small>{Math.ceil((m.archivo_tam || 0) / 1024)} KB</small></span></span>
      )}
    </button>
  );
}
