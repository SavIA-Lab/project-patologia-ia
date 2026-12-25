/* Índice de secciones (v2.0b3, 3.2): tira de enlaces fija bajo las pestañas de módulo, con la sección vigente marcada al desplazarse.
 * Cada módulo declara en su meta.js `sections`: los id de sus secciones en el orden del Taller, los mismos que usan los anclajes del quiz y los títulos
 * que abren el Apoyo. El nombre corto sale del diccionario (`indice.<id>`) y el largo, que va en `title`, se lee del título de la propia sección.
 * Un módulo sin `sections` no tiene índice.
 *  - Escritorio: la tira va sobre la ventana del Taller, que empieza debajo de ella; el simulador fijo no cambia de sitio.
 *  - Bajo 980 px: una sola línea que se desplaza en horizontal, fija bajo las pestañas (D49: la página sigue siendo el único desplazamiento vertical). */
import { t } from '../i18n/index.js';
import { activeMeta } from '../app/active.js';
import { $ } from './dom.js';

let fijada = null;       // sección a la que se llegó por un clic: manda hasta que la persona se desplaza
let pendiente = 0, observador = null;
const estrecho = () => window.innerWidth <= 980;
const posicion = () => (estrecho() ? window.scrollY : $('#work2d').scrollTop);
const titulo = el => { const h = el.querySelector('h3, summary'); return h ? h.textContent.trim() : ''; };

export function renderIndice() {
  const nav = $('#indice'), secs = (activeMeta().sections || []).filter(id => document.getElementById(id));
  fijada = null;
  nav.hidden = !secs.length; $('#viewport').classList.toggle('con-indice', secs.length > 0);
  nav.innerHTML = secs.length ? `<ol>${secs.map(id => `<li><a href="#${id}" data-indice="${id}">${t(`indice.${id}`)}</a></li>`).join('')}</ol>` : '';
  for (const a of nav.querySelectorAll('a')) a.title = titulo(document.getElementById(a.dataset.indice));
  /* Las secciones toman su alto al llenarse (tablas, imágenes) y cambian con los controles: la marca se recalcula entonces, no solo al desplazarse */
  if (observador) observador.disconnect();
  if (secs.length && typeof ResizeObserver !== 'undefined') { observador = observador || new ResizeObserver(luego); secs.forEach(id => observador.observe(document.getElementById(id))); }
  marcarVigente();
}
/** Recalcula la marca en el cuadro siguiente (una vez por cuadro) */
function luego() { if (!pendiente) pendiente = requestAnimationFrame(() => { pendiente = 0; marcarVigente(); }); }

/** Sección que está arriba (v2.0b5): la primera cuyo título se ve en el tercio superior de la zona útil; si ahí no hay ninguno, la anterior, que es la que ocupa ese sitio.
 * En la última pantalla la zona que se mira crece hasta el borde inferior: el final del Taller puede no dejar que un título llegue más arriba. Sigue contando el primero que se
 * ve, así que una sección corta al final no le quita la marca a la que está encima. `tops` son los inicios de las secciones, en orden, y `fin`, el final del Taller. */
export function seccionVigente(tops, { arriba, abajo, fin }) {
  if (!tops.length) return -1;
  const H = abajo - arriba, resta = Math.min(H, Math.max(0, fin - abajo)), linea = arriba + H * 0.35 + (H - resta) * 0.65, k = tops.findIndex(y => y >= arriba - 12);
  return k < 0 ? tops.length - 1 : tops[k] <= linea + 0.5 ? k : Math.max(0, k - 1);
}
export function marcarVigente() {
  const nav = $('#indice'); if (!nav || nav.hidden) return;
  const links = [...nav.querySelectorAll('a')], els = links.map(a => document.getElementById(a.dataset.indice)); if (els.some(e => !e)) return;
  if (fijada && Math.abs(posicion() - fijada.pos) > 24) fijada = null;
  const w = $('#work2d'), r = w.getBoundingClientRect(), n = nav.getBoundingClientRect();
  const zona = estrecho() ? { arriba: n.bottom, abajo: window.innerHeight, fin: r.bottom } : { arriba: r.top, abajo: r.bottom, fin: r.top + w.scrollHeight - w.scrollTop };
  const k = fijada ? links.findIndex(a => a.dataset.indice === fijada.id) : seccionVigente(els.map(e => e.getBoundingClientRect().top), zona);
  links.forEach((a, i) => {
    if (i === k) { if (a.getAttribute('aria-current') !== 'location') { a.setAttribute('aria-current', 'location'); aLaVista(nav, a); } } else a.removeAttribute('aria-current');
  });
}
/** Mueve solo la tira (no la página) para que el enlace vigente quede a la vista */
function aLaVista(nav, a) { const n = nav.getBoundingClientRect(), r = a.getBoundingClientRect(); if (r.left < n.left + 8 || r.right > n.right - 8) nav.scrollLeft += r.left - n.left - (n.width - r.width) / 2; }

/** Lleva a una sección del Taller, con el foco en ella. La abre si está plegada. Lo usan el índice, el quiz y los enlaces entre módulos. */
export function irASeccion(id) {
  const el = document.getElementById(id); if (!el) return false;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ block: 'start' });
  el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
  fijada = { id, pos: posicion() }; marcarVigente();
  return true;
}

export function bindIndice() {
  document.addEventListener('click', e => { const a = e.target.closest('[data-indice]'); if (a && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); irASeccion(a.dataset.indice); } });
  $('#work2d').addEventListener('scroll', luego, { passive: true });
  window.addEventListener('scroll', luego, { passive: true });
  window.addEventListener('resize', luego);
}
