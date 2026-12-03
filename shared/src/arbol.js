// Árbol inicial del chatbot. Viaja dentro de la app (funciona sin internet desde
// el primer día) y el administrador puede publicar versiones nuevas.
const sol = (texto, siFalla = 'escalar') => ({ tipo: 'solucion', texto, siFalla });
const preg = (texto, opciones) => ({ tipo: 'pregunta', texto, opciones: opciones.map(([t, ir]) => ({ texto: t, ir })) });

export const ARBOL_INICIAL = {
  inicio: 'raiz',
  nodos: {
    raiz: {
      tipo: 'pregunta',
      texto: '¿Con qué tienes el problema?',
      opciones: [
        { texto: 'Computadora', ir: 'pc', categoria: 'Computadora', prioridad: 'alta' },
        { texto: 'Internet o red', ir: 'red', categoria: 'Internet', prioridad: 'alta' },
        { texto: 'Impresora', ir: 'imp', categoria: 'Impresora', prioridad: 'media' },
        { texto: 'Correo', ir: 'correo', categoria: 'Correo', prioridad: 'media' },
        { texto: 'Otro problema', ir: 'escalar', categoria: 'Otro', prioridad: 'media' }
      ]
    },
    pc: preg('¿Qué le pasa a la computadora?', [['No enciende', 'pc_luz'], ['Está muy lenta', 'pc_lenta'], ['Pantalla negra', 'pc_pantalla']]),
    pc_luz: preg('¿Se enciende alguna luz al presionar el botón?', [['No, ninguna', 'pc_cable'], ['Sí, hay luces', 'pc_pantalla']]),
    pc_cable: sol('Revisa que el cable de corriente esté bien conectado en ambos extremos y prueba en otro contacto.'),
    pc_pantalla: sol('Revisa que el monitor esté encendido y que el cable de video esté firme. Después mantén presionado el botón de encendido 10 segundos y vuelve a prender.'),
    pc_lenta: sol('Guarda tu trabajo, cierra los programas que no uses y reinicia el equipo.', 'pc_disco'),
    pc_disco: sol('Vacía la papelera de reciclaje y borra descargas que ya no necesites. Luego reinicia otra vez.'),
    red: preg('¿Las personas cerca de ti tienen internet?', [['Sí, solo yo no', 'red_equipo'], ['Nadie tiene', 'escalar'], ['No lo sé', 'red_equipo']]),
    red_equipo: sol('Apaga el WiFi de tu equipo, espera 10 segundos y vuelve a conectarte. Si usas cable, desconéctalo y conéctalo de nuevo.', 'red_reinicio'),
    red_reinicio: sol('Reinicia el equipo y prueba abrir otra página web.'),
    imp: preg('¿Qué sucede con la impresora?', [['Papel atorado', 'imp_papel'], ['No imprime', 'imp_cola'], ['Imprime mal', 'imp_tinta']]),
    imp_papel: sol('Apaga la impresora, abre las tapas y retira el papel con cuidado, sin jalar con fuerza.'),
    imp_cola: sol('Verifica que esté encendida y sin avisos. Cancela los documentos pendientes y vuelve a imprimir.'),
    imp_tinta: sol('Revisa el nivel de tinta o tóner y ejecuta la limpieza desde el menú de la impresora.'),
    correo: preg('¿Cuál es el problema con el correo?', [['No abre', 'correo_abre'], ['No puedo entrar a mi cuenta', 'escalar']]),
    correo_abre: sol('Cierra por completo la aplicación de correo y ábrela otra vez. Prueba también desde el navegador.')
  }
};
