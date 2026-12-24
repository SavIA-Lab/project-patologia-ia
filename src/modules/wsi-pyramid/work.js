/* M2 · espacio de trabajo: primero el banco de la pirámide (escena 3D, escena.js) con tres grupos de controles: calibración (A), niveles (B) y región de lectura (B).
 * Después, límite óptico y aliasing (A), núcleo a distintos MPP (A), configuración del parche (patchConfig), caso de fallo de dos escáneres y formatos.
 * Todas las cifras salen de src/engine/patch-math.js. La estructura se dibuja una vez (html) y los valores se actualizan (live). */
import { state, pipeline } from '../../engine/state.js';
import * as P from '../../engine/patch-math.js';
import { t, fmt } from '../../i18n/index.js';
import { tr } from '../../ui/glossary.js';
import { prov, pv } from '../../ui/provenance.js';
import { card, field, grupo, segBtns, errBox, showErr, kv, table, claseTh, put, eq, section } from '../../ui/work2d.js';
import { ayuda } from '../../ui/ayuda.js';
import { banco, cifras, tituloApoyo } from '../../ui/banco.js';
import { predice, prediceLive } from '../../ui/predice.js';
import { codigoModulo, codigoActualiza, codigoLive } from '../../ui/codigo.js';
import { setText } from '../../ui/dom.js';
import { SNIPPETS, VERIFIED_ON } from './snippets.js';
import { FuenteNucleo, FIELD_UM, SRC_MPP, MPP_MIN, dibujarRecorte, dibujarBarra, escenaCelulas, dibujarEscena, remuestrearArea } from './nucleus.js';
import { FMT } from '../../ui/widgets.js';
import { setState } from '../../app/controller.js';
import { crearEscena, VISTAS } from './escena.js';

const n3 = v => fmt.num(v, 3), n2 = v => fmt.num(v, 2), nA = v => fmt.auto(Math.round(v * 1e4) / 1e4), nI = v => fmt.int(Math.round(v));
FMT['m2.nuc.zoom'] = v => fmt.num(v, 0) + '×'; FMT['m2.nuc.chrom'] = v => fmt.num(v, 2); FMT['m2.nuc.irreg'] = v => fmt.num(v, 2);
const bytesTxt = b => (b >= 1e12 ? fmt.num(b / 1e12, 2) + ' TB' : b >= 1e9 ? fmt.num(b / 1e9, 2) + ' GB' : b >= 1e6 ? fmt.num(b / 1e6, 1) + ' MB' : fmt.int(b) + ' B');
const m2 = () => state.m2;

/** MPP nativo en uso: el del perfil de escáner de M1 o el escrito a mano. No hay valor por defecto: si falta, el motor lanza el error. */
export const mppNativo = () => (m2().mppSource === 'scanner' ? state.scannerProfile.mpp : m2().mpp);
const piramide = () => P.construirPiramide({ mppNativo: mppNativo(), dimensionesNivel0: { w: m2().pyr.w0, h: m2().pyr.h0 }, downsamples: m2().pyr.ds });

/** Texto del cuadro JSON: se conserva al redibujar la estructura (por ejemplo, al cambiar de idioma) */
export const jsonBuf = { text: '' };
let fuente = null;
/** Fuente única del núcleo (se regenera solo si cambia algún parámetro de la imagen, nunca por cambiar el MPP ni el zoom) */
export function fuenteActual() {
  const n = m2().nuc, params = { seed: n.seed, nucUm: n.diam, cellUm: n.cell, chrom: n.chrom, irreg: n.irreg, modality: state.modality };
  const id = `${params.seed}|${params.nucUm}|${params.cellUm}|${params.chrom}|${params.irreg}|${params.modality}`;
  if (!fuente || fuente.id !== id) fuente = new FuenteNucleo(params);
  return fuente;
}
export const resetFuente = () => { fuente = null; };

/* ---------------------------------------------------------------- estructura */
const MPP_PRESETS = [0.125, 0.25, 0.5, 1, 2];

