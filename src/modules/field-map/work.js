/* M0 · Taller: mapa del pipeline como diagrama de flujo con eslabones seleccionables e inyección de un fallo.
 * El mapa es también el recorrido del curso: al elegir un eslabón, la franja bajo el mapa ofrece "Abrir M1" (con el tiempo del registro) o dice
 * "En camino", y su tema del Apoyo explica qué entra, qué sale y qué falla.
 * Orden: portada; banco del mapa (diagrama, franja y, debajo, la predicción a la izquierda y el selector de fallo a la derecha; bajo 980 px el
 * selector va antes, pegado al diagrama; con un fallo elegido, debajo del selector va la miniatura de su consecuencia); aviso de simulado y uso del curso; franja de lo real y lo simulado; sección de código. */
import { state } from '../../engine/state.js';
import { t } from '../../i18n/index.js';
import { banco } from '../../ui/banco.js';
import { predice, prediceLive } from '../../ui/predice.js';
import { codigoModulo } from '../../ui/codigo.js';
import { put, segBtns } from '../../ui/work2d.js';
import { ayuda } from '../../ui/ayuda.js';
import { MODULES } from '../registry.js';
import { icono } from '../../ui/iconos.js';
import { consecuenciaHTML, consecuenciaLive } from './consecuencia.js';
import { portadaHTML, portadaMasHTML, activo } from './portada.js';

/** Eslabones del pipeline, en el orden del curso. `id` es también el módulo al que lleva cada uno. */
export const NODES = ['scanner', 'wsi-pyramid', 'qc-tiling', 'encoder-shift', 'mil-attention', 'xai-threshold'];
/** Fallos que se pueden inyectar y eslabón en el que entra cada uno (el primero que recibe el cambio sin estar preparado para absorberlo) */
export const CAUSES = { scanner: 'scanner', blur: 'qc-tiling', stain: 'encoder-shift', center: 'mil-attention' };
export const PRED_CORRECT = 1;
const code = id => MODULES.find(m => m.id === id).code;
/** Eslabón sin taller propio todavía (E2 a E5, que vienen de la v3.0): se rotula "En camino", como en la portada */
export const enCamino = id => !activo(MODULES.find(m => m.id === id));

/** Estado de un eslabón frente al fallo activo: 'none' (sin fallo), 'ok' (antes de la entrada), 'entry' o 'inherit' */
export function nodeState(id, cause = state.m0.cause) {
  if (!CAUSES[cause]) return 'none';
  const at = NODES.indexOf(CAUSES[cause]), i = NODES.indexOf(id);
  return i < at ? 'ok' : i === at ? 'entry' : 'inherit';
}

/** Eslabón con taller propio: botón para abrirlo, con su tiempo del registro. Sin taller todavía: la etiqueta "En camino" y ningún botón. */
const abrir = id => { const m = MODULES.find(x => x.id === id); return enCamino(id)
  ? `<span class="pill m0-soon-pill">${t('m0.cover.soon')}</span>`
  : `<button type="button" class="btn btn-sm btn-primary m0-open-b" data-jump="${id}">${t('m0.open', { code: m.code })} <span class="mono m0-open-min">· ${t('m0.cover.min', { min: m.minutes })}</span></button>`; };

const flow = () => `<ol class="m0-flow" aria-label="${t('m0.map.aria')}">${NODES.map((id, i) => `<li class="m0-step" style="--i:${i}">
  <button type="button" class="m0-node" data-set="m0.sel" data-value="${id}" data-st="none" aria-pressed="false">${icono(id, { cls: 'm0-ico' }).replace('<svg ', '<svg data-fit="36-56" ')}<span class="m0-code mono">${code(id)}${enCamino(id) ? ` <span class="m0-soon">${t('m0.cover.soon')}</span>` : ''}</span><span class="m0-short">${t(`m0.short.${id}`)}</span><span class="m0-state" data-state-for="${id}"></span></button>
  ${i < NODES.length - 1 ? '<span class="m0-arrow" aria-hidden="true"><svg viewBox="0 0 24 12" width="24" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6h20M16 1.5L21 6l-5 4.5"/></svg></span>' : ''}</li>`).join('')}</ol>`;

