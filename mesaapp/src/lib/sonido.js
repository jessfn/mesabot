// Sonidos generados en el celular: no pesan, y funcionan sin internet.
let audio;
const despertar = () => {
  const Contexto = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Contexto) return;
  audio ??= new Contexto();
  if (audio.state !== 'running') audio.resume().catch(() => {});
};
// El navegador solo permite sonar después de que la persona toca la pantalla.
globalThis.addEventListener?.('pointerdown', despertar, { passive: true });
globalThis.addEventListener?.('keydown', despertar);

function nota(salida, frecuencia, cuando, dura, volumen) {
  const oscilador = audio.createOscillator();
  const ganancia = audio.createGain();
  const t = audio.currentTime + cuando;
  oscilador.type = 'sine';
  oscilador.frequency.value = frecuencia;
  ganancia.gain.setValueAtTime(0.0001, t);
  ganancia.gain.exponentialRampToValueAtTime(volumen, t + 0.12); // entrada suave, sin golpe
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  oscilador.connect(ganancia).connect(salida);
  oscilador.start(t);
  oscilador.stop(t + dura + 0.05);
}

function tocar(notas, salida) {
  if (audio?.state !== 'running' || document.hidden) return;
  for (const [f, cuando, dura, volumen] of notas) nota(salida ?? audio.destination, f, cuando, dura, volumen);
}

const ARPEGIOS = [[261.6, 392, 523.3, 659.3], [220, 329.6, 440, 523.3], [174.6, 261.6, 349.2, 440], [196, 293.7, 392, 493.9]];

// Melodía tranquila en bucle. Devuelve la función que la apaga.
export function sonidoEspera() {
  despertar();
  if (!audio) return () => {};
  const mezcla = audio.createGain();
  mezcla.connect(audio.destination);
  let vuelta = 0;
  const compas = () => tocar(ARPEGIOS[vuelta++ % ARPEGIOS.length].map((f, i) => [f, i * 0.45, 2.6, 0.035]), mezcla);
  const inicio = setTimeout(compas, 150);
  const reloj = setInterval(compas, 3600);
  return () => {
    clearTimeout(inicio);
    clearInterval(reloj);
    mezcla.gain.setTargetAtTime(0, audio.currentTime, 0.08);
    setTimeout(() => mezcla.disconnect(), 600);
  };
}

export const sonidoListo = () => tocar([[523.3, 0, 0.7, 0.07], [659.3, 0.13, 0.7, 0.07], [784, 0.26, 0.8, 0.07], [1046.5, 0.4, 1.2, 0.06]]);
