/* M1 · espacio de trabajo 2D: muestra y tinción, cómo escanea un escáner genérico, salidas con procedencia, artefactos sobre imagen sintética,
 * familias genéricas, caso de fallo (dos escáneres con la misma lámina) y perfil de escáner compartido.
 * Cálculos exactos: src/engine/scanner-math.js. Procesamiento de imagen: ./sim.js. La estructura se dibuja una vez (html); los valores se actualizan (live). */
import { state } from '../../engine/state.js';
import * as S from '../../engine/scanner-math.js';
import { pixelesNucleo } from '../../engine/patch-math.js';
import { baseCanvas } from '../../engine/textures.js';
import { t, fmt } from '../../i18n/index.js';
import { tr } from '../../ui/glossary.js';
import { prov, pv } from '../../ui/provenance.js';
import { tog, FMT } from '../../ui/widgets.js';
import { card, field, grupo, segBtns, errBox, showErr, kv, table, put, codeBlock, section } from '../../ui/work2d.js';
import { ayuda } from '../../ui/ayuda.js';
import { familiaSVG } from '../../ui/familias.js';
import { tituloApoyo } from '../../ui/banco.js';
import { banco, cifras } from '../../ui/banco.js';
import { predice, prediceLive } from '../../ui/predice.js';
import { codigoModulo, codigoActualiza } from '../../ui/codigo.js';
import { setText } from '../../ui/dom.js';
import * as SIM from './sim.js';
import { compresionHTML, compresionLive, CROP, razonMedida, enMedida } from './compresion.js';
import { PASOS, UMBRAL, pasoDe, figuraSVG, dibujarGenerada, resetGenerada } from './pasos.js';

FMT['m1.progress'] = v => fmt.pct(v, 0);
FMT['m1.relief'] = v => fmt.num(v, 1);
const m1 = () => state.m1, perfil = () => state.scannerProfile;
const nA = v => fmt.auto(Math.round(v * 1e4) / 1e4), nI = v => fmt.int(Math.round(v));
const bytesTxt = b => (b >= 1e12 ? fmt.num(b / 1e12, 2) + ' TB' : b >= 1e9 ? fmt.num(b / 1e9, 2) + ' GB' : b >= 1e6 ? fmt.num(b / 1e6, 1) + ' MB' : fmt.int(b) + ' B');
export const tiempoTxt = s => (s >= 3600 ? `${fmt.num(s / 3600, 1)} h` : s >= 60 ? `${fmt.int(Math.floor(s / 60))} min ${fmt.int(Math.round(s % 60))} s` : `${fmt.num(s, 1)} s`);
const areaMm = () => [m1().area.w, m1().area.h];
const FAMS = ['high-volume', 'benchtop', 'low-cost', 'motorized'], PRED_CORRECT = 0;

/** Entrada del perfil a partir de los controles (misma regla que el controlador), para mostrar el error exacto si un valor no es válido */
export const entradaDesdeControles = () => { const m = m1(); return { family: m.family, objective: m.objective, scanMode: m.scanMode, zPlanes: m.zPlanes, zStepUm: m.zStepUm, focusPoints: m.focusPoints, compression: { kind: m.compression }, ...(perfil().mppSource === 'user' ? { mpp: perfil().mpp } : {}) }; };

/* ---------- imágenes sintéticas: recortes de la textura base de la modalidad vigente ---------- */
let cacheSrc = new Map();
export const resetCache = () => { cacheSrc = new Map(); resetGenerada(); };
function ctx2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); }
/** Recorte w×h de la textura base, tomado a 1:1 desde el centro (o escalado si se pide una escala distinta de 1). */
function recorte(w, h, escala = 1) {
  const key = `${state.modality}|${w}|${h}|${escala}`; if (cacheSrc.has(key)) return cacheSrc.get(key);
  const c = ctx2d(w, h), sw = w / escala, sh = h / escala;
  c.drawImage(baseCanvas, Math.max(0, (baseCanvas.width - sw) / 2), Math.max(0, (baseCanvas.height - sh) / 2), Math.min(sw, baseCanvas.width), Math.min(sh, baseCanvas.height), 0, 0, w, h);
  const img = c.getImageData(0, 0, w, h); cacheSrc.set(key, img); return img;
}
const pintar = (id, img) => { const cv = document.getElementById(id); if (!cv) return; if (cv.width !== img.width || cv.height !== img.height) { cv.width = img.width; cv.height = img.height; } cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0); };