const causeControls = () => `<div class="m0-causes"><span class="m0-causes-l" id="m0-causes-l">${t('m0.map.cause')}</span>${ayuda('m0cause', { topic: 'map', label: t('m0.map.cause') })}${segBtns('m0.cause', ['none', ...Object.keys(CAUSES)].map(c => [c, t(`m0.cause.${c}`)]))}</div>${consecuenciaHTML()}`;

const PIPE_CODE = () => `scan  = scan_slide(slide)            # ${t('m0.code.c.scan')}
tiles = tile(scan, size=224)         # ${t('m0.code.c.tile')}
tiles = [p for p in tiles if qc(p)]  # ${t('m0.code.c.qc')}
vecs  = [encoder(p) for p in tiles]  # ${t('m0.code.c.enc')}
score = aggregate(vecs)              # ${t('m0.code.c.agg')}
heat  = attention_map(score, tiles)  # ${t('m0.code.c.xai')}`;

export function workHTML() {
  const mapa = banco({
    id: 'm0-sec-pipeline', title: t('m0.map.title'), topic: 'map', help: 'm0map', layout: 'top', cls: 'compacto',
    predict: predice({ id: 'field-map', path: 'm0.pred' }), controls: causeControls(), sim: flow(),
    live: '<div id="m0-live"></div>'
  });
  const band = `<section class="m0-band" id="m0-sec-real" tabindex="-1" aria-label="${t('m0.topic.real')}">
    <div class="m0-band-cols"><p><b>${t('m0.real.realH')}.</b> ${t('m0.band.real')}</p><p><b>${t('m0.real.simH')}.</b> ${t('m0.band.sim')}</p></div>
    <p class="m0-band-foot"><button type="button" class="m0-band-more" data-apoyo-open="real">${t('m0.band.more')}</button></p></section>`;
  const cod = codigoModulo({ id: 'm0-sec-code', path: 'm0.code', context: t('m0.code.context'), snippets: [{ id: 'py', tab: 'Python', note: t('m0.code.note'), code: PIPE_CODE() }] });
  return `<div class="m0-wrap">${portadaHTML()}${mapa}${portadaMasHTML()}${band}${cod}</div>`;
}

/** Actualiza el diagrama, la franja y la predicción sin volver a dibujar (conserva el foco) */
export function workLive() {
  const cause = state.m0.cause, sel = state.m0.sel;
  NODES.forEach(id => {
    const st = nodeState(id), b = document.querySelector(`.m0-node[data-value="${id}"]`), s = document.querySelector(`[data-state-for="${id}"]`);
    if (b && b.dataset.st !== st) b.dataset.st = st;
    const txt = st === 'entry' ? t('m0.state.entry') : st === 'inherit' ? t('m0.state.inherit') : st === 'ok' ? t('m0.state.ok') : '';
    if (s && s.textContent !== txt) s.textContent = txt;
  });
  const parts = [];
  if (CAUSES[cause]) parts.push(`<p class="m0-live-cause"><b>${t(`m0.cause.${cause}`)}.</b> ${t(`m0.cause.${cause}.long`)}</p>`);
  if (sel) parts.push(`<p class="m0-live-node"><b class="mono">${code(sel)}</b> <b>${t(`m0.node.${sel}.name`)}</b>. ${t(`m0.node.${sel}.q`)} <button type="button" class="m0-link" data-apoyo-open="${sel}">${t('m0.live.apoyo')}</button> ${abrir(sel)}</p>`);
  if (!parts.length) parts.push(`<p class="m0-live-hint">${t('m0.live.hint')}</p>`);
  put('m0-live', parts.join(''));
  consecuenciaLive();
  prediceLive('field-map', state.m0.pred, PRED_CORRECT);
}
