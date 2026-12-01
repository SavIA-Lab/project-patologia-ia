/* M0 · Portada ("Inicio"). Lo primero que lee quien llega sin conocer el proyecto: qué es el curso, qué se podrá hacer al terminar, cómo se usa
 * (Taller, Apoyo, "?", modalidad e idioma), un recorrido con los tiempos del registro, el aviso de simulado y el enlace a "Acerca de".
 * Va en el Taller, sobre el diagrama. No lleva cifras propias: los minutos salen de `MODULES` (registro de módulos). */
import { t } from '../../i18n/index.js';
import { icono } from '../../ui/iconos.js';
import { MODULES } from '../registry.js';

/** Los tres gestos del uso del curso: icono y clave de texto */
export const GESTOS = [['taller', 'do'], ['apoyo', 'know'], ['ayuda', 'help']];
/** Módulos cuyo icono del diagrama de M0 se reutiliza en el recorrido (M0 no tiene icono propio) */
const tieneIcono = m => m.id !== 'field-map';

const parada = (m, actual) => {
  const min = m.minutes ? t('m0.cover.min', { min: m.minutes }) : t('m0.prov');
  const cuerpo = `${tieneIcono(m) ? icono(m.id, { size: 36 }) : '<span class="m0c-here" aria-hidden="true">M0</span>'}<span class="m0c-code mono">${m.code}</span><span class="m0c-nm">${t(m.nav)}</span><span class="m0c-min mono">${min}</span>`;
  return `<li class="m0c-stop${actual ? ' cur' : ''}">${actual
    ? `<span class="m0c-stop-b" aria-current="step">${cuerpo}</span>`
    : `<button type="button" class="m0c-stop-b" data-jump="${m.id}">${cuerpo}</button>`}</li>`;
};

export function portadaHTML() {
  const puede = [0, 1, 2].map(i => `<li>${t(`m0.cover.can.${i}`)}</li>`).join('');
  const gestos = GESTOS.map(([ico, k]) => `<li class="m0c-card">${icono(ico, { size: 48 })}<span class="m0c-card-t"><b>${t(`m0.cover.use.${k}.t`)}</b><span>${t(`m0.cover.use.${k}.d`)}</span></span></li>`).join('');
  return `<section class="m0-cover" id="m0-sec-cover" aria-labelledby="m0-cover-h">
    <div class="m0c-row1">
      <div class="m0c-what"><h3 class="m0c-h" id="m0-cover-h">${t('m0.cover.title')}</h3><p>${t('m0.cover.what')}</p></div>
      <div class="m0c-can"><h4>${t('m0.cover.canH')}</h4><ul class="m0c-ticks">${puede}</ul></div>
    </div>
    <div class="m0c-use"><h4>${t('m0.cover.useH')}</h4>
      <ul class="m0c-cards">${gestos}</ul>
      <p class="m0c-bar">${t('m0.cover.bar')}</p></div>
    <div class="m0c-route"><div class="m0c-route-h"><h4>${t('m0.cover.routeH')}</h4>
      <button type="button" class="btn btn-primary btn-sm m0c-go" data-jump="scanner">${t('m0.cover.start')}</button></div>
      <ol class="m0c-stops" aria-label="${t('m0.cover.routeH')}">${MODULES.map(m => parada(m, m.id === 'field-map')).join('')}</ol></div>
    <p class="m0c-note"><span class="sim-tag">${t('common.simulated')}</span><span>${t('m0.cover.notice')}</span><button type="button" class="m0-link" data-action="m0-about">${t('m0.cover.about')}</button></p>
  </section>`;
}