/* ---------------------------------------------------------------- estructura */
function sampleHTML() {
  /* Una sola figura: los campos de ancho y alto van junto al dibujo del vidrio, que es lo que cambian */
  return `<section class="w2-card w2-wide m1-sample" id="m1-sec-sample" aria-labelledby="m1-sec-sample-h" data-apoyo="stain">
    <header class="banco-h">${tituloApoyo('m1-sec-sample', t('m1.sample.title'), 'stain')}${ayuda('m1sample', { topic: 'stain', label: t('m1.sample.title') })}</header>
    <div class="m1-sample-b">
      <p class="w2-sub">${tr(`m1.sample.${state.modality}`)}</p>
      <div class="m1-fig">
        <div class="m1-fig-ctl">${field('m1.area.w', t('m1.area.w'), 'mm', { min: 1, cls: 'xs' })}${field('m1.area.h', t('m1.area.h'), 'mm', { min: 1, cls: 'xs' })}</div>
        <canvas id="m1-slide" class="w2-canvas" width="600" height="226" role="img" aria-label="${t('m1.slide.aria')}"></canvas>
      </div>
      <div class="w2-warn" id="m1-area-warn" hidden>${t('m1.area.warn')}</div>
      <div class="w2-sub">${prov('image')} ${t('m1.slide.note')}</div>
    </div></section>`;
}

function scanHTML() {
  const controls = `<h4>${t('m1.ctl.title')}</h4>
    ${grupo(t('m1.ctl.family'), { key: 'm1fam', topic: 'types' }, segBtns('m1.family', FAMS.map(f => [f, t(`m1.fam.${f}`)])).replace('class="seg-sm"', 'class="seg-sm seg2"') + '<figure id="m1-famfig" class="fam-fig"></figure>', 'w2-grp-col')}
    <div class="m1-pair">${grupo(t('m1.ctl.objective'), null, segBtns('m1.objective', [[20, '20×'], [40, '40×']], true), 'w2-grp-col')}${grupo(t('m1.ctl.mode'), null, segBtns('m1.scanMode', [['area', t('m1.mode.area')], ['line', t('m1.mode.line')]]), 'w2-grp-col')}</div>
    <div class="w2-row w2-row-s">${field('m1.zPlanes', t('m1.ctl.zPlanes'), '', { step: 1, min: 1, cls: 'xs', help: { key: 'm1z', topic: 'zdepth' } })}${field('m1.zStepUm', t('m1.ctl.zStep'), 'µm', { min: 0.01, cls: 'xs', help: { key: 'm1zstep', topic: 'zdepth' } })}${field('m1.focusPoints', t('m1.ctl.focus'), '', { step: 1, min: 0, cls: 'xs', help: { key: 'm1focus', topic: 'zdepth' } })}</div>
    <div class="w2-row w2-row-s m1-mpp">${field('scannerProfile.mpp.x', t('m1.ctl.mppX'), 'µm/px', { min: 0.001, cls: 'xs' })}${field('scannerProfile.mpp.y', t('m1.ctl.mppY'), 'µm/px', { min: 0.001, cls: 'xs' })}</div>
    <button type="button" class="btn btn-sm m1-mpp-reset" data-action="m1-reset-mpp">${t('m1.ctl.mppReset')}</button>
    <div class="w2-info" id="m1-mpp-note"></div>
    ${errBox('m1-err-ctl')}`;
  const lista = PASOS.map((id, i) => `<li><button type="button" class="m1-step" id="m1-st-${id}" data-set="m1.progress" data-value="${UMBRAL[i]}" data-num="1"><span class="n">${i + 1}</span><span class="l" title="${t(`m1.step.${id}.t`)}">${t(`m1.step.${id}.s`)}</span></button></li>`).join('');
  const sim = `<label class="w2-field banco-prog"><span>${t('m1.ctl.progress')} <b data-valfor="m1.progress"></b> <span class="m1-now" id="m1-step-now"></span></span><input type="range" min="0" max="1" step="0.01" data-slider="m1.progress" data-scale="1" aria-label="${t('m1.ctl.progress')}"></label>
    <ol class="m1-steps" aria-label="${t('m1.scan.title')}">${lista}</ol>
    <div class="m1-simrow">
      <div class="m1-figstep" id="m1-fig"></div>
      <figure class="m1-gen"><canvas id="m1-gen" class="w2-canvas" data-fit width="360" height="360" role="img" aria-label="${t('m1.gen.aria')}"></canvas><figcaption id="m1-gen-cap"></figcaption></figure>
      <p class="m1-figcap" id="m1-fig-cap" aria-live="polite"></p>
    </div>`;
  const live = cifras([{ id: 'm1-k-mpp', label: t('m1.k.mpp'), prov: 'sim' }, { id: 'm1-k-size', label: t('m1.k.size'), prov: 'exact' }, { id: 'm1-k-time', label: t('m1.k.time'), prov: 'sim' }], t('m1.k.note'));
  return banco({ id: 'm1-sec-scan', title: t('m1.scan.title'), topic: 'types', help: 'm1scan', layout: 'side', cls: 'w2-wide', predict: predice({ id: 'scanner', path: 'm1.pred' }), controls, sim, live });
}

function outHTML() {
  return card('m1-sec-out', t('m1.out.title'), `
    <p class="w2-sub">${tr('m1.out.sub')}</p>
    <div id="m1-out"></div>
    <div class="w2-warn">${t('m1.out.warn')}</div>
    <div class="w2-sub">${prov('exact')} ${t('m1.prov.exact')} ${prov('sim')} ${t('m1.prov.sim')}</div>`, '', 'w2-wide');
}

