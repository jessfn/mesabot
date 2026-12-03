// Motor del chatbot: funciones puras, sin red. `nodo` puede ser un id del árbol o "escalar".
export function mensajeDeNodo(arbol, nodo) {
  const n = arbol.nodos[nodo];
  if (nodo === 'escalar' || !n) return 'No pude resolverlo desde aquí. Puedo pasar tu caso a una persona de la mesa de servicio.';
  return n.tipo === 'solucion' ? `Prueba esto: ${n.texto}\n\n¿Se resolvió?` : n.texto;
}

export function opcionesDeNodo(arbol, nodo) {
  const n = arbol.nodos[nodo];
  if (nodo === 'escalar' || !n) {
    return [{ texto: 'Hablar con un agente', accion: 'escalar' }, { texto: 'Cerrar sin agente', accion: 'cerrar' }];
  }
  if (n.tipo === 'solucion') {
    return [{ texto: 'Sí, quedó resuelto', accion: 'resuelto' }, { texto: 'No, sigue igual', ir: n.siFalla }];
  }
  return n.opciones;
}

export function validarArbol(arbol) {
  const errores = [];
  if (!arbol || typeof arbol !== 'object' || !arbol.nodos) return ['El árbol necesita "inicio" y "nodos".'];
  const existe = (id) => id === 'escalar' || Object.hasOwn(arbol.nodos, id);
  if (!Object.hasOwn(arbol.nodos, arbol.inicio)) errores.push('El nodo de "inicio" no existe.');
  for (const [id, n] of Object.entries(arbol.nodos)) {
    if (typeof n?.texto !== 'string' || !n.texto.trim()) errores.push(`${id}: falta "texto".`);
    if (n?.tipo === 'pregunta') {
      if (!Array.isArray(n.opciones) || !n.opciones.length) errores.push(`${id}: necesita opciones.`);
      else for (const o of n.opciones) {
        if (!o?.texto || !existe(o.ir)) errores.push(`${id}: opción sin texto o con destino inexistente (${o?.ir}).`);
      }
    } else if (n?.tipo === 'solucion') {
      if (!existe(n.siFalla)) errores.push(`${id}: "siFalla" apunta a un nodo inexistente.`);
    } else errores.push(`${id}: "tipo" debe ser pregunta o solucion.`);
  }
  return errores;
}