/* ---------- banco de la pirámide ---------- */
const GRUPOS = ['calib', 'pyr', 'reg'], PRED_PIR_CORRECT = 1;
/** Controles en tres grupos; se ve uno a la vez para que quepa entero junto a la escena (también a 1351 x 520) */
function controlesPiramide() {
  const ds = m2().pyr.ds, botones = xs => `<div class="w2-row m2-bots">${xs.map(([a, l, v]) => `<button type="button" class="btn btn-sm" data-action="${a}"${v ? ` data-v="${v}"` : ''}>${l}</button>`).join('')}</div>`;
  const calib = `${grupo(t('m2.calib.source'), { key: 'm2mpp', topic: 'mag' }, segBtns('m2.mppSource', [['scanner', t('m2.calib.fromScanner')], ['manual', t('m2.calib.manual')]]), 'w2-grp-col')}
    <div class="w2-row w2-row-s" id="m2-mpp-manual">${field('m2.mpp.x', t('m2.calib.mppX'), 'µm/px')}${field('m2.mpp.y', t('m2.calib.mppY'), 'µm/px')}</div>
    <div class="w2-info" id="m2-mpp-scanner"></div>
    <div id="m2-derived"></div>`;
  const pyr = `<div class="w2-row w2-row-s">${field('m2.pyr.w0', t('m2.pyr.w0'), 'px', { step: 1, min: 1 })}${field('m2.pyr.h0', t('m2.pyr.h0'), 'px', { step: 1, min: 1 })}</div>
    <div class="w2-row w2-grp w2-grp-col"><span class="w2-fl"><span class="w2-gl">${t('m2.pyr.examples')}</span></span>${botones([['m2-preset', t('m2.pyr.pCourse'), 'course'], ['m2-preset', t('m2.pyr.pPow2'), 'pow2'], ['m2-preset', t('m2.pyr.pFrac'), 'frac']])}</div>
    <div class="w2-row w2-grp w2-grp-col"><span class="w2-fl"><span class="w2-gl">${t('m2.pyr.dsPer')}</span>${ayuda('m2ds', { topic: 'pyr', label: t('m2.pyr.colDs') })}</span></div>
    <div class="w2-row w2-row-s m2-ds">${ds.map((_, k) => (k ? field(`m2.pyr.ds.${k}`, t('m2.pyr.level', { n: k }), '', { min: 1 }) : '')).join('')}</div>
    ${botones([['m2-add-level', t('m2.pyr.add')], ['m2-remove-level', t('m2.pyr.remove')]])}`;
  const reg = `${grupo(t('m2.reg.mode'), { key: 'm2modo', topic: 'pyr' }, segBtns('m2.sel.mode', [['fov', t('m2.reg.modeFov')], ['px', t('m2.reg.modePx')]]), 'w2-grp-col')}
    <div class="w2-row w2-row-s">${field('m2.sel.x', t('m2.reg.x'), 'px', { step: 1, min: 0 })}${field('m2.sel.y', t('m2.reg.y'), 'px', { step: 1, min: 0 })}${field('m2.sel.fovUm', t('m2.reg.fov'), 'µm', { min: 0.1, id: 'f-m2-fov' })}${field('m2.sel.px', t('m2.reg.px'), 'px', { step: 1, min: 1, id: 'f-m2-px' })}</div>
    ${grupo(t('m2.reg.level'), null, segBtns('m2.sel.level', ds.map((_, i) => [i, String(i)]), true), 'w2-grp-col')}
    <p class="w2-sub m2-hint" id="m2-reg-explain"></p>`;
  const cuerpo = { calib, pyr, reg };
  return `${grupo(t('m2.grp.label'), null, segBtns('m2.grupo', GRUPOS.map(g => [g, t(`m2.grp.${g}`)])), 'w2-grp-col')}
    ${GRUPOS.map(g => `<div class="m2-grupo" data-grupo="${g}">${cuerpo[g]}</div>`).join('')}
    ${errBox('m2-err-mpp')}${errBox('m2-err-pyr')}${errBox('m2-err-reg')}`;
}
function pyramidHTML() {
  const vistas = Object.keys(VISTAS).map(v => `<button type="button" class="btn btn-sm" data-action="m2-vista" data-v="${v}">${t(`m2.view.${v}`)}</button>`).join('');
  const sim = `<div class="m2-escena" id="m2-escena" data-fit="150-520">
      <div class="m2e-vistas" role="group" aria-label="${t('m2.view.aria')}">${vistas}<button type="button" class="btn btn-sm" data-action="m2-vista" data-v="reset">${t('m2.view.reset')}</button></div>
      <svg class="m2e-flechas" aria-hidden="true"></svg>
      <div class="m2e-capa" hidden><svg aria-hidden="true"></svg><div class="m2e-col" role="group" aria-label="${t('m2.reg.level')}"></div></div>
      <p class="m2e-pie"><span class="sim-tag">${t('common.simulated')}</span> <span class="m2e-larga">${t('m2.scene.scale')}</span><span class="m2e-corta">${t('m2.scene.scaleShort')}</span></p>
      <p class="m2e-inval" id="m2-inval" hidden>${t('m2.scene.invalid')}</p></div>`;
  const live = `${cifras([{ id: 'm2e-k-nivel', label: t('m2.k.level') }, { id: 'm2e-k-mpp', label: t('m2.k.levelMpp'), prov: 'exact' }, { id: 'm2e-k-px', label: t('m2.k.read'), prov: 'exact' }, { id: 'm2e-k-fov', label: t('m2.k.covers'), prov: 'exact' }, { id: 'm2e-k-ext', label: t('m2.k.ext'), prov: 'exact' }])}
    <p class="m2e-niveles mono" id="m2e-niveles" hidden></p>
    <div class="m2e-call"><span class="kpi-l">${t('m2.reg.call')}</span>${eq('<span id="m2-readregion"></span>')}<span class="kpi-note" id="m2e-nota"></span></div>`;
  return `${banco({ id: 'm2-sec-pyramid', title: t('m2.pyr.title'), topic: 'pyr', help: 'm2pir', layout: 'side', cls: 'w2-wide compacto', predict: predice({ id: 'm2-pyramid', path: 'm2.predPir' }), controls: controlesPiramide(), sim, live })}
    ${tablaHTML()}`;
}
/** Los mismos números de la escena, en dos tablas: lectura exacta y alternativa de texto. Plegada. */
function tablaHTML() {
  const ds = m2().pyr.ds, th = xs => `<tr>${xs.map(([k, n]) => `<th${claseTh(t(k), n)}>${t(k)}</th>`).join('')}</tr>`, td = (id, n = true) => `<td${n ? ' class="n"' : ''} id="${id}"></td>`;
  return section('m2-tabla', t('m2.tab.title'), `
    <div class="w2-scroll"><table class="w2-table"><caption>${t('m2.tab.levels')}</caption><thead>${th([['m2.reg.cLevel'], ['m2.pyr.colDs', 1], ['m2.pyr.colMppX', 1], ['m2.pyr.colMppY', 1], ['m2.pyr.colDims', 1], ['m2.pyr.colSize', 1]])}</thead>
      <tbody>${ds.map((_, k) => `<tr id="m2-pr-${k}">${td(`m2-pr-l-${k}`, false)}${['ds', 'mx', 'my', 'd', 's'].map(c => td(`m2-pr-${c}-${k}`)).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="w2-scroll"><table class="w2-table"><caption>${t('m2.tab.region')}</caption><thead>${th([['m2.reg.cLevel'], ['m2.reg.cMpp', 1], ['m2.reg.cSize', 1], ['m2.reg.cFov', 1], ['m2.reg.cExt0', 1], ['m2.reg.cPos', 1]])}</thead>
      <tbody>${ds.map((_, k) => `<tr id="m2-rg-${k}">${td(`m2-rg-l-${k}`, false)}${['m', 's', 'f', 'e', 'p'].map(c => td(`m2-rg-${c}-${k}`)).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="w2-info">${tr('m2.pyr.note')}</div>
    <div class="w2-sub">${prov('exact')} ${t('m2.prov.pyr')}</div>`);
}
/** Límite óptico y aliasing: sin cambios de contenido (se rehacen en la v2.0b4). El MPP y sus derivados pasaron al banco de la pirámide. */
function opticsHTML() {
  return card('m2-sec-optics', t('m2.opt.title'), `
    <h4>${t('m2.optics.title')}</h4>
    <div class="w2-row w2-row-s">${field('m2.optics.lambdaNm', t('m2.optics.lambda'), 'nm', { min: 1 })}${field('m2.optics.na', t('m2.optics.na'), '', { min: 0.01 })}</div>
    ${errBox('m2-err-optics')}<div id="m2-optics-out"></div>
    <h4>${t('m2.alias.title')}</h4>
    <p class="w2-sub">${tr('m2.alias.sub')}</p>
    <div id="m2-nyq"></div>
    <div class="w2-row w2-row-s">${field('m2.alias.periodUm', t('m2.alias.period'), 'µm', { min: 0.01 })}</div>
    <canvas id="m2-alias" class="w2-canvas" width="440" height="120" role="img" aria-label="${t('m2.alias.aria')}"></canvas>
    <div id="m2-alias-out"></div>
    <div class="w2-sub">${prov('exact')} ${t('m2.prov.calib')}</div>`, '', 'w2-wide compacto');
}
/** Tema "MPP y aumento nominal" del Apoyo: la tabla ilustrativa, que antes estaba en el Taller */
export function magBody() {
  let near = ''; try { near = cercana(P.mppPorEje(mppNativo(), 'mpp')); } catch (e) { near = ''; }
  return `<p>${tr('m2.calib.sub')}</p><div class="w2-warn">${t('m2.ill.warn')}</div>
    ${table([{ t: t('m2.ill.mpp'), n: true }, { t: t('m2.ill.mag'), n: true }], P.TABLA_MPP_AUMENTO_ILUSTRATIVA.map(r => ({ cells: [nA(r.mpp), r.aumento + '×'] })), 'ill')}${near ? `<p class="w2-sub">${near}</p>` : ''}`;
}
function cercana(mpp) {
  const near = P.TABLA_MPP_AUMENTO_ILUSTRATIVA.reduce((b, r) => (Math.abs(Math.log(r.mpp / mpp.x)) < Math.abs(Math.log(b.mpp / mpp.x)) ? r : b)), gap = Math.abs(near.mpp - mpp.x) / near.mpp;
  return gap < 1e-9 ? t('m2.ill.same', { mpp: nA(mpp.x), mag: near.aumento }) : t('m2.ill.nearest', { mpp: nA(mpp.x), near: nA(near.mpp), mag: near.aumento });
}

function nucleusHTML() {
  const controls = `<p class="w2-sub">${tr('m2.nuc.sub')} <span class="sim-tag">${t('m2.nuc.simTag')}</span></p>
    <div class="w2-row w2-row-s">
      ${field('m2.nuc.diam', t('m2.nuc.diam'), 'µm', { min: 1 })}${field('m2.nuc.cell', t('m2.nuc.cell'), 'µm', { min: 2 })}${field('m2.nuc.mpp', t('m2.nuc.mpp'), 'µm/px', { min: MPP_MIN })}${field('m2.nuc.seed', t('m2.nuc.seed'), '', { step: 1, min: 1 })}
    </div>
    ${grupo(t('m2.nuc.presets'), null, segBtns('m2.nuc.mpp', MPP_PRESETS.map(v => [v, nA(v)]), true), 'w2-grp-col')}
    <div class="w2-row">
      <label class="w2-field"><span>${t('m2.nuc.zoom')} <b data-valfor="m2.nuc.zoom"></b></span><input type="range" min="1" max="8" step="1" data-slider="m2.nuc.zoom" data-scale="1" aria-label="${t('m2.nuc.zoom')}"></label>
      <label class="w2-field"><span>${t('m2.nuc.chrom')} <b data-valfor="m2.nuc.chrom"></b></span><input type="range" min="0" max="1" step="0.05" data-slider="m2.nuc.chrom" data-scale="1" aria-label="${t('m2.nuc.chrom')}"></label>
      <label class="w2-field"><span>${t('m2.nuc.irreg')} <b data-valfor="m2.nuc.irreg"></b></span><input type="range" min="0" max="1" step="0.05" data-slider="m2.nuc.irreg" data-scale="1" aria-label="${t('m2.nuc.irreg')}"></label>
    </div>
    ${grupo(t('m2.nuc.third'), null, segBtns('m2.nuc.view', [['resampled', t('m2.nuc.viewRes')], ['upsampled', t('m2.nuc.viewUp')], ['difference', t('m2.nuc.viewDiff')]]), 'w2-grp-col')}
    ${errBox('m2-err-nuc')}`;
  const sim = `<div class="w2-figs">
      <figure><canvas id="m2-nuc-src" class="w2-canvas" width="248" height="248" role="img" aria-label="${t('m2.nuc.aSrc')}"></canvas><figcaption id="m2-cap-src"></figcaption></figure>
      <figure><canvas id="m2-nuc-res" class="w2-canvas px" width="248" height="248" role="img" aria-label="${t('m2.nuc.aRes')}"></canvas><figcaption id="m2-cap-res"></figcaption></figure>
      <figure><canvas id="m2-nuc-third" class="w2-canvas px" width="248" height="248" role="img" aria-label="${t('m2.nuc.aThird')}"></canvas><figcaption id="m2-cap-third"></figcaption></figure>
    </div>
    <h4>${t('m2.nuc.strip')}</h4>
    <div class="w2-figs" id="m2-strip">${MPP_PRESETS.map((v, i) => `<figure><canvas id="m2-strip-${i}" class="w2-canvas px" width="112" height="112" role="img" aria-label="${t('m2.nuc.aStrip', { mpp: nA(v) })}"></canvas><figcaption id="m2-strip-cap-${i}"></figcaption></figure>`).join('')}</div>`;
  const live = cifras([{ id: 'm2-k-mpp', label: t('m2.k.mpp'), prov: 'exact' }, { id: 'm2-k-fov', label: t('m2.k.fov'), prov: 'exact' }, { id: 'm2-k-nuc', label: t('m2.k.nuc'), prov: 'exact' }], t('m2.k.note'));
  return `<div class="w2-wide" id="m2-sec-nucleus-wrap">${banco({ id: 'm2-sec-nucleus', title: t('m2.nuc.title'), help: 'm2nuc', layout: 'side', cls: 'compacto', predict: predice({ id: 'wsi-pyramid', path: 'm2.pred' }), controls, sim, live })}
    <div class="w2-card" style="margin-top:12px"><div id="m2-nuc-out"></div><div class="w2-warn">${t('m2.nuc.warn')}</div></div></div>`;
}

function patchHTML() {
  const ds = m2().pyr.ds;
  return card('m2-sec-patch', t('m2.cfg.title'), `
    <p class="w2-sub">${tr('m2.cfg.sub')}</p>
    ${grupo(t('m2.cfg.level'), null, segBtns('m2.cfg.level', ds.map((_, i) => [i, String(i)]), true), 'w2-grp-col')}
    <div class="w2-row w2-row-s">${field('m2.cfg.ext', t('m2.cfg.ext'), 'px', { step: 1, min: 1 })}${field('m2.cfg.tile', t('m2.cfg.tile'), 'px', { step: 1, min: 1 })}${field('m2.cfg.enc', t('m2.cfg.enc'), 'px', { step: 1, min: 1 })}${field('m2.cfg.stride', t('m2.cfg.stride'), 'px', { step: 1, min: 1 })}</div>
    ${grupo(t('m2.cfg.border'), null, segBtns('m2.cfg.border', P.POLITICAS_BORDE.filter(p => p !== 'roi').map(p => [p, t(`m2.cfg.b.${p}`)])), 'w2-grp-col')}
    ${errBox('m2-err-cfg')}
    <div id="m2-cfg-out"></div>
    <h4>${t('m2.cfg.chain')}</h4><div id="m2-cfg-chain" class="w2-sub"></div>
    <h4>${t('m2.cfg.target')}</h4>
    <div class="w2-row w2-row-s">${field('m2.cfgTargetMpp', t('m2.cfg.targetMpp'), 'µm/px', { min: 0.001 })}</div>
    <div id="m2-target-out"></div>
    <h4>${t('m2.cfg.json')}</h4>
    <div class="w2-row"><button type="button" class="btn btn-sm" data-action="m2-cfg-export">${t('m2.cfg.export')}</button><button type="button" class="btn btn-sm" data-action="m2-cfg-import">${t('m2.cfg.import')}</button></div>
    <textarea id="m2-cfg-json" class="w2-area" rows="8" spellcheck="false" aria-label="${t('m2.cfg.json')}"></textarea>
    ${errBox('m2-err-json')}
    <div class="w2-sub">${prov('exact')} ${t('m2.prov.cfg')}</div>`, '', 'w2-wide compacto');
}

const FORMATS = ['svs', 'ndpi', 'mrxs', 'tiff', 'ometiff', 'dicom'];
/** Tema "Formatos de archivo" del Apoyo: antes era una tabla de seis columnas en el Taller. Una ficha por formato. */
export function formatsBody() {
  const fichas = FORMATS.map(k => `<section class="fam-ficha"><h4>${t(`m2.fmt.${k}.name`)} <span class="pill">${t(`m2.fmt.${k}.ext`)}</span></h4>
    ${kv([[t('m2.fmt.cStruct'), tr(`m2.fmt.${k}.struct`)], [t('m2.fmt.cComp'), tr(`m2.fmt.${k}.comp`)], [t('m2.fmt.cMpp'), tr(`m2.fmt.${k}.mpp`)], [t('m2.fmt.cSource'), t(`m2.fmt.${k}.src`)]])}</section>`).join('');
  return `<p class="w2-sub">${tr('m2.fmt.sub')}</p>${fichas}<div class="w2-warn">${t('m2.fmt.warn')}</div>`;
}
function formatsHTML() {
  return `<section class="w2-card w2-wide" id="m2-sec-formats" aria-labelledby="m2-sec-formats-h" data-apoyo="formats">${tituloApoyo('m2-sec-formats', t('m2.fmt.title'), 'formats')}
    <h4>${t('m2.fmt.sizeTitle')}</h4><div id="m2-size-out"></div>
    <div class="w2-sub">${prov('exact')} ${t('m2.prov.size')}</div></section>`;
}

function failHTML() {
  return card('m2-sec-fail', t('m2.fail.title'), `
    <p class="w2-sub">${tr('m2.fail.sub')}</p>
    <div class="w2-row w2-row-s">${field('m2.fail.mppA', t('m2.fail.mppA'), 'µm/px', { min: 0.01 })}${field('m2.fail.mppB', t('m2.fail.mppB'), 'µm/px', { min: 0.01 })}${field('m2.fail.px', t('m2.fail.px'), 'px', { step: 1, min: 8 })}</div>
    ${errBox('m2-err-fail')}
    <div class="w2-figs">
      <figure><canvas id="m2-fail-a" class="w2-canvas" width="224" height="224" role="img" aria-label="${t('m2.fail.aA')}"></canvas><figcaption id="m2-fail-ca"></figcaption></figure>
      <figure><canvas id="m2-fail-b" class="w2-canvas" width="224" height="224" role="img" aria-label="${t('m2.fail.aB')}"></canvas><figcaption id="m2-fail-cb"></figcaption></figure>
      <figure><canvas id="m2-fail-c" class="w2-canvas" width="224" height="224" role="img" aria-label="${t('m2.fail.aC')}"></canvas><figcaption id="m2-fail-cc"></figcaption></figure>
    </div>
    <div id="m2-fail-out"></div>
    <div class="w2-warn">${t('m2.fail.warn')}</div>
    <div class="w2-sub">${prov('exact')} ${t('m2.prov.fail')} ${prov('sim')} ${t('m2.prov.failSim')}</div>`, '', 'w2-wide compacto');
}

const SNIPPET_IDS = ['inspect', 'read', 'patch'], PRED_CORRECT = 1;
/** Fragmentos de código con los valores vigentes (OpenSlide en Python y el JSON patch-config del motor) */
function datosCodigo() {
  const sel = m2().sel, ds0 = m2().pyr.ds, lv = Math.min(sel.level, ds0.length - 1), ds = ds0[lv] || 1;
  let mpp = null; try { mpp = P.mppPorEje(mppNativo(), 'mpp'); } catch (e) { mpp = null; }
  const mp = mpp ? fmt.code(mpp.x * ds) : '?', size = sel.mode === 'fov' && mpp ? Math.max(1, Math.round(sel.fovUm / (mpp.x * ds))) : sel.px;
  const out = {};
  for (const id of SNIPPET_IDS) { const sn = SNIPPETS[id]; out[id] = { code: sn.code({ x: sel.x, y: sel.y, level: lv, w: size, h: size, ds: fmt.code(ds), ext: m2().cfg.ext, enc: m2().cfg.enc, mppx: mp }, (k, p) => t(`m2.code.c.${k}`, p)), note: t(`m2.code.${id}.note`) }; }
  let equiv = '';
  try {
    const l2 = Math.min(m2().cfg.level, ds0.length - 1), dsc = ds0[l2];
    equiv = P.exportarPatchConfig(P.crearPatchConfig({ mppOriginal: mppNativo(), nivel: l2, downsample: dsc, tamanoExtraccion: m2().cfg.ext, tamanoTile: m2().cfg.tile, entradaEncoder: m2().cfg.enc, stride: m2().cfg.stride, politicaBorde: m2().cfg.border }));
  } catch (e) { equiv = t('m2.equiv.invalid'); }
  out.cfg = { code: equiv, note: t('m2.equiv.note') };
  return out;
}
const codeHTML = () => {
  const d = datosCodigo();
  return codigoModulo({ id: 'm2-sec-code', path: 'm2.snippet', title: t('m2.code.title'), context: tr('m2.code.sub'),
    snippets: [...SNIPPET_IDS.map(id => ({ id, tab: t(`m2.code.${id}.tab`), note: d[id].note, code: d[id].code })), { id: 'cfg', tab: t('m2.equiv.title'), note: d.cfg.note, code: d.cfg.code }],
    extra: `<div class="w2-sub">${prov('spec')} ${t('m2.code.verified', { date: VERIFIED_ON })}</div><div class="w2-warn">${t('m2.code.caveat')}</div><p class="w2-sub">${tr('m2.equiv.sub')}</p>` });
};
export function workHTML() {
  return `${pyramidHTML()}<div class="w2-grid">${opticsHTML()}${nucleusHTML()}</div><div class="w2-grid">${patchHTML()}</div><div class="w2-grid">${failHTML()}${formatsHTML()}</div>${codeHTML()}`;
}

/* ---------------------------------------------------------------- actualización en vivo */
const safe = (id, fn) => { try { const r = fn(); showErr(id, null); return r; } catch (e) { if (e && e.name === 'PatchMathError') { showErr(id, e); return null; } throw e; } };

function liveCalib() {
  const man = m2().mppSource === 'manual'; document.getElementById('m2-mpp-manual').hidden = !man;
  const sc = document.getElementById('m2-mpp-scanner'); sc.hidden = man;
  const prof = state.scannerProfile;
  sc.innerHTML = prof.mpp && prof.mpp.x ? `${t('m2.calib.scannerNote', { x: nA(prof.mpp.x), y: nA(prof.mpp.y), src: t(`m2.calib.src.${prof.mppSource}`) })} <button type="button" class="btn btn-sm" data-jump="scanner">${t('m2.calib.goM1')}</button>` : t('m2.calib.scannerMissing');
  const mpp = safe('m2-err-mpp', () => P.mppPorEje(mppNativo(), 'mppWsi'));
  if (!mpp) { put('m2-derived', ''); put('m2-nyq', ''); put('m2-optics-out', ''); return; }
  const ppi = P.mppAPpi(mpp), nyq = P.periodoMinimoResoluble(mpp), fs = P.frecuenciaNyquist(mpp);
  put('m2-derived', kv([
    [t('m2.calib.pxPerMm'), pv(`${nI(1000 / mpp.x)} × ${nI(1000 / mpp.y)} px/mm`, 'exact')],
    [t('m2.calib.ppi'), pv(`${nI(ppi.x)} × ${nI(ppi.y)} PPI`, 'exact')],
    [t('m2.calib.aniso'), mpp.x === mpp.y ? t('m2.calib.isoYes') : `<span class="pill warn">${t('m2.calib.isoNo')}</span>`]
  ]));
  put('m2-nyq', kv([
    [t('m2.calib.nyqPeriod'), pv(`${n3(nyq.x)} × ${n3(nyq.y)} µm`, 'exact')],
    [t('m2.calib.nyqFreq'), pv(`${n2(fs.x)} × ${n2(fs.y)} ${t('m2.calib.cyclesUm')}`, 'exact')]
  ]));
  // límites ópticos
  const o = m2().optics, op = safe('m2-err-optics', () => { const ab = P.limiteAbbe(o.lambdaNm, o.na), ra = P.limiteRayleigh(o.lambdaNm, o.na); return { ab, ra, ny: P.mppMaximoNyquist(ab), cmp: P.muestreoFrenteAlLimite(mpp.x, ab) }; });
  put('m2-optics-out', op ? kv([
    [t('m2.optics.abbe'), pv(`${n3(op.ab)} µm`, 'exact')], [t('m2.optics.rayleigh'), pv(`${n3(op.ra)} µm`, 'exact')],
    [t('m2.optics.maxMpp'), pv(`${n3(op.ny)} µm/px`, 'exact')],
    [t('m2.optics.verdict'), op.cmp.cumpleNyquist ? `<span class="pill ok">${t('m2.optics.ok')}</span>` : `<span class="pill warn">${t('m2.optics.under')}</span>`]
  ]) + `<p class="w2-sub">${t('m2.optics.caveat')}</p>` : '');
  liveAlias(mpp);
}

function liveAlias(mpp) {
  const cv = document.getElementById('m2-alias'); if (!cv) return;
  const per = m2().alias.periodUm, ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  if (!(per > 0) || !mpp) { put('m2-alias-out', ''); return; }
  const span = Math.max(per * 6, mpp.x * 14), f = 1 / per, fs = 1 / mpp.x, fa = Math.abs(f - Math.round(f / fs) * fs);
  const X = u => 8 + (u / span) * (W - 16), Y = v => H - 14 - v * (H - 34);
  ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8, Y(0)); ctx.lineTo(W - 8, Y(0)); ctx.stroke();
  ctx.strokeStyle = '#4C3A7A'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 0; i <= 400; i++) { const u = i / 400 * span, v = 0.5 + 0.5 * Math.sin(2 * Math.PI * u / per); if (i) ctx.lineTo(X(u), Y(v)); else ctx.moveTo(X(u), Y(v)); }
  ctx.stroke();
  ctx.fillStyle = '#BE123C'; const pts = [];
  for (let k = 0; (k + 0.5) * mpp.x < span; k++) { const u = (k + 0.5) * mpp.x, v = 0.5 + 0.5 * Math.sin(2 * Math.PI * u / per); pts.push([u, v]); ctx.beginPath(); ctx.arc(X(u), Y(v), 3, 0, 6.283); ctx.fill(); }
  ctx.strokeStyle = '#BE123C'; ctx.lineWidth = 1; ctx.beginPath(); pts.forEach(([u, v], i) => { if (i) ctx.lineTo(X(u), Y(v)); else ctx.moveTo(X(u), Y(v)); }); ctx.stroke();
  const alias = f > fs / 2;
  put('m2-alias-out', kv([
    [t('m2.alias.f'), pv(`${n3(f)} ${t('m2.calib.cyclesUm')}`, 'exact')], [t('m2.alias.fs'), pv(`${n3(fs)} ${t('m2.alias.samplesUm')}`, 'exact')],
    [t('m2.alias.apparent'), pv(alias ? `${n3(fa)} ${t('m2.calib.cyclesUm')} (${n3(fa > 0 ? 1 / fa : Infinity)} µm)` : t('m2.alias.none'), 'exact')],
    [t('m2.alias.verdict'), alias ? `<span class="pill warn">${t('m2.alias.yes')}</span>` : `<span class="pill ok">${t('m2.alias.no')}</span>`]
  ]));
}

function liveNucleus() {
  const n = m2().nuc, err = !(n.mpp >= MPP_MIN) || !(n.diam > 0) || !(n.cell > 0) || !(n.seed > 0);
  const e = document.getElementById('m2-err-nuc'); if (e) e.textContent = err ? t('m2.nuc.errInput', { min: nA(MPP_MIN) }) : '';
  if (err) { put('m2-nuc-out', ''); return; }
  const f = fuenteActual(), zoom = n.zoom, campo = FIELD_UM / zoom, mpp = n.mpp;
  const m = f.muestreada(mpp), src = document.getElementById('m2-nuc-src'), res = document.getElementById('m2-nuc-res'), third = document.getElementById('m2-nuc-third');
  const sctx = src.getContext('2d'); sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
  const sw = SRC_PXSIDE(zoom), sx0 = Math.floor((768 - sw) / 2); sctx.clearRect(0, 0, 248, 248); sctx.drawImage(f.canvas, sx0, sx0, sw, sw, 0, 0, 248, 248);
  const g = dibujarRecorte(res, m.data, m.n, zoom, { pixelado: true, rejilla: true });
  const bar = txt => u => `${fmt.auto(u)} µm`;
  dibujarBarra(src, campo, bar()); dibujarBarra(res, campo, bar());
  const diff = f.diferencia(mpp);
  const tctx = third.getContext('2d');
  if (n.view === 'resampled') { dibujarRecorte(third, m.data, m.n, zoom, { pixelado: false }); }
  else if (n.view === 'upsampled') { const c2 = document.createElement('canvas'); c2.width = 768; c2.height = 768; c2.getContext('2d').putImageData(diff.reampliada, 0, 0); tctx.imageSmoothingEnabled = true; tctx.clearRect(0, 0, 248, 248); tctx.drawImage(c2, sx0, sx0, sw, sw, 0, 0, 248, 248); }
  else { const c2 = document.createElement('canvas'); c2.width = 768; c2.height = 768; c2.getContext('2d').putImageData(diff.mapa, 0, 0); tctx.imageSmoothingEnabled = true; tctx.clearRect(0, 0, 248, 248); tctx.drawImage(c2, sx0, sx0, sw, sw, 0, 0, 248, 248); }
  dibujarBarra(third, campo, bar());
  put('m2-cap-src', `${t('m2.nuc.capSrc', { mpp: nA(SRC_MPP), px: 768 })} ${prov('sim')}`);
  put('m2-cap-res', `${t('m2.nuc.capRes', { mpp: nA(m.mppReal), px: m.n })} ${prov('image')}`);
  put('m2-cap-third', `${t(`m2.nuc.cap.${n.view}`)} ${prov('image')}`);
  // tira con la misma fuente a otros MPP
  MPP_PRESETS.forEach((v, i) => {
    const cv = document.getElementById(`m2-strip-${i}`), mm = f.muestreada(v); dibujarRecorte(cv, mm.data, mm.n, zoom, { pixelado: true });
    const px = P.pixelesNucleo(n.diam, v).x; put(`m2-strip-cap-${i}`, `${nA(v)} µm/px · ${nI(mm.n)} px<br>${t('m2.nuc.nucPx', { n: fmt.num(px, 1) })}`);
  });
  // cifras exactas
  const nuc = P.pixelesNucleo(n.diam, mpp), cel = P.pixelesNucleo(n.cell, mpp), gran = P.pixelesNucleo(0.5, mpp), per = P.periodoMinimoResoluble(mpp);
  put('m2-nuc-out', kv([
    [t('m2.nuc.oPhys'), pv(`${nA(n.diam)} µm ${t('m2.nuc.nucleus')} · ${nA(n.cell)} µm ${t('m2.nuc.cellW')}`, 'exact')],
    [t('m2.nuc.oNucPx'), pv(`${fmt.num(nuc.x, 1)} px ${t('m2.nuc.diameter')} · ${nI(nuc.areaPx)} px ${t('m2.nuc.area')}`, 'exact')],
    [t('m2.nuc.oCellPx'), pv(`${fmt.num(cel.x, 1)} px`, 'exact')],
    [t('m2.nuc.oGranule'), pv(`${fmt.num(gran.x, 2)} px`, 'exact')],
    [t('m2.nuc.oNyq'), pv(`${n3(per.x)} µm`, 'exact')],
    [t('m2.nuc.oField'), pv(`${nA(campo)} µm · ${t('m2.nuc.oPxScreen', { px: fmt.num(g.pxScreen, 1) })}`, 'exact')],
    [t('m2.nuc.oDiff'), pv(`${fmt.num(diff.media, 2)} / 255`, 'image')]
  ]));
}
const SRC_PXSIDE = zoom => Math.max(1, Math.round(768 / zoom));

/** Tabla de niveles; devuelve la pirámide calculada o null si las entradas no sirven */
function livePyramid() {
  const ds = m2().pyr.ds, pir = safe('m2-err-pyr', () => { P.mppPorEje(mppNativo(), 'mppWsi'); return piramide(); });
  ds.forEach((_, k) => {
    const p = pir && pir[k], c = (id, v) => put(`m2-pr-${id}-${k}`, p ? v() : '');
    c('l', () => (k ? String(k) : `0 · ${t('m2.pyr.top')}`)); c('ds', () => nA(p.downsample)); c('mx', () => n3(p.mpp.x)); c('my', () => n3(p.mpp.y));
    c('d', () => (p.dimensiones ? `≈ ${dimsTxt(p)}` : '-')); c('s', () => (p.dimensiones ? bytesTxt(p.dimensiones.x * p.dimensiones.y * 3) : '-'));
    document.getElementById(`m2-pr-${k}`).classList.toggle('hl', k === m2().sel.level);
  });
  return pir;
}
const dimsTxt = p => `${nI(p.dimensiones.x)} × ${nI(p.dimensiones.y)}`;
const parTxt = (a, b, f, u = '') => `${a === b ? f(a) : `${f(a)} × ${f(b)}`}${u}`;

/** Región de lectura en todos los niveles: cifras de la franja, tabla, llamada equivalente y escena */
function liveRegion(pir) {
  const s = m2().sel, n1 = v => (v >= 1000 ? nI(v) : fmt.auto(Math.round(v * 10) / 10));
  document.querySelectorAll('.m2-grupo').forEach(g => { g.hidden = g.dataset.grupo !== m2().grupo; });
  setText('m2-reg-explain', t(s.mode === 'fov' ? 'm2.reg.explainFov' : 'm2.reg.explainPx'));
  document.getElementById('f-m2-fov').closest('label').hidden = s.mode !== 'fov'; document.getElementById('f-m2-px').closest('label').hidden = s.mode !== 'px';
  const out = !pir ? (showErr('m2-err-reg', null), null) : safe('m2-err-reg', () => pir.map(p => {
    const tam = s.mode === 'fov' ? { w: Math.max(1, Math.round(s.fovUm / p.mpp.x)), h: Math.max(1, Math.round(s.fovUm / p.mpp.y)) } : { w: s.px, h: s.px };
    if (s.mode === 'fov' && !(s.fovUm > 0)) P.fov(1, 0);
    const reg = P.regionOpenSlide({ ubicacion0: { x: s.x, y: s.y }, downsampleNivel: p.downsample, tamano: tam });
    return { p, tam, reg, fov: P.fov(tam, p.mpp) };
  }));
  document.getElementById('m2-inval').hidden = !!out; document.getElementById('m2-sec-pyramid').classList.toggle('inval', !out);
  if (!out) {
    ['nivel', 'mpp', 'px', 'fov', 'ext'].forEach(k => setText(`m2e-k-${k}`, '-')); put('m2-readregion', ''); put('m2e-nota', '');
    m2().pyr.ds.forEach((_, i) => ['l', 'm', 's', 'f', 'e', 'p'].forEach(k => put(`m2-rg-${k}-${i}`, '')));
    return;
  }
  const inside = r => r.reg.origenNivel0.x + r.reg.extensionNivel0.x <= m2().pyr.w0 && r.reg.origenNivel0.y + r.reg.extensionNivel0.y <= m2().pyr.h0;
  out.forEach((r, i) => {
    put(`m2-rg-l-${i}`, String(i)); put(`m2-rg-m-${i}`, `${n3(r.p.mpp.x)} × ${n3(r.p.mpp.y)}`); put(`m2-rg-s-${i}`, `${nI(r.tam.w)} × ${nI(r.tam.h)}`);
    put(`m2-rg-f-${i}`, `${n1(r.fov.x)} × ${n1(r.fov.y)} µm`); put(`m2-rg-e-${i}`, `${nI(r.reg.extensionNivel0.x)} × ${nI(r.reg.extensionNivel0.y)}`);
    put(`m2-rg-p-${i}`, `(${nI(r.reg.origenEnNivel.x)}; ${nI(r.reg.origenEnNivel.y)})`);
    document.getElementById(`m2-rg-${i}`).classList.toggle('hl', i === s.level);
  });
  const lv = Math.min(s.level, out.length - 1), sel = out[lv];
  setText('m2e-k-nivel', `${lv} · ${t('m2.pyr.dsTag', { ds: nA(sel.p.downsample) })}`); setText('m2e-k-mpp', parTxt(sel.p.mpp.x, sel.p.mpp.y, nA, ' µm/px'));
  setText('m2e-k-px', `${nI(sel.tam.w)} × ${nI(sel.tam.h)} px`); setText('m2e-k-fov', `${n1(sel.fov.x)} × ${n1(sel.fov.y)} µm`); setText('m2e-k-ext', `${nI(sel.reg.extensionNivel0.x)} × ${nI(sel.reg.extensionNivel0.y)} px`);
  setText('m2e-niveles', out.map((r, i) => `${t('m2.pyr.level', { n: i })}${i ? '' : ` (${t('m2.pyr.top')})`}: ${parTxt(r.p.mpp.x, r.p.mpp.y, nA)}`).join(' · ') + ' µm/px');
  put('m2-readregion', `slide.read_region((${s.x}, ${s.y}), ${lv}, (${sel.tam.w}, ${sel.tam.h}))`);
  const f = state.pinned, conFlecha = escena().actualizar({
    textos: { huella: t('m2.scene.footprint'), region: t('m2.scene.region') },
    modalidad: state.modality, w0: m2().pyr.w0, h0: m2().pyr.h0,
    niveles: out.map((r, i) => ({ valor: r.p.downsample, ds: r.p.downsample, nombre: `${t('m2.pyr.level', { n: i })}${i ? '' : ` · ${t('m2.pyr.top')}`}`, detalle: t('m2.pyr.dsTag', { ds: nA(r.p.downsample) }), mpp: parTxt(r.p.mpp.x, r.p.mpp.y, nA, ' µm/px'), dims: `${dimsTxt(r.p)} px`, titulo: t('m2.scene.pick', { n: i }) })),
    region: { nivel: lv, x: s.x, y: s.y, extX: sel.reg.extensionNivel0.x, extY: sel.reg.extensionNivel0.y },
    fijado: f ? { u: f.u - 0.5 / pipeline.tiles.cols, v: f.v - 0.5 / pipeline.tiles.rows, du: 1 / pipeline.tiles.cols, dv: 1 / pipeline.tiles.rows } : null
  });
  put('m2e-nota', [inside(sel) ? '' : `<b>${t('m2.scene.outside')}</b>`, conFlecha ? t('m2.scene.arrow') : '', f ? t('m2.scene.pinned') : ''].filter(Boolean).join(' '));
}

/* ---------- escena ---------- */
let esc3d = null;
/** Pone la región centrada en el punto (u, v) de la lámina, en fracciones, sin salirse por la izquierda ni por arriba */
function centrarRegion(u, v) {
  const { w0, h0, ds } = m2().pyr, s = m2().sel, d = ds[Math.min(s.level, ds.length - 1)] || 1; let mpp; try { mpp = P.mppPorEje(mppNativo(), 'mpp'); } catch (e) { return; }
  const ex = (s.mode === 'fov' ? Math.max(1, Math.round(s.fovUm / (mpp.x * d))) : s.px) * d, ey = (s.mode === 'fov' ? Math.max(1, Math.round(s.fovUm / (mpp.y * d))) : s.px) * d;
  moverA(u * w0 - ex / 2, v * h0 - ey / 2, ex, ey);
}
function moverA(x, y, ex = 1, ey = 1) { const { w0, h0 } = m2().pyr, c = (v, max) => Math.round(Math.min(Math.max(0, max), Math.max(0, v))); setState('m2.sel.x', c(x, w0 - ex)); setState('m2.sel.y', c(y, h0 - ey)); }
export const escena = () => (esc3d ||= crearEscena({ alElegir: centrarRegion, alMover: (dx, dy) => { const paso = Math.max(1, Math.round(m2().pyr.w0 / 40)); moverA(m2().sel.x + dx * paso, m2().sel.y + dy * paso); } }));

function liveCfg(pir) {
  const c = m2().cfg;
  if (!pir) { put('m2-cfg-out', ''); put('m2-cfg-chain', ''); put('m2-target-out', ''); return; }
  const lv = Math.min(c.level, pir.length - 1);
  const ev = safe('m2-err-cfg', () => P.evaluarPatchConfig({ mppOriginal: mppNativo(), nivel: lv, downsample: pir[lv].downsample, tamanoExtraccion: c.ext, tamanoTile: c.tile === null ? null : c.tile, entradaEncoder: c.enc, stride: c.stride, politicaBorde: c.border }));
  if (!ev) { put('m2-cfg-out', ''); put('m2-cfg-chain', ''); put('m2-target-out', ''); return; }
  const w = m2().pyr.w0 / pir[lv].downsample, h = m2().pyr.h0 / pir[lv].downsample;
  const til = safe('m2-err-cfg', () => P.numeroTiles(Math.floor(w), Math.floor(h), c.ext, c.stride, c.border));
  put('m2-cfg-out', kv([
    [t('m2.cfg.oMppExt'), pv(`${n3(ev.mppExtraccion.x)} × ${n3(ev.mppExtraccion.y)} µm/px`, 'exact')],
    [t('m2.cfg.oFov'), pv(`${fmt.num(ev.fov.x, 1)} × ${fmt.num(ev.fov.y, 1)} µm`, 'exact')],
    [t('m2.cfg.oMppTile'), pv(`${n3(ev.mppTile.x)} × ${n3(ev.mppTile.y)} µm/px`, 'exact')],
    [t('m2.cfg.oMppEnc'), pv(`${n3(ev.mppEncoder.x)} × ${n3(ev.mppEncoder.y)} µm/px`, 'exact')],
    [t('m2.cfg.oResize'), pv(`${n3(ev.factorResize.extraccionAEncoder.x)} × ${n3(ev.factorResize.extraccionAEncoder.y)}`, 'exact')],
    [t('m2.cfg.oPixels'), pv(`${nI(ev.reduccion.pixelesOrigen)} → ${nI(ev.reduccion.pixelesDestino)} (${fmt.num(ev.reduccion.reduccion * 100, 2)} %)`, 'exact')],
    [t('m2.cfg.oOverlap'), pv(`${fmt.num(ev.overlap.x * 100, 1)} % × ${fmt.num(ev.overlap.y * 100, 1)} %`, 'exact')],
    [t('m2.cfg.oTiles'), til ? pv(`${nI(til.total)} (${nI(til.nx)} × ${nI(til.ny)}) ${t('m2.cfg.theoretical')}`, 'exact') : '-']
  ]) + (ev.advertencias.length ? `<div class="w2-warn">${ev.advertencias.map(a => t(`m2.cfg.w.${a}`)).join('<br>')}</div>` : '') + `<p class="w2-sub">${t('m2.cfg.reduceWarn')}</p>`);
  put('m2-cfg-chain', `${t('m2.cfg.chainTxt', { l: lv, ds: nA(pir[lv].downsample), ext: c.ext, ex: n3(ev.mppExtraccion.x), tile: c.tile === null ? c.ext : c.tile, enc: c.enc, me: n3(ev.mppEncoder.x) })}`);
  // tamaño de parche para un MPP objetivo
  const tg = state.m2.cfgTargetMpp;
  const r = tg === undefined || tg === null ? null : safe('m2-err-cfg', () => P.tamanoParcheParaMpp(c.enc, tg, P.mppExtraccion(mppNativo(), pir[lv].downsample)));
  put('m2-target-out', r ? kv([
    [t('m2.cfg.tExact'), pv(`${fmt.num(r.exacto.x, 2)} × ${fmt.num(r.exacto.y, 2)} px`, 'exact')], [t('m2.cfg.tRound'), pv(`${nI(r.redondeado.x)} × ${nI(r.redondeado.y)} px`, 'exact')],
    [t('m2.cfg.tErr'), pv(`${fmt.num(r.errorMpp.x, 4)} µm/px (${fmt.num(r.errorRelativo.x * 100, 2)} %)`, 'exact')]
  ]) : `<p class="w2-sub">${t('m2.cfg.targetHint')}</p>`);
}

function liveFormats(pir) {
  if (!pir) { put('m2-size-out', ''); return; }
  const w = m2().pyr.w0, h = m2().pyr.h0, b0 = w * h * 3, total = pir.reduce((s, p) => s + (p.dimensiones ? p.dimensiones.x * p.dimensiones.y * 3 : 0), 0);
  const area = mppNativo(), mm = area ? { x: w * area.x / 1000, y: h * area.y / 1000 } : null;
  put('m2-size-out', kv([
    [t('m2.fmt.sLevel0'), pv(`${nI(w)} × ${nI(h)} px · ${bytesTxt(b0)}`, 'exact')],
    [t('m2.fmt.sPyramid'), pv(bytesTxt(total), 'exact')],
    [t('m2.fmt.sArea'), mm ? pv(`${fmt.num(mm.x, 1)} × ${fmt.num(mm.y, 1)} mm`, 'exact') : '-'],
    [t('m2.fmt.sPx'), pv(`${fmt.num(w * h / 1e9, 2)} Gpx`, 'exact')]
  ]) + `<p class="w2-sub">${t('m2.fmt.sNote')}</p>`);
}

function liveFail() {
  const f = m2().fail, mod = state.modality;
  const r = safe('m2-err-fail', () => {
    const a = P.fov(f.px, f.mppA), b = P.fov(f.px, f.mppB), fix = P.tamanoParcheParaMpp(f.px, f.mppB, f.mppA);
    return { a, b, fix, na: P.pixelesNucleo(9, f.mppA), nb: P.pixelesNucleo(9, f.mppB) };
  });
  if (!r) { put('m2-fail-out', ''); return; }
  const cells = escenaCelulas(), ca = document.getElementById('m2-fail-a'), cb = document.getElementById('m2-fail-b'), cc = document.getElementById('m2-fail-c');
  const center = { x: 0, y: 0 };
  dibujarEscena(ca, cells, f.mppA, f.px, center, mod); dibujarEscena(cb, cells, f.mppB, f.px, center, mod);
  dibujarBarra(ca, r.a.x, u => `${fmt.auto(u)} µm`); dibujarBarra(cb, r.b.x, u => `${fmt.auto(u)} µm`);
  // tercera imagen: la escena de A con el tamaño que cubre el mismo campo que B, remuestreada al tamaño de entrada por promedio de área
  const big = document.createElement('canvas'), side = r.fix.redondeado.x;
  if (side <= 2048) {
    dibujarEscena(big, cells, f.mppA, side, center, mod);
    const d = big.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, side, side);
    const out = remuestrearArea(d, side, side, f.px, f.px); cc.width = f.px; cc.height = f.px; cc.getContext('2d').putImageData(out, 0, 0); dibujarBarra(cc, r.b.x, u => `${fmt.auto(u)} µm`);
  }
  put('m2-fail-ca', `${t('m2.fail.capA', { mpp: nA(f.mppA), px: f.px, fov: fmt.num(r.a.x, 1) })} ${prov('sim')}`);
  put('m2-fail-cb', `${t('m2.fail.capB', { mpp: nA(f.mppB), px: f.px, fov: fmt.num(r.b.x, 1) })} ${prov('sim')}`);
  put('m2-fail-cc', `${t('m2.fail.capC', { side: nI(r.fix.redondeado.x), px: f.px, fov: fmt.num(r.b.x, 1) })} ${prov('image')}`);
  put('m2-fail-out', kv([
    [t('m2.fail.oFovA'), pv(`${fmt.num(r.a.x, 1)} µm`, 'exact')], [t('m2.fail.oFovB'), pv(`${fmt.num(r.b.x, 1)} µm`, 'exact')],
    [t('m2.fail.oRatio'), pv(`${fmt.num(r.b.x / r.a.x, 2)}×`, 'exact')],
    [t('m2.fail.oNuc'), pv(`${fmt.num(r.na.x, 1)} px / ${fmt.num(r.nb.x, 1)} px`, 'exact')],
    [t('m2.fail.oFix'), pv(`${nI(r.fix.redondeado.x)} px → ${nI(f.px)} px`, 'exact')]
  ]));
}