const ARTEFACTOS = ['seams', 'banding', 'strips', 'cast'];
function artHTML() {
  /* Un artefacto, una figura: cada tarjeta lleva su recorte (limpio o con el artefacto), el interruptor que lo activa, una frase y su medida */
  const tarjeta = k => `<article class="m1-art-card"><canvas id="m1-art-${k}" class="w2-canvas" width="216" height="144" role="img" aria-label="${t(`m1.art.aria.${k}`)}"></canvas>
    <div class="m1-art-b">${tog(`m1.${k}`, t(`m1.art.${k}`), '')}<p class="w2-sub">${t(`m1.art.${k}.s`)}</p><div class="m1-art-m" id="m1-art-${k}-out"></div></div></article>`;
  const z = `<article class="m1-art-card m1-art-z"><canvas id="m1-z" class="w2-canvas" width="480" height="300" role="img" aria-label="${t('m1.z.aria')}"></canvas>
    <div class="m1-art-b"><h4>${t('m1.z.title')} ${ayuda('m1depth', { topic: 'zdepth', label: t('m1.z.title') })}</h4><p class="w2-sub">${tr('m1.z.sub')}</p>
      <label class="w2-field banco-prog m1-q"><span class="w2-fl"><span class="w2-gl">${t('m1.z.reliefCtl')} <b data-valfor="m1.relief"></b> µm</span></span><input type="range" min="2" max="12" step="0.5" data-slider="m1.relief" data-scale="1" aria-label="${t('m1.z.reliefCtl')}"></label>
      <ul class="m1-z-leg"><li class="ok">${t('m1.z.leg.ok')}</li><li class="no">${t('m1.z.leg.no')}</li><li class="pl">${t('m1.z.leg.pl')}</li></ul>
      <div id="m1-z-out"></div><button type="button" class="btn btn-sm" data-action="m1-goto-ctl">${t('m1.z.goto')}</button></div></article>`;
  return `<section class="w2-card w2-wide m1-art" id="m1-sec-art" aria-labelledby="m1-sec-art-h" data-apoyo="art">
    <header class="banco-h">${tituloApoyo('m1-sec-art', t('m1.art.title'), 'art')}${ayuda('m1art', { topic: 'art', label: t('m1.art.title') })}</header>
    <div class="m1-art-body"><p class="w2-sub">${t('m1.art.sub')}</p>
      <div class="m1-arts">${ARTEFACTOS.map(tarjeta).join('')}${z}</div>
      <div class="w2-sub">${prov('image')} ${t('m1.prov.art')} ${prov('sim')} ${t('m1.prov.artSim')}</div></div></section>`;
}

/** Dibujo de una familia con su pie. Los campos salen de los valores por defecto de la familia. */
function famFig(f, cap = '') {
  const d = S.FAMILIA_DEFECTOS[f], nom = t(`m1.fam.${f}`);
  return `${familiaSVG(f, d.frame, d.overlap, { aria: t('m1.famfig.aria', { fam: nom, w: nI(d.frame.w), h: nI(d.frame.h), pct: fmt.pct(d.overlap, 0) }) })}${cap ? `<figcaption>${cap}</figcaption>` : ''}`;
}
function liveFam() {
  const el = document.getElementById('m1-famfig'); if (!el) return;
  const k = `${m1().family}|${t('m1.famfig.capShort')}`; if (el.dataset.k !== k) { el.innerHTML = famFig(m1().family, t('m1.famfig.capShort')); el.dataset.k = k; }
}

/** Cuerpo del tema "Familias de escáner" del Apoyo: antes era una tabla en el Taller. Una ficha por familia, con la vigente marcada. */
export function typesBody() {
  const fichas = FAMS.map(f => { const d = S.FAMILIA_DEFECTOS[f]; return `<section class="fam-ficha${f === m1().family ? ' hl' : ''}"><h4>${t(`m1.fam.${f}`)}${f === m1().family ? ` <span class="pill">${t('m1.types.current')}</span>` : ''}</h4><p class="w2-sub">${t(`m1.fam.${f}.desc`)}</p>
    <figure class="fam-fig">${famFig(f)}</figure>${kv([[t('m1.types.frame'), `${nI(d.frame.w)} × ${nI(d.frame.h)}`], [t('m1.types.overlap'), fmt.pct(d.overlap, 0)], [t('m1.types.msField'), nI(d.msField)], [t('m1.types.lps'), nI(d.linesPerSecond)], [t('m1.types.color'), `${fmt.num(d.color.sat, 2)} / ${fmt.num(d.color.gamma, 2)}`]])}</section>`; }).join('');
  return `<p class="w2-sub">${tr('m1.types.sub')}</p><p class="w2-sub">${t('m1.famfig.cap')}</p>${fichas}<div class="w2-warn">${t('m1.types.warn')}</div><div class="w2-sub">${prov('sim')} ${t('m1.prov.types')}</div>`;
}

