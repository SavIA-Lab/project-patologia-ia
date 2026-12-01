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
let observador = null;
export function medirSimuladores() {
  const w = document.getElementById('work2d'); if (!w) return;
  const h = Math.max(0, ...[...w.querySelectorAll('.banco-simwrap')].map(e => e.offsetHeight));
  const v = h ? `${h}px` : '0px';
  if (w.style.getPropertyValue('--sim-h') !== v) w.style.setProperty('--sim-h', v);
}
export function observarSimuladores() {
  const w = document.getElementById('work2d'); if (!w) return;
  if (observador) observador.disconnect();
  if (typeof ResizeObserver === 'undefined') { medirSimuladores(); return; }
  observador = new ResizeObserver(medirSimuladores);
  w.querySelectorAll('.banco-simwrap').forEach(e => observador.observe(e));
  medirSimuladores();
}