/** Cifras en vivo (franja del banco del núcleo), predicción y fragmentos de código */
function liveCifras() {
  prediceLive('wsi-pyramid', m2().pred, PRED_CORRECT); prediceLive('m2-pyramid', m2().predPir, PRED_PIR_CORRECT);
  let mpp = null; try { mpp = P.mppPorEje(mppNativo(), 'mpp'); } catch (e) { mpp = null; }
  if (mpp) {
    const lv = Math.min(m2().cfg.level, m2().pyr.ds.length - 1), ds = m2().pyr.ds[lv];
    let ex = null; try { ex = P.mppExtraccion(mpp, ds); } catch (e) { ex = null; }
    setText('m2-k-mpp', ex ? `${nA(ex.x)}${ex.x === ex.y ? '' : ' × ' + nA(ex.y)} µm/px` : '-');
    const f = ex ? P.fov(m2().cfg.ext, ex) : null;
    setText('m2-k-fov', f ? `${fmt.auto(Math.round(f.x * 10) / 10)} µm` : '-');
    let np = null; try { np = P.pixelesNucleo(m2().nuc.diam, mpp); } catch (e) { np = null; }
    setText('m2-k-nuc', np ? `${fmt.auto(Math.round(np.x * 10) / 10)} px` : '-');
  } else { setText('m2-k-mpp', '-'); setText('m2-k-fov', '-'); setText('m2-k-nuc', '-'); }
  const d = datosCodigo(); for (const id of [...SNIPPET_IDS, 'cfg']) codigoActualiza('m2-sec-code', id, { code: d[id].code, note: d[id].note });
  codigoLive('m2-sec-code', SNIPPET_IDS.includes(m2().snippet) || m2().snippet === 'cfg' ? m2().snippet : 'inspect');
}

export function workLive() {
  liveCifras();
  liveCalib(); liveNucleus();
  const pir = livePyramid(); liveRegion(pir); liveCfg(pir); liveFormats(pir); liveFail();
}

/** Después de dibujar la estructura: el lienzo de la escena vuelve a su sitio en el banco */
export function workAfterRender() {
  const ta = document.getElementById('m2-cfg-json');
  if (ta) { ta.value = jsonBuf.text; ta.addEventListener('input', () => { jsonBuf.text = ta.value; }); }
  const h = document.getElementById('m2-escena');
  if (h) escena().montar(h, { aria: t('m2.scene.aria'), rotulos: v => { const e = document.getElementById('m2e-niveles'); if (e) e.hidden = v; } });
}