function failHTML() {
  return card('m1-sec-fail', t('m1.fail.title'), `
    <p class="w2-sub">${tr('m1.fail.sub')}</p>
    <div class="m1-failgrid">
      <div class="m1-pair"><figure><canvas id="m1-fail-a" class="w2-canvas px" width="448" height="448" role="img" aria-label="${t('m1.fail.ariaA')}"></canvas><figcaption id="m1-fail-capA"></figcaption></figure>
        <figure><canvas id="m1-fail-b" class="w2-canvas px" width="448" height="448" role="img" aria-label="${t('m1.fail.ariaB')}"></canvas><figcaption id="m1-fail-capB"></figcaption></figure></div>
      <div id="m1-fail-out"></div>
    </div>
    <div class="w2-sub">${prov('image')} ${t('m1.prov.fail')} ${prov('exact')} ${t('m1.prov.failExact')}</div>`, '', 'w2-wide m1-fail');
}

function profileHTML() {
  /* Bloque avanzado, plegado: el texto crudo no se ve por defecto */
  return section('m1-sec-profile', t('m1.profile.title'), `
    <p class="w2-sub">${tr('m1.profile.sub')}</p>
    <div class="w2-row"><button type="button" class="btn btn-sm" data-action="m1-profile-export">${t('m1.profile.export')}</button><button type="button" class="btn btn-sm" data-action="m1-profile-copy">${t('m1.profile.copy')}</button><button type="button" class="btn btn-sm" data-action="m1-profile-import">${t('m1.profile.import')}</button><span class="w2-sub" id="m1-profile-msg" role="status"></span></div>
    <textarea id="m1-profile-json" class="w2-area" rows="10" spellcheck="false" aria-label="${t('m1.profile.aria')}"></textarea>
    ${errBox('m1-err-json')}`);
}

export const profileBuf = { text: '' };
const codeSnippet = () => {
  const p = perfil(), mpp = p.mpp, a = m1().area, z = p.zPlanes;
  return `# ${t('m1.code.c.area')}
area_mm = (${a.w}, ${a.h})
mpp = (${fmt.code(mpp.x)}, ${fmt.code(mpp.y)})        # ${t('m1.code.c.mpp')}
px_x = ceil(area_mm[0] * 1000 / mpp[0])
px_y = ceil(area_mm[1] * 1000 / mpp[1])
z_planes = ${z}
bytes_raw = px_x * px_y * 3 * z_planes   # ${t('m1.code.c.raw')}
print(px_x, px_y, bytes_raw / 1e9, "GB")`;
};
const codeHTML = () => codigoModulo({ id: 'm1-sec-code', path: 'm1.snippet', context: tr('m1.code.sub'), snippets: [{ id: 'py', tab: 'Python', note: t('m1.code.note'), code: codeSnippet() }], extra: `<div class="w2-sub">${prov('exact')} ${t('m1.code.prov')}</div>` });
export const workHTML = () => `<div class="w2-grid">${sampleHTML()}${scanHTML()}${compresionHTML()}${outHTML()}${artHTML()}${failHTML()}</div>${profileHTML()}${codeHTML()}`;

/* ---------------------------------------------------------------- actualización de valores */
function liveSample() {
  const a = m1().area, c = document.getElementById('m1-slide'); if (!c) return;
  const warn = document.getElementById('m1-area-warn'); if (warn) warn.hidden = !(a.w > 48 || a.h > 22);
  const g = c.getContext('2d'), px = 8, W = c.width, H = c.height, HV = 200; g.clearRect(0, 0, W, H);
  g.fillStyle = '#EEF2F6'; g.strokeStyle = '#94A3B8'; g.lineWidth = 1; g.fillRect(0.5, 0.5, W - 1, HV - 1); g.strokeRect(0.5, 0.5, W - 1, HV - 1);
  g.fillStyle = '#E2E8F0'; g.fillRect(8, 12, 88, HV - 24); g.fillStyle = '#475569'; g.font = '13px sans-serif'; g.fillText(t('m1.slide.label'), 14, 34);
  const tw = Math.min(a.w, 48) * px, th = Math.min(a.h, 22) * px, x0 = 112, y0 = (HV - th) / 2;
  g.drawImage(baseCanvas, 0, 0, baseCanvas.width, baseCanvas.height, x0, y0, tw, th);
  g.strokeStyle = '#4C3A7A'; g.setLineDash([4, 3]); g.strokeRect(x0 - 0.5, y0 - 0.5, tw + 1, th + 1); g.setLineDash([]);
  g.fillStyle = '#334155'; g.font = '13px sans-serif'; g.fillText(`${fmt.num(a.w, 1)} × ${fmt.num(a.h, 1)} mm`, x0, HV + 19); // rótulo en su propia franja, bajo el vidrio: no toca el borde discontinuo
}

