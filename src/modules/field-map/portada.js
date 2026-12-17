/* M0 · Portada ("Inicio"). Lo primero que lee quien llega sin conocer el proyecto: qué es el curso y el botón para empezar (arriba del mapa);
 * el aviso de simulado con el enlace a "Acerca de", qué se podrá hacer al terminar y cómo se usa el curso (debajo del mapa).
 * Desde la v2.0b2.2 el mapa del pipeline es el recorrido: no hay una fila aparte con los módulos. Los minutos salen de `MODULES` (registro). */
import { t } from '../../i18n/index.js';
import { icono } from '../../ui/iconos.js';
import { MODULES } from '../registry.js';

/** Los tres gestos del uso del curso: icono y clave de texto */
export const GESTOS = [['taller', 'do'], ['apoyo', 'know'], ['ayuda', 'help']];
/** Módulos con taller propio (con tiempo en el registro): M1 y M2. Los demás eslabones del mapa van como "En camino" */
export const activo = m => m.kind === '2d' && m.id !== 'field-map';

/** Arriba del mapa: qué es el curso y el botón para empezar. El mapa del pipeline va justo debajo y hace de recorrido (v2.0b2.2). */
export function portadaHTML() {
  const esc = MODULES.find(m => m.id === 'scanner');
  return `<section class="m0-cover" id="m0-sec-cover" aria-labelledby="m0-cover-h">
    <div class="m0c-top">
      <div class="m0c-what"><h3 class="m0c-h" id="m0-cover-h">${t('m0.cover.title')}</h3><p>${t('m0.cover.what')}</p></div>
      <div class="m0c-start"><button type="button" class="btn btn-primary m0c-go" data-jump="scanner"><span>${t('m0.cover.start')}</span><span class="m0c-go-s mono">${esc.code} · ${t('m0.cover.min', { min: esc.minutes })}</span></button></div>
    </div>
  </section>`;
}

/** Debajo del mapa: el único aviso de simulado (franja fina con el enlace a "Acerca de"), lo que se podrá hacer y cómo se usa el curso */
export function portadaMasHTML() {
  const puede = [0, 1, 2].map(i => `<li>${t(`m0.cover.can.${i}`)}</li>`).join('');
  const gestos = GESTOS.map(([ico, k]) => `<li class="m0c-card">${icono(ico, { size: 40 })}<span class="m0c-card-t"><b>${t(`m0.cover.use.${k}.t`)}</b><span>${t(`m0.cover.use.${k}.d`)}</span></span></li>`).join('');
  return `<section class="m0-cover m0-cover-more" id="m0-sec-start" aria-label="${t('m0.cover.canH')}">
    <p class="m0c-note"><span class="sim-tag">${t('common.simulated')}</span><span>${t('m0.cover.notice')}</span><button type="button" class="m0-link" data-action="m0-about">${t('m0.cover.about')}</button></p>
    <div class="m0c-can"><h4>${t('m0.cover.canH')}</h4><ul class="m0c-ticks">${puede}</ul></div>
    <details class="m0c-use"><summary><b>${t('m0.cover.useH')}</b><span>${t('m0.cover.useS')}</span></summary>
      <ul class="m0c-cards">${gestos}</ul>
      <p class="m0c-bar">${t('m0.cover.bar')}</p></details>
  </section>`;
}
