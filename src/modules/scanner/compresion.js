/* M1 · Compresión visible. Un recorte de la imagen sintética (a 1:1, ampliado sin suavizar) guardado de dos maneras: sin pérdida (PNG) y con pérdida
 * (JPEG con la calidad que elige quien aprende). Los bytes y los píxeles que se ven son reales: los calcula el navegador con `canvas.toBlob`
 * sobre ese recorte sintético (procedencia "imagen"). Dependen del códec de cada navegador y no se comparan entre navegadores.
 * El tamaño de la lámina completa sigue siendo un cálculo (exacto sin comprimir, simulado con compresión). */
import { state } from '../../engine/state.js';
import { t, fmt } from '../../i18n/index.js';
import { pv } from '../../ui/provenance.js';
import { grupo, segBtns } from '../../ui/work2d.js';
import { banco, cifras } from '../../ui/banco.js';
import { setText } from '../../ui/dom.js';
import { FMT } from '../../ui/widgets.js';

FMT['m1.jpegQ'] = v => String(Math.round(v));
export const CROP = { w: 72, h: 48 };
const cache = new Map();
let ticket = 0;
const nI = v => fmt.int(Math.round(v));

/** Cuerpo del banco: control de compresión con su calidad, tres recuadros del mismo recorte y la franja con el tamaño de la lámina */
export function compresionHTML() {
  const panel = (k, extra = '') => `<figure class="m1-cp" id="m1-cp-${k}"><div class="m1-cp-h"><b id="m1-cp-${k}-t"></b><span class="m1-cp-sel" id="m1-cp-${k}-sel"></span></div>
    <canvas id="m1-cp-${k}-c" class="w2-canvas px" width="${CROP.w}" height="${CROP.h}" role="img" aria-label="${t(`m1.comp.aria.${k}`)}"></canvas>
    <figcaption id="m1-cp-${k}-i">${extra}</figcaption></figure>`;
  const controls = `<p class="w2-sub">${t('m1.comp.sub')}</p>
    ${grupo(t('m1.ctl.compression'), { key: 'm1comp', topic: 'compression' }, segBtns('m1.compression', [['none', t('m1.comp.none')], ['lossless', t('m1.comp.lossless')], ['lossy', t('m1.comp.lossy')]]), 'w2-grp-col')}
    <label class="w2-field banco-prog m1-q"><span class="w2-fl"><span class="w2-gl">${t('m1.comp.q')} <b data-valfor="m1.jpegQ"></b></span></span><input type="range" min="5" max="95" step="5" data-slider="m1.jpegQ" data-scale="1" aria-label="${t('m1.comp.q')}"></label>`;
  const sim = `<div class="m1-cps" id="m1-cps">${panel('orig')}${panel('png')}${panel('jpg')}</div>`;
  const live = cifras([{ id: 'm1c-k-raw', label: t('m1.k.cRaw'), prov: 'exact' }, { id: 'm1c-k-size', label: t('m1.k.cSize'), prov: 'sim' }, { id: 'm1c-k-ratio', label: t('m1.k.cRatio'), prov: 'sim' }], t('m1.comp.note'));
  return banco({ id: 'm1-sec-comp', title: t('m1.comp.title'), topic: 'compression', help: 'm1comp', layout: 'side', cls: 'w2-wide', controls, sim, live });
}

const dibujar = (id, img) => { const cv = document.getElementById(id); if (cv && img) cv.getContext('2d').putImageData(img, 0, 0); };
const bytesTxt = b => `${nI(b)} B`;