function liveScan(c, p) {
  const fig = document.getElementById('m1-fig'); if (!fig) return;
  const prog = m1().progress, { i, id, local } = pasoDe(prog);
  const cfg = { objective: p.objective, modo: c.modo, frame: p.frame, focusPoints: p.focusPoints, overlap: p.overlap, nx: c.nx, ny: c.ny, color: p.color };
  const svg = figuraSVG(id, local, cfg);
  if (fig.dataset.k !== svg) { fig.innerHTML = svg; fig.dataset.k = svg; }
  const cap = `<b>${t('m1.step.of', { n: i + 1, total: PASOS.length })}. ${t(`m1.step.${id}.t`)}.</b> ${tr(`m1.step.${id}.d`)}`;
  const capEl = document.getElementById('m1-fig-cap'); if (capEl && capEl.dataset.k !== cap) { capEl.innerHTML = cap; capEl.dataset.k = cap; }
  setText('m1-step-now', `· ${t('m1.step.of', { n: i + 1, total: PASOS.length })}`);
  PASOS.forEach((pid, k) => { const b = document.getElementById(`m1-st-${pid}`); if (b) { b.classList.toggle('cur', k === i); if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); } });
  const a = m1().area, cv = document.getElementById('m1-gen');
  const r = dibujarGenerada(cv, { progress: prog, nx: c.nx, ny: c.ny, modo: c.modo, overlap: p.overlap, color: p.color, aspecto: a.w / a.h, fuente: baseCanvas, clave: `${state.modality}|${(a.w / a.h).toFixed(3)}` });
  const txt = prog < UMBRAL[3] ? t('m1.gen.wait') : r.cp < 1 ? t('m1.gen.capt', { done: nI(Math.floor(r.cp * c.campos)), n: nI(c.campos) }) : r.sp < 1 ? t('m1.gen.stitch', { pct: fmt.pct(r.sp, 0) }) : r.cc < 1 ? t('m1.gen.color') : t('m1.gen.done', { x: nI(c.imagenPx.x), y: nI(c.imagenPx.y) });
  setText('m1-gen-cap', txt);
}

function liveOut() {
  let o = null, c = null, err = null;
  try { o = S.salidasEscaneo(entradaDesdeControles(), areaMm()); c = S.camposDelEscaneo(perfil(), areaMm()); } catch (e) { err = e; }
  showErr('m1-err-ctl', err);
  const mppNote = document.getElementById('m1-mpp-note');
  if (mppNote) { const n = t(perfil().mppSource === 'user' ? 'm1.ctl.mppUser' : 'm1.ctl.mppDefault', { obj: perfil().objective }); if (mppNote.textContent !== n) mppNote.textContent = n; }
  if (!o) { put('m1-out', `<div class="w2-err" role="status">${t('m1.out.none')}</div>`); return null; }
  /* El tamaño comprimido usa la razón medida en el recorte (PNG o JPEG con la calidad vigente); sin medida, la razón ilustrativa del motor */
  const rm = razonMedida(m1().compression), p = perfil(), ex = o.exacto, si = o.simulado, bComp = rm ? Math.ceil(ex.bytesSinComprimir / rm) : si.bytesComprimidos, mppT = `${nA(p.mpp.x)}${p.mpp.x === p.mpp.y ? '' : ' × ' + nA(p.mpp.y)} µm/px`;
  const rows = [
    [t('m1.out.mpp'), pv(mppT, 'sim'), t(p.mppSource === 'user' ? 'm1.out.mppUser' : 'm1.out.mppDefault')],
    [t('m1.out.imagePx'), pv(`${nI(ex.imagenPx.x)} × ${nI(ex.imagenPx.y)} px`, 'exact'), `${fmt.num(ex.imagenPx.x * ex.imagenPx.y / 1e9, 2)} Gpx`],
    [t('m1.out.fields'), pv(nI(ex.campos), 'exact'), ex.modo === 'line' ? t('m1.out.fieldsLine', { n: nI(ex.franjas), lines: nI(ex.imagenPx.y) }) : t('m1.out.fieldsArea', { nx: nI(ex.nx), ny: nI(ex.ny) })],
    [t('m1.out.fov'), pv(`${fmt.num(ex.campoUm.x, 0)} × ${fmt.num(ex.campoUm.y, 0)} µm`, 'exact'), t('m1.out.fovNote', { w: nI(p.frame.w), h: nI(p.frame.h) })],
    [t('m1.out.mosaic'), pv(`${nI(ex.mosaicoPx.x)} × ${nI(ex.mosaicoPx.y)} px`, 'exact'), t('m1.out.mosaicNote')],
    [t('m1.out.zdepth'), pv(`${fmt.num(ex.profundidadZUm, 2)} µm`, 'exact'), t('m1.out.zNote', { n: ex.planosZ })],
    [t('m1.out.raw'), pv(bytesTxt(ex.bytesSinComprimir), 'exact'), t('m1.out.rawNote')],
    [t('m1.out.time'), pv(tiempoTxt(si.segundos), 'sim'), t('m1.out.timeNote')],
    /* Sin compresión no hay razón que mostrar: el archivo ocupa lo mismo que la imagen sin comprimir (v2.0b2.2) */
    m1().compression === 'none'
      ? [t('m1.out.compNone'), pv(bytesTxt(ex.bytesSinComprimir), 'exact'), t('m1.out.compNoneNote')]
      : [t('m1.out.comp'), pv(bytesTxt(bComp), 'sim'), rm ? t('m1.out.compMeas', { r: fmt.num(rm, 1) }) : t('m1.out.compNote', { r: fmt.num(si.razonCompresion, 0) })]
  ];
  put('m1-out', table([t('m1.out.magnitude'), t('m1.out.value'), t('m1.out.detail')], rows, 'out'));
  return { o, c };
}

