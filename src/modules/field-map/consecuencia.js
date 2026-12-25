/* M0 · Miniatura de la consecuencia del fallo elegido: lo que recibe el eslabón de entrada sin el fallo y con él (v2.0b5).
 * Las células son las de la escena sintética de M2 y los cambios son operaciones de verdad sobre los píxeles: leer con otro MPP, desenfocar o cambiar el color. "Otro centro" no
 * cambia ninguna imagen, sino la proporción de casos positivos, así que se dibujan casos. La intensidad de cada cambio es ilustrativa. */
import { state } from '../../engine/state.js';
import { FAMILIA_DEFECTOS } from '../../engine/scanner-math.js';
import { t } from '../../i18n/index.js';
import { setText } from '../../ui/dom.js';
import { prov } from '../../ui/provenance.js';
import { dibujarEscena } from '../wsi-pyramid/nucleus.js';
import { aplicarColor, desenfocar } from '../scanner/sim.js';

/** Lado de cada miniatura, en píxeles. Con 0,25 µm/px son 18 µm: cabe un núcleo con su citoplasma. */
const LADO = 72, MPP = 0.25, CASOS = 20;
/** Positivos de cada 20 casos, sin el fallo y con él */
export const POSITIVOS = [4, 10];
const flecha = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1 8H14M9 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export const consecuenciaHTML = () => {
  const mini = k => `<span class="m0-cons-i"><canvas id="m0-cons-${k}" width="${LADO}" height="${LADO}" role="img" aria-label="${t(`m0.cons.${k}`)}"></canvas><b>${t(`m0.cons.${k}`)}</b></span>`;
  return `<figure class="m0-cons" id="m0-cons" hidden>${mini('a')}${flecha}${mini('b')}<figcaption><span id="m0-cons-t"></span> ${prov('sim')}</figcaption></figure>`;
};

/** Cambia los píxeles del lienzo con una operación sobre su ImageData */
function alterar(cv, f) { const g = cv.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, cv.width, cv.height); f(d); g.putImageData(d, 0, 0); }
/** Veinte casos: los positivos, rellenos y en carmesí; los demás, solo el contorno. Se distinguen también sin color. */
function casos(cv, positivos) {
  const k = 2; cv.width = LADO * k; cv.height = LADO * k; const g = cv.getContext('2d'), p = LADO / 5, q = LADO / 4; g.scale(k, k); g.fillStyle = '#fff'; g.fillRect(0, 0, LADO, LADO); g.lineWidth = 1.5;
  for (let i = 0; i < CASOS; i++) { g.beginPath(); g.arc((i % 5 + 0.5) * p, (Math.floor(i / 5) + 0.5) * q, 4.8, 0, 6.2832); if (i < positivos) { g.fillStyle = '#BE123C'; g.fill(); } else { g.strokeStyle = '#64748B'; g.stroke(); } }
}
const IMAGEN = {
  scanner: cv => { dibujarEscena(cv, MPP * 2, LADO, { x: 0, y: 0 }, state.modality); alterar(cv, d => aplicarColor(d.data, FAMILIA_DEFECTOS['low-cost'].color)); },
  blur: cv => { dibujarEscena(cv, MPP, LADO, { x: 0, y: 0 }, state.modality); alterar(cv, d => desenfocar(d, 4)); },
  /* una gamma mayor que 1 multiplica la densidad óptica: la misma célula con más colorante */
  stain: cv => { dibujarEscena(cv, MPP, LADO, { x: 0, y: 0 }, state.modality); alterar(cv, d => aplicarColor(d.data, { gain: [1, 1, 1], gamma: 2, sat: 1, bright: 0 })); }
};
let clave = '';
export function consecuenciaLive() {
  const f = document.getElementById('m0-cons'); if (!f) return;
  const c = state.m0.cause, a = document.getElementById('m0-cons-a'), b = document.getElementById('m0-cons-b'); f.hidden = c === 'none'; if (f.hidden) return;
  setText('m0-cons-t', t(`m0.cons.${c}`, { a: POSITIVOS[0], b: POSITIVOS[1], n: CASOS }));
  const k = `${c}|${state.modality}`; if (k === clave && a.dataset.ok) return; clave = k; a.dataset.ok = '1';
  if (c === 'center') { casos(a, POSITIVOS[0]); casos(b, POSITIVOS[1]); return; }
  dibujarEscena(a, MPP, LADO, { x: 0, y: 0 }, state.modality); IMAGEN[c](b);
}
