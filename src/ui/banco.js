/* Banco de prueba (diseno-ux.md, sección 3): una caja con un solo título; dentro, la ranura de la predicción, los controles compactos,
 * el simulador fijo (sticky bajo las pestañas) y la franja de cifras en vivo pegada al simulador.
 *  - layout "side": controles a un lado y simulador al otro (dos columnas en escritorio).
 *  - layout "top": una tira de controles sobre un simulador ancho (lo usa el diagrama de M0).
 * En pantallas estrechas el simulador va primero y se reduce. El título abre el tema del Apoyo asociado (`topic`) y el "?" lo explica. */
import { ayuda } from './ayuda.js';
import { prov } from './provenance.js';

/** Título que abre un tema del Apoyo (también para secciones que no son un banco) */
export const tituloApoyo = (id, title, topic) => `<h3 id="${id}-h">${topic ? `<button type="button" class="sec-link" data-apoyo-open="${topic}">${title}</button>` : title}</h3>`;

export function banco({ id, title, topic = '', help = '', layout = 'side', predict = '', controls = '', sim = '', live = '', cls = '' }) {
  return `<section class="banco banco-${layout} ${cls}" id="${id}" aria-labelledby="${id}-h"${topic ? ` data-apoyo="${topic}"` : ''}>
    <header class="banco-h">${tituloApoyo(id, title, topic)}${help ? ayuda(help, { topic, label: title }) : ''}</header>
    <div class="banco-body">
      <div class="banco-ctl">${predict ? `<div class="banco-predict">${predict}</div>` : ''}<div class="banco-controls">${controls}</div></div>
      <div class="banco-simwrap"><div class="banco-sim">${sim}</div>${live ? `<div class="banco-live" aria-live="polite">${live}</div>` : ''}</div>
    </div></section>`;
}

/** Franja de cifras en vivo (va en la ranura `live` del banco): `items` = [{ id, label, prov? }]; los valores se fijan con `setText(id, texto)`. */
export const cifras = (items, note = '') => `<div class="kpis">${items.map(x => `<span class="kpi"><span class="kpi-l">${x.label}</span><b class="kpi-v mono" id="${x.id}">-</b>${x.prov ? prov(x.prov) : ''}</span>`).join('')}</div>${note ? `<p class="kpi-note">${note}</p>` : ''}`;

/* Altura del simulador fijo (deuda 3.9): `--sim-h` en #work2d vale la del mayor simulador del Taller. El CSS la suma a `scroll-margin-top`,
 * de modo que un enlace interno o un `scrollIntoView` no deja el elemento oculto bajo el simulador. Se vuelve a medir cuando cambia su tamaño. */
let observador = null, pendiente = 0;
/* Ajuste al alto disponible (revisión del 2026-12-13): en escritorio, si un simulador fijo no cabe en el área útil del Taller, sus figuras
 * marcadas con `data-fit` se reducen (hasta FIT_MIN px de alto) y, si sobra sitio, crecen (hasta FIT_MAX). El valor va en `--fit-h` del simulador.
 * En un banco "top" (M0) lo que debe caber es el cuerpo entero, diagrama y controles, porque nada queda fijo. Una figura puede pedir otro intervalo
 * de alto con `data-fit="min-max"`. Un banco con la clase `entero` descuenta también su cabecera: el simulador cabe completo con el título del banco a la vista,
 * que es donde dejan la página el índice y los enlaces.
 * Se aplica en el cuadro siguiente para no encadenar avisos del ResizeObserver. Bajo 980 px no actúa: allí el Taller fluye en la página (D49). */
export const FIT_MIN = 120, FIT_MAX = 380;
const AJUSTABLES = '.banco-side .banco-simwrap, .banco-top .banco-body';
function ajustarFiguras(w) {
  const ancho = window.innerWidth > 980, util = w.clientHeight - (parseFloat(getComputedStyle(w).paddingTop) || 0) - 6;
  for (const s of w.querySelectorAll(AJUSTABLES)) {
    const figs = [...s.querySelectorAll('[data-fit]')].filter(f => f.getBoundingClientRect().height > 0);
    if (!figs.length) continue;
    if (!ancho) { if (s.style.getPropertyValue('--fit-h')) s.style.removeProperty('--fit-h'); continue; }
    const actual = Math.max(...figs.map(f => f.getBoundingClientRect().height));
    const filas = new Set(figs.map(f => Math.round(f.getBoundingClientRect().top / 8))).size;
    const top = parseFloat(getComputedStyle(s).top) || 0;
    const [min, max] = (figs[0].dataset.fit || `${FIT_MIN}-${FIT_MAX}`).split('-').map(Number);
    const b = s.closest('.entero'), cabecera = b ? s.getBoundingClientRect().top - b.getBoundingClientRect().top : 0;
    // el simulador puede estar corrido por ser fijo: la cabecera mide, como mucho, lo que ocupa su barra y el margen del cuerpo
    const h = Math.round(Math.max(min, Math.min(max, actual + (util - top - (b ? Math.min(cabecera, b.querySelector('.banco-h').offsetHeight + 12) : 0) - s.offsetHeight) / filas)));
    const prev = parseFloat(s.style.getPropertyValue('--fit-h')) || 0;
    if (Math.abs(prev - h) > 1) s.style.setProperty('--fit-h', `${h}px`);
  }
}
export function medirSimuladores() {
  const w = document.getElementById('work2d'); if (!w) return;
  const h = Math.max(0, ...[...w.querySelectorAll('.banco-simwrap')].map(e => e.offsetHeight));
  const v = h ? `${h}px` : '0px';
  if (w.style.getPropertyValue('--sim-h') !== v) w.style.setProperty('--sim-h', v);
}
const alCambiar = () => { if (pendiente) return; pendiente = requestAnimationFrame(() => { pendiente = 0; const w = document.getElementById('work2d'); if (!w) return; ajustarFiguras(w); medirSimuladores(); }); };
export function observarSimuladores() {
  const w = document.getElementById('work2d'); if (!w) return;
  if (observador) observador.disconnect();
  if (typeof ResizeObserver === 'undefined') { ajustarFiguras(w); medirSimuladores(); return; }
  observador = new ResizeObserver(alCambiar);
  observador.observe(w);
  w.querySelectorAll('.banco-simwrap, .banco-top .banco-body').forEach(e => observador.observe(e));
  ajustarFiguras(w); medirSimuladores();
}