/** Corte transversal del tejido: la superficie ondulada (relieve), los planos Z como franjas horizontales (su grosor es la profundidad de campo) y, sobre la
 * superficie, en verde lo que cae dentro de un plano (nítido) y en carmesí lo que cae entre planos (desenfocado). Mismos números que el desenfoque del módulo. */
function liveZ() {
  const cv = document.getElementById('m1-z'); if (!cv) return;
  const p = perfil(), R = m1().relief, cb = SIM.cubrimiento(p, R), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const L = 56, Rm = 14, T = 14, B = 34, pw = W - L - Rm, ph = H - T - B, [z0, z1] = cb.ventana, Y = z => T + ph * (z - z0) / (z1 - z0);
  const sup = x => R * Math.min(1, Math.max(0, 0.5 + 0.5 * (0.6 * Math.sin(x / 34) + 0.4 * Math.sin(x / 12 + 1))));
  const dentro = z => cb.bandas.some(b => z >= b.lo && z <= b.hi);
  g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(L, T, pw, ph); g.strokeStyle = '#CBD5E1'; g.lineWidth = 1; g.strokeRect(L + 0.5, T + 0.5, pw - 1, ph - 1);
  // tejido: la masa bajo la superficie
  g.fillStyle = '#FBE7EE'; g.beginPath(); g.moveTo(L, Y(z1)); for (let x = 0; x <= pw; x += 3) g.lineTo(L + x, Y(sup(x))); g.lineTo(L + pw, Y(z1)); g.closePath(); g.fill();
  // planos Z: franjas con su profundidad de campo
  g.save(); g.beginPath(); g.rect(L, T, pw, ph); g.clip();
  if (cb.bandas.length <= 40) {
    for (const b of cb.bandas) { g.fillStyle = 'rgba(15,118,110,.20)'; g.fillRect(L, Y(b.lo), pw, Math.max(2, Y(b.hi) - Y(b.lo))); g.strokeStyle = '#0F766E'; g.lineWidth = 1; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(L, Y((b.lo + b.hi) / 2)); g.lineTo(L + pw, Y((b.lo + b.hi) / 2)); g.stroke(); g.setLineDash([]); }
  } else for (const u of cb.union) { g.fillStyle = 'rgba(15,118,110,.20)'; g.fillRect(L, Y(u.lo), pw, Math.max(2, Y(u.hi) - Y(u.lo))); }
  g.restore();
  // guías del relieve (0 y R)
  g.strokeStyle = '#94A3B8'; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); for (const z of [0, R]) { g.moveTo(L, Y(z)); g.lineTo(L + pw, Y(z)); } g.stroke(); g.setLineDash([]);
  // superficie: verde dentro de un plano, carmesí entre planos
  g.lineWidth = 3.4; g.lineCap = 'round';
  for (let x = 0; x < pw; x += 2) { const z = sup(x + 1); g.strokeStyle = dentro(z) ? '#0F766E' : '#BE123C'; g.beginPath(); g.moveTo(L + x, Y(sup(x))); g.lineTo(L + x + 2, Y(sup(x + 2))); g.stroke(); }
  g.lineCap = 'butt';
  // rótulos
  g.font = '11px Inter, system-ui, sans-serif'; g.fillStyle = '#475569'; g.textBaseline = 'middle'; g.textAlign = 'right';
  g.fillText('0', L - 6, Y(0)); g.fillText(`${fmt.num(R, 1)} µm`, L - 6, Y(R));
  g.save(); g.translate(12, T + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(t('m1.z.axisY'), 0, 0); g.restore();
  g.textAlign = 'center'; g.fillText(t('m1.z.axisX'), L + pw / 2, H - 10);
  const vis = cb.bandas.filter(b => b.hi >= 0 && b.lo <= R);
  if (cb.bandas.length <= 8) { g.textAlign = 'right'; g.fillStyle = '#0F766E'; for (const b of cb.bandas) g.fillText(`Z${b.i + 1}`, L + pw - 5, Y(b.hi) - 7); }
  if (vis.length >= 2 && p.zStepUm > 0.3) {   // separación entre los dos primeros planos visibles
    const a = (vis[0].lo + vis[0].hi) / 2, b = (vis[1].lo + vis[1].hi) / 2, x = L + 46;
    g.strokeStyle = '#4C3A7A'; g.fillStyle = '#4C3A7A'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, Y(a)); g.lineTo(x, Y(b)); g.moveTo(x - 4, Y(a)); g.lineTo(x + 4, Y(a)); g.moveTo(x - 4, Y(b)); g.lineTo(x + 4, Y(b)); g.stroke();
    g.textAlign = 'left'; g.fillText(t('m1.z.sep', { s: fmt.num(p.zStepUm, 2) }), x + 7, Y((a + b) / 2));
  }
  const d = SIM.parametrosDesenfoque(p, R);
  put('m1-z-out', kv([[t('m1.z.span'), pv(`${fmt.num(S.profundidadZ(p.zPlanes, p.zStepUm), 2)} µm`, 'exact')], [t('m1.z.dof'), pv(`${fmt.num(SIM.DOF_UM, 1)} µm`, 'sim')], [t('m1.z.uncov'), pv(fmt.pct(d.severidad, 0), 'sim')]])
    + `<p class="w2-sub m1-z-note">${t(d.severidad > 0 ? 'm1.z.gapNote' : 'm1.z.okNote')}</p>`);
}

