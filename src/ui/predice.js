/* Predicción dentro del simulador (diseno-ux.md, sección 5): una pregunta con opciones y retroalimentación inmediata, junto a las opciones,
 * que dice cómo comprobarlo con el simulador. El estado vive en `state.<modulo>.pred` (-1 = sin responder) y no depende del idioma.
 * Textos: module.<id>.pred.q, .o<i>, .fb (por qué) y .check (cómo comprobarlo). */
import { t, has } from '../i18n/index.js';
import { tr } from './glossary.js';

/** `id` es el id del módulo, `path` la ruta del estado (por ejemplo "m0.pred"), `count` el número de opciones */
export function predice({ id, path, count = 3 }) {
  const opts = Array.from({ length: count }, (_, i) => `<button type="button" class="pred-opt" data-set="${path}" data-value="${i}" data-num="1" aria-pressed="false">${t(`module.${id}.pred.o${i}`)}</button>`).join('');
  return `<div class="predice" id="${id}-pred"><p class="predice-q" id="${id}-pred-q"><b>${t('common.prediction')}.</b> ${tr(`module.${id}.pred.q`)}</p>
    <div class="pred-opts" role="group" aria-labelledby="${id}-pred-q">${opts}</div>
    <div class="pred-fb w2-info" id="${id}-pred-fb" role="status" hidden></div></div>`;
}
/** Actualiza las opciones marcadas y el mensaje (se llama desde el panel en vivo del módulo) */
export function prediceLive(id, value, correct) {
  const box = document.getElementById(`${id}-pred`), fb = document.getElementById(`${id}-pred-fb`); if (!box || !fb) return;
  box.querySelectorAll('.pred-opt').forEach((b, i) => { b.setAttribute('aria-pressed', value === i ? 'true' : 'false'); b.classList.toggle('on', value === i); });
  if (value < 0) { fb.hidden = true; fb.innerHTML = ''; return; }
  fb.hidden = false; fb.className = `pred-fb ${value === correct ? 'w2-info' : 'w2-warn'}`;
  const check = has(`module.${id}.pred.check`) ? ` <span class="pred-check">${tr(`module.${id}.pred.check`)}</span>` : '';
  fb.innerHTML = `<b>${t(value === correct ? 'common.predOk' : 'common.predNo')}</b> ${tr(`module.${id}.pred.fb`)}${check}`;
}