/** Recomprime el recorte con el códec del navegador (PNG sin pérdida y JPEG con calidad q) y compara píxeles con el original */
async function recomprimir(src, q) {
  const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; cv.getContext('2d').putImageData(src, 0, 0);
  const blob = (tipo, cal) => new Promise(res => cv.toBlob(res, tipo, cal));
  const leer = async b => { const bmp = await createImageBitmap(b), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, src.width, src.height); };
  const comparar = img => { let n = 0, err = 0; for (let i = 0; i < src.data.length; i += 4) { let d = 0; for (let k = 0; k < 3; k++) { const e = Math.abs(src.data[i + k] - img.data[i + k]); d += e; err += e; } if (d) n++; } return { distintos: n, errorMedio: err / (src.width * src.height * 3) }; };
  const pb = await blob('image/png'), jb = await blob('image/jpeg', q / 100);
  if (!pb || !jb) throw new Error('toBlob');
  const pi = await leer(pb), ji = await leer(jb);
  return { png: { bytes: pb.size, img: pi, ...comparar(pi) }, jpg: { bytes: jb.size, img: ji, ...comparar(ji) } };
}

function pintarResultado(r, q) {
  const total = CROP.w * CROP.h;
  dibujar('m1-cp-png-c', r.png.img); dibujar('m1-cp-jpg-c', r.jpg.img);
  const html = (x, k) => `${pv(bytesTxt(x.bytes), 'image')}<br>${t('m1.comp.diff', { n: nI(x.distintos), total: nI(total) })}<br>${t('m1.comp.err', { e: fmt.num(x.errorMedio, 2) })}`;
  document.getElementById('m1-cp-png-i').innerHTML = html(r.png, 'png');
  document.getElementById('m1-cp-jpg-i').innerHTML = html(r.jpg, 'jpg');
  document.getElementById('m1-sec-comp').dataset.ready = `${q}`;
}

/** Actualiza el banco (se llama en cada cambio de estado). `recorte` es el ImageData del recorte 72 × 48 de la modalidad vigente. */
export function compresionLive(recorte, salidas) {
  const sec = document.getElementById('m1-sec-comp'); if (!sec) return;
  const q = state.m1.jpegQ, kind = state.m1.compression, total = CROP.w * CROP.h;
  setText('m1-cp-orig-t', t('m1.comp.orig')); setText('m1-cp-png-t', t('m1.comp.png')); setText('m1-cp-jpg-t', t('m1.comp.jpg', { q }));
  for (const [k, activo] of [['orig', kind === 'none'], ['png', kind === 'lossless'], ['jpg', kind === 'lossy']]) {
    const f = document.getElementById(`m1-cp-${k}`); if (f) f.classList.toggle('on', activo);
    setText(`m1-cp-${k}-sel`, activo ? t('m1.comp.chosen') : '');
  }
  dibujar('m1-cp-orig-c', recorte);
  document.getElementById('m1-cp-orig-i').innerHTML = `${pv(bytesTxt(total * 3), 'exact')}<br>${t('m1.comp.origNote')}`;
  if (salidas) {
    const GB = b => (b >= 1e12 ? `${fmt.num(b / 1e12, 2)} TB` : b >= 1e9 ? `${fmt.num(b / 1e9, 2)} GB` : `${fmt.num(b / 1e6, 1)} MB`);
    setText('m1c-k-raw', GB(salidas.exacto.bytesSinComprimir)); setText('m1c-k-size', GB(salidas.simulado.bytesComprimidos));
    setText('m1c-k-ratio', `${fmt.num(salidas.simulado.razonCompresion, 0)} : 1`);
  } else { setText('m1c-k-raw', '-'); setText('m1c-k-size', '-'); setText('m1c-k-ratio', '-'); }
  const key = `${state.modality}|${q}`;
  if (cache.has(key)) { pintarResultado(cache.get(key), q); return; }
  const mia = ++ticket;
  sec.dataset.ready = '';
  ['png', 'jpg'].forEach(k => { const i = document.getElementById(`m1-cp-${k}-i`); if (i) i.textContent = t('m1.comp.pending'); });
  recomprimir(recorte, q).then(r => { cache.set(key, r); if (mia === ticket) pintarResultado(r, q); })
    .catch(() => { if (mia === ticket) { ['png', 'jpg'].forEach(k => { const i = document.getElementById(`m1-cp-${k}-i`); if (i) i.textContent = t('m1.comp.fail'); }); sec.dataset.ready = 'error'; } });
}
export const resetCompresion = () => { cache.clear(); };