function liveArt() {
  if (!document.getElementById('m1-art-seams')) return;
  const p = perfil(), W = 216, rej = SIM.rejillaVista(p, W, 4, 3), src = recorte(rej.W, rej.H), R = m1().relief;
  for (const k of ARTEFACTOS) {
    const cv = document.getElementById(`m1-art-${k}`); if (!cv) continue;
    const on = !!m1()[k], banderas = { seams: false, banding: false, strips: false, cast: false, [k]: on };
    /* Si los planos ya cubren todo el relieve, el interruptor no tendría nada que mostrar: se enseña qué pasaría con un solo plano y se dice */
    const hip = k === 'strips' && on && SIM.parametrosDesenfoque(p, R).radio < 1, pp = hip ? { ...p, zPlanes: 1 } : p;
    const res = SIM.procesarArtefactos(src, pp, banderas, rej, SIM.SEMILLA, R);
    if (cv.width !== res.width || cv.height !== res.height) { cv.width = res.width; cv.height = res.height; }
    pintar(`m1-art-${k}`, res);
    const g = cv.getContext('2d'); g.lineWidth = 1; g.strokeStyle = 'rgba(15,118,110,.5)';
    for (const rc of rej.rects) g.strokeRect(rc.x + 0.5, rc.y + 0.5, rc.w - 1, rc.h - 1);
    if (k === 'strips') { g.strokeStyle = '#BE123C'; g.lineWidth = 2; for (const i of res.afectados) { const rc = rej.rects[i]; g.strokeRect(rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2); } }
    let out = `<span class="w2-sub">${t('m1.art.off')}</span>`;
    if (on) {
      if (k === 'strips') {
        const buena = rej.rects.findIndex((_, i) => !res.afectados.includes(i)), mala = res.afectados[0];
        out = `${hip ? `<span class="w2-sub">${t('m1.art.oofHypo')}</span><br>` : ''}${pv(`${nI(res.afectados.length)} / ${nI(rej.rects.length)}`, 'sim')} ${t('m1.art.oof')}`;
        if (mala !== undefined && buena >= 0) out += `<br>${t('m1.art.lap')}: ${pv(`${nI(SIM.varianzaLaplaciano(res, rej.rects[buena]))} → ${nI(SIM.varianzaLaplaciano(res, rej.rects[mala]))}`, 'image')}`;
        else out += `<br>${t('m1.art.oofNone')}`;
      } else if (k === 'cast') { const a = SIM.mediaRGB(src), b = SIM.mediaRGB(res); out = `${t('m1.art.castVal')}: ${pv(`Δ RGB = ${nI(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))}`, 'image')}`; }
      else if (k === 'seams') out = `${pv(t('m1.art.seamsVal', { n: nI(rej.rects.length) }), 'sim')}`;
      else out = `${pv(t(rej.linea ? 'm1.art.bandCols' : 'm1.art.bandRows'), 'sim')}`;
    }
    put(`m1-art-${k}-out`, out);
  }
}

