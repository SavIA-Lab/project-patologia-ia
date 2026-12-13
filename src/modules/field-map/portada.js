/* M0 · Portada ("Inicio"). Lo primero que lee quien llega sin conocer el proyecto: qué es el curso, qué se podrá hacer al terminar, cómo se usa
 * (Taller, Apoyo, "?", modalidad e idioma), un recorrido con los tiempos del registro, el aviso de simulado y el enlace a "Acerca de".
 * Va en el Taller, sobre el diagrama. No lleva cifras propias: los minutos salen de `MODULES` (registro de módulos). */
import { t } from '../../i18n/index.js';
import { icono } from '../../ui/iconos.js';
import { MODULES } from '../registry.js';

/** Los tres gestos del uso del curso: icono y clave de texto */
export const GESTOS = [['taller', 'do'], ['apoyo', 'know'], ['ayuda', 'help']];
/** Módulos con recorrido activo: los que ya tienen taller propio (con tiempo en el registro). El resto va aparte, apagado, bajo "En camino" */
export const activo = m => m.kind === '2d' && m.id !== 'field-map';

const parada = m => `<li class="m0c-stop"><button type="button" class="m0c-stop-b" data-jump="${m.id}">${icono(m.id, { size: 36 })}<span class="m0c-code mono">${m.code}</span><span class="m0c-nm">${t(m.nav)}</span><span class="m0c-min mono">${t('m0.cover.min', { min: m.minutes })}</span></button></li>`;
const pronto = m => `<li><button type="button" class="m0c-soon-b" data-jump="${m.id}"><span class="mono">${m.code}</span> ${t(m.nav)}</button></li>`;

export function portadaHTML() {
  const puede = [0, 1, 2].map(i => `<li>${t(`m0.cover.can.${i}`)}</li>`).join('');
  const gestos = GESTOS.map(([ico, k]) => `<li class="m0c-card">${icono(ico, { size: 40 })}<span class="m0c-card-t"><b>${t(`m0.cover.use.${k}.t`)}</b><span>${t(`m0.cover.use.${k}.d`)}</span></span></li>`).join('');
  const esc = MODULES.find(m => m.id === 'scanner');
  return `<section class="m0-cover" id="m0-sec-cover" aria-labelledby="m0-cover-h">
    <div class="m0c-top">
      <div class="m0c-what"><h3 class="m0c-h" id="m0-cover-h">${t('m0.cover.title')}</h3><p>${t('m0.cover.what')}</p></div>
      <div class="m0c-start"><button type="button" class="btn btn-primary m0c-go" data-jump="scanner"><span>${t('m0.cover.start')}</span><span class="m0c-go-s mono">${esc.code} · ${t('m0.cover.min', { min: esc.minutes })}</span></button></div>
    </div>
    <div class="m0c-route"><h4>${t('m0.cover.routeH')}</h4>
      <ol class="m0c-stops" aria-label="${t('m0.cover.routeH')}">${MODULES.filter(activo).map(parada).join('')}
        <li class="m0c-soon"><span class="m0c-soon-h">${t('m0.cover.soon')}</span><ul class="m0c-soon-l">${MODULES.filter(m => m.id !== 'field-map' && !activo(m)).map(pronto).join('')}</ul></li></ol></div>
    <p class="m0c-note"><span class="sim-tag">${t('common.simulated')}</span><span>${t('m0.cover.notice')}</span><button type="button" class="m0-link" data-action="m0-about">${t('m0.cover.about')}</button></p>
    <div class="m0c-can"><h4>${t('m0.cover.canH')}</h4><ul class="m0c-ticks">${puede}</ul></div>
    <details class="m0c-use"><summary><b>${t('m0.cover.useH')}</b><span>${t('m0.cover.useS')}</span></summary>
      <ul class="m0c-cards">${gestos}</ul>
      <p class="m0c-bar">${t('m0.cover.bar')}</p></details>
  </section>`;
}