/** Marca común de las dos imágenes del caso de fallo: el recuadro de 224 px (el que recibe un modelo) y la regla de 10 µm, a la misma escala física */
function marcar(cv, lado, mppUm, mppA) {
  const g = cv.getContext('2d'), N = cv.width, l = Math.min(lado, N - 3), x = (N - l) / 2, y = (N - l) / 2;
  g.font = '600 20px sans-serif'; g.lineWidth = 3; g.strokeStyle = '#D97706'; g.strokeRect(x, y, l, l);
  const txt = t('m1.fail.box', { px: 224, um: fmt.num(224 * mppUm, 0) }), w = g.measureText(txt).width;
  g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(x + 6, y + 6, w + 12, 28); g.fillStyle = '#7C4A03'; g.fillText(txt, x + 12, y + 27);
  const reg = 10 / mppA, bx = 14, by = N - 22;   // un píxel del lienzo es un píxel de A: 10 µm miden lo mismo en las dos imágenes
  g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(bx - 6, by - 26, reg + 56, 40);
  g.fillStyle = '#0F172A'; g.fillRect(bx, by, reg, 5); g.fillRect(bx, by - 6, 2, 17); g.fillRect(bx + reg - 2, by - 6, 2, 17);
  g.font = '600 18px sans-serif'; g.fillText(t('m1.fail.ruler'), bx + reg + 8, by + 6);
}
function liveFail() {
  const A = S.crearPerfil({ family: 'high-volume', objective: 40 }), B = S.crearPerfil({ family: 'low-cost', objective: 20 });
  const N = 448, escalaB = A.mpp.x / B.mpp.x, src = recorte(N, N);
  const imgA = { data: new Uint8ClampedArray(src.data), width: N, height: N }; SIM.aplicarColor(imgA.data, A.color);
  const tmp = ctx2d(N, N); tmp.putImageData(src, 0, 0);
  const cs = ctx2d(Math.max(1, Math.round(N * escalaB)), Math.max(1, Math.round(N * escalaB))); cs.imageSmoothingEnabled = true; cs.drawImage(tmp.canvas, 0, 0, cs.canvas.width, cs.canvas.height);
  const up = ctx2d(N, N); up.imageSmoothingEnabled = false; up.drawImage(cs.canvas, 0, 0, N, N);
  const imgB = up.getImageData(0, 0, N, N); SIM.aplicarColor(imgB.data, B.color);
  pintar('m1-fail-a', imgA); pintar('m1-fail-b', imgB);
  marcar(document.getElementById('m1-fail-a'), 224, A.mpp.x, A.mpp.x); marcar(document.getElementById('m1-fail-b'), 224 * B.mpp.x / A.mpp.x, B.mpp.x, A.mpp.x);
  const capA = document.getElementById('m1-fail-capA'), capB = document.getElementById('m1-fail-capB');
  const txtA = t('m1.fail.capA', { mpp: nA(A.mpp.x) }), txtB = t('m1.fail.capB', { mpp: nA(B.mpp.x) });
  if (capA && capA.textContent !== txtA) capA.textContent = txtA; if (capB && capB.textContent !== txtB) capB.textContent = txtB;
  const nuc = 9, pa = pixelesNucleo(nuc, A.mpp), pb = pixelesNucleo(nuc, B.mpp), ma = SIM.mediaRGB(imgA), mb = SIM.mediaRGB(imgB);
  const rows = [
    [t('m1.fail.nuc', { d: nuc }), pv(`${fmt.num(pa.x, 1)} px`, 'exact'), pv(`${fmt.num(pb.x, 1)} px`, 'exact')],
    [t('m1.fail.patch'), pv(`${fmt.num(224 * A.mpp.x, 0)} µm`, 'exact'), pv(`${fmt.num(224 * B.mpp.x, 0)} µm`, 'exact')],
    [t('m1.fail.mean'), pv(ma.map(nI).join(', '), 'image'), pv(mb.map(nI).join(', '), 'image')],
    [t('m1.fail.delta'), pv(`Δ RGB = ${nI(Math.hypot(ma[0] - mb[0], ma[1] - mb[1], ma[2] - mb[2]))}`, 'image'), '']
  ];
  put('m1-fail-out', `${table(['', t('m1.fail.colA'), t('m1.fail.colB')], rows, 'fail')}<div class="w2-warn">${t('m1.fail.warn')}</div>`);
}

/** Cifras en vivo (franja del banco), predicción y fragmento de código */
const bytesCorto = b => (b >= 1e12 ? `${fmt.auto(Math.round(b / 1e10) / 100)} TB` : b >= 1e9 ? `${fmt.auto(Math.round(b / 1e7) / 100)} GB` : `${fmt.auto(Math.round(b / 1e4) / 100)} MB`);
function liveCifras() {
  prediceLive('scanner', state.m1.pred, PRED_CORRECT);
  let o = null; try { o = S.salidasEscaneo(entradaDesdeControles(), areaMm()); } catch (e) { o = null; }
  const p = perfil();
  setText('m1-k-mpp', `${nA(p.mpp.x)}${p.mpp.x === p.mpp.y ? '' : ' × ' + nA(p.mpp.y)} µm/px`);
  setText('m1-k-size', o ? bytesCorto(o.exacto.bytesSinComprimir) : '-');
  setText('m1-k-time', o ? tiempoTxt(o.simulado.segundos) : '-');
  codigoActualiza('m1-sec-code', 'py', { code: codeSnippet() });
}

enMedida(() => { if (document.getElementById('m1-out')) liveOut(); });

export function workLive() {
  liveSample();
  liveCifras();
  const r = liveOut();
  if (r) { const p = perfil(); liveScan({ ...r.c, perfilW: p.frame.w, perfilH: p.frame.h }, p); }
  compresionLive(recorte(CROP.w, CROP.h), r ? r.o : null);
  liveFam(); liveArt(); liveZ(); liveFail();
}

export function workAfterRender() {
  const ta = document.getElementById('m1-profile-json');
  if (ta) { ta.value = profileBuf.text; ta.addEventListener('input', () => { profileBuf.text = ta.value; }); }
}
