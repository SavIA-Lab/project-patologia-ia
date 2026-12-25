/* M1 · Compresión visible. Un recorte de la imagen sintética guardado de dos maneras: sin pérdida (PNG) y con pérdida (JPEG con la calidad que elige
 * quien aprende). Los bytes y los píxeles que se ven son reales: los calcula el navegador con `canvas.toBlob` sobre ese recorte sintético
 * (procedencia "imagen"). Dependen del códec de cada navegador y no se comparan entre navegadores.
 * Cada recuadro lleva una lupa (el cuadro ámbar ampliado ×3, sin suavizar) para ver los bloques de 8 × 8 del JPEG.
 * Junto a la barra de calidad hay una curva con el tamaño del JPEG para todas las calidades.
 * El tamaño de la lámina completa es un cálculo: aplica a la lámina la razón medida en el recorte (exacto sin comprimir, simulado con compresión). */
import { state } from '../../engine/state.js';
import { t, fmt } from '../../i18n/index.js';
import { pv } from '../../ui/provenance.js';
import { grupo, segBtns } from '../../ui/work2d.js';
import { banco, cifras } from '../../ui/banco.js';
import { setText } from '../../ui/dom.js';
import { FMT } from '../../ui/widgets.js';

FMT['m1.jpegQ'] = v => String(Math.round(v));
export const CROP = { w: 144, h: 96 };
/** Zona del recorte que se amplía en la lupa (múltiplo de 8 para que coincida con los bloques del JPEG) */
export const LUPA = { x: 40, y: 24, w: 32, h: 24 };
const ESC = 2, ZOOM = 3, QS = Array.from({ length: 19 }, (_, i) => 5 + i * 5);
const RAW = CROP.w * CROP.h * 3;
const cache = new Map(), curvas = new Map();
let ticket = 0, ultima = null, alMedir = null;
const nI = v => fmt.int(Math.round(v));
const $ = id => document.getElementById(id);

/** Función que se llama cuando termina una medición (work.js refresca con ella la tabla de salidas) */
export const enMedida = f => { alMedir = f; };
/** Razón de compresión medida en el recorte para el tipo elegido con la calidad vigente; null si no hay medida (sin compresión o aún sin calcular) */
export function razonMedida(kind) {
  const r = cache.get(`${state.modality}|${state.m1.jpegQ}`);
  if (!r || kind === 'none' || (kind !== 'lossless' && kind !== 'lossy')) return null;
  return RAW / (kind === 'lossless' ? r.png.bytes : r.jpg.bytes);
}

/** Cuerpo del banco: control de compresión con su calidad y la curva, tres recuadros del mismo recorte y la franja con el tamaño de la lámina */
export function compresionHTML() {
  const panel = (k, extra = '') => `<figure class="m1-cp" id="m1-cp-${k}"><div class="m1-cp-h"><b id="m1-cp-${k}-t"></b><span class="m1-cp-sel" id="m1-cp-${k}-sel"></span></div>
    <canvas id="m1-cp-${k}-c" class="w2-canvas" width="${CROP.w * ESC}" height="${CROP.h * ESC}" role="img" aria-label="${t(`m1.comp.aria.${k}`)}"></canvas>
    <figcaption id="m1-cp-${k}-i">${extra}</figcaption></figure>`;
  const controls = `<p class="w2-sub">${t('m1.comp.sub')}</p>
    ${grupo(t('m1.ctl.compression'), { key: 'm1comp', topic: 'compression' }, segBtns('m1.compression', [['none', t('m1.comp.none')], ['lossless', t('m1.comp.lossless')], ['lossy', t('m1.comp.lossy')]]), 'w2-grp-col')}
    <label class="w2-field banco-prog m1-q" id="m1-q"><span class="w2-fl"><span class="w2-gl">${t('m1.comp.q')} <b data-valfor="m1.jpegQ"></b></span></span><input type="range" min="5" max="95" step="5" data-slider="m1.jpegQ" data-scale="1" aria-label="${t('m1.comp.q')}" aria-describedby="m1-q-hint"></label>
    <p class="w2-sub m1-qhint" id="m1-q-hint"></p>
    <figure class="m1-curve"><canvas id="m1-cp-curve" class="w2-canvas" width="288" height="150" role="img" aria-label="${t('m1.comp.curve.aria')}"></canvas></figure>`;
  const sim = `<div class="m1-cps" id="m1-cps">${panel('orig')}${panel('png')}${panel('jpg')}</div>
    <p class="m1-lupa-note w2-sub">${t('m1.comp.lupa')}</p>
    <div class="w2-info" id="m1-cp-pngnote" hidden>${t('m1.comp.pngNote')}</div>`;
  const live = cifras([{ id: 'm1c-k-raw', label: t('m1.k.cRaw'), prov: 'exact' }, { id: 'm1c-k-png', label: t('m1.k.cPng'), prov: 'sim' }, { id: 'm1c-k-jpg', label: t('m1.k.cJpg'), prov: 'sim' }], t('m1.comp.note'));
  return banco({ id: 'm1-sec-comp', title: t('m1.comp.title'), topic: 'compression', help: 'm1comp', layout: 'side', cls: 'w2-wide compacto', controls, sim, live });
}

/* ---------------------------------------------------------------- dibujo */
let tmp = null;
/** Recuadro: el recorte ampliado ×2 con suavizado y, en la esquina, la lupa ×3 (sin suavizar) de la zona marcada con el cuadro ámbar */
function dibujar(id, img) {
  const cv = $(id); if (!cv || !img) return;
  if (!tmp) { tmp = document.createElement('canvas'); tmp.width = CROP.w; tmp.height = CROP.h; }
  tmp.getContext('2d').putImageData(img, 0, 0);
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, lw = LUPA.w * ZOOM, lh = LUPA.h * ZOOM, x0 = W - lw - 8, y0 = H - lh - 8;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(tmp, 0, 0, CROP.w, CROP.h, 0, 0, W, H);
  g.fillStyle = '#fff'; g.fillRect(x0 - 3, y0 - 3, lw + 6, lh + 6);
  g.imageSmoothingEnabled = false; g.drawImage(tmp, LUPA.x, LUPA.y, LUPA.w, LUPA.h, x0, y0, lw, lh);
  g.strokeStyle = '#D97706'; g.lineWidth = 2.5; g.strokeRect(x0 - 1.5, y0 - 1.5, lw + 3, lh + 3);
  g.strokeRect(LUPA.x * ESC + 1, LUPA.y * ESC + 1, LUPA.w * ESC - 2, LUPA.h * ESC - 2);
}
const bytesTxt = b => `${nI(b)} B`;
const GB = b => (b >= 1e12 ? `${fmt.num(b / 1e12, 2)} TB` : b >= 1e9 ? `${fmt.num(b / 1e9, 2)} GB` : `${fmt.num(b / 1e6, 1)} MB`);

/** Curva del tamaño del JPEG (como % del recorte sin comprimir) frente a la calidad, con el tamaño del PNG y el del original como referencias */
function pintarCurva(pts, q, pngB) {
  const cv = $('m1-cp-curve'); if (!cv) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, L = 34, R = 10, T = 24, B = 30, pw = W - L - R, ph = H - T - B;
  const X = v => L + pw * v / 100, Y = f => T + ph * (1 - f);
  g.clearRect(0, 0, W, H); g.font = '11px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  g.strokeStyle = '#E2E8F0'; g.lineWidth = 1; g.beginPath(); for (const f of [0, 0.5, 1]) { g.moveTo(L, Y(f)); g.lineTo(L + pw, Y(f)); } g.stroke();
  g.fillStyle = '#475569'; g.textAlign = 'right'; for (const f of [0, 0.5, 1]) g.fillText(`${Math.round(f * 100)}%`, L - 5, Y(f));
  g.textAlign = 'center'; for (const v of [0, 25, 50, 75, 100]) g.fillText(String(v), X(v), T + ph + 11);
  g.fillText(t('m1.comp.curve.x'), L + pw / 2, H - 6);
  g.textAlign = 'left'; g.fillStyle = '#334155'; g.fillText(t('m1.comp.curve.y'), 4, 8);
  const fp = Math.min(1, pngB / RAW);
  g.strokeStyle = '#0F766E'; g.setLineDash([5, 3]); g.lineWidth = 1.6; g.beginPath(); g.moveTo(L, Y(fp)); g.lineTo(L + pw, Y(fp)); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#0F766E'; g.textAlign = 'right'; g.fillText('PNG', L + pw - 2, Y(fp) + 9);
  g.fillStyle = '#4C3A7A'; g.fillText(t('m1.comp.curve.raw'), L + pw - 2, Y(1) - 7);
  g.strokeStyle = '#4C3A7A'; g.lineWidth = 2.2; g.beginPath(); pts.forEach((p, i) => { const x = X(p.q), y = Y(p.bytes / RAW); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  const a = pts.find(p => p.q === q);
  if (a) {
    const x = X(q), y = Y(a.bytes / RAW);
    g.strokeStyle = '#D97706'; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x, y); g.lineTo(x, T + ph); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#D97706'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    const txt = `q ${q}: ${fmt.pct(a.bytes / RAW, 0)}`, tw = g.measureText(txt).width + 8, tx = Math.min(L + pw - tw, Math.max(L, x - tw / 2));
    g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(tx, y - 24, tw, 16); g.fillStyle = '#7C4A03'; g.textAlign = 'left'; g.fillText(txt, tx + 4, y - 16);
  }
}

/* ---------------------------------------------------------------- medición con el códec del navegador */
const ctxOpaco = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d', { alpha: false, willReadFrequently: true, colorSpace: 'srgb' }) }; };
const opaco = img => { const d = new Uint8ClampedArray(img.data); for (let i = 3; i < d.length; i += 4) d[i] = 255; return new ImageData(d, img.width, img.height); };
const aBlob = (cv, tipo, cal) => new Promise(res => cv.toBlob(res, tipo, cal));
/** Decodifica sin conversión de color ni premultiplicación: un PNG debe volver idéntico; si el navegador no admite las opciones, usa las de siempre */
async function decodificar(b) { try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { return createImageBitmap(b); } }

/** Comprueba una vez si el navegador deja intactos los píxeles que pasan por un lienzo. Algunos navegadores y extensiones de privacidad añaden ruido de ±1
 * al leerlos (protección contra huellas digitales): sin esta prueba, un PNG sin pérdida parecería perder información. */
let fiel = null;
const lienzoFiel = () => fiel || (fiel = (async () => {
  const w = 16, h = 16, img = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) { img.data[i * 4] = (i * 37) & 255; img.data[i * 4 + 1] = (i * 91 + 13) & 255; img.data[i * 4 + 2] = (i * 53 + 101) & 255; img.data[i * 4 + 3] = 255; }
  const igual = o => { for (let i = 0; i < img.data.length; i++) if (o.data[i] !== img.data[i]) return false; return true; };
  const { c, g } = ctxOpaco(w, h); g.putImageData(img, 0, 0);
  if (!igual(g.getImageData(0, 0, w, h))) return false;
  const b = await aBlob(c, 'image/png'); if (!b) return true;
  const bmp = await decodificar(b), { g: g2 } = ctxOpaco(w, h); g2.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
  return igual(g2.getImageData(0, 0, w, h));
})().catch(() => true));

/** Recomprime el recorte con el códec del navegador (PNG sin pérdida y JPEG con calidad q), compara píxeles con el original y mide la curva de tamaños */
async function recomprimir(src, q, modalidad) {
  const { c: cv, g: cg } = ctxOpaco(src.width, src.height); cg.putImageData(src, 0, 0);
  const leer = async b => { const bmp = await decodificar(b), { g } = ctxOpaco(src.width, src.height); g.drawImage(bmp, 0, 0); if (bmp.close) bmp.close(); return g.getImageData(0, 0, src.width, src.height); };
  /* El original se lee por el mismo camino que las copias recomprimidas: si el navegador añade siempre el mismo ruido al leer un lienzo, el ruido se anula en la comparación */
  const ref = cg.getImageData(0, 0, src.width, src.height);
  const comparar = img => { let n = 0, err = 0; for (let i = 0; i < ref.data.length; i += 4) { let d = 0; for (let k = 0; k < 3; k++) { const e = Math.abs(ref.data[i + k] - img.data[i + k]); d += e; err += e; } if (d) n++; } return { distintos: n, errorMedio: err / (src.width * src.height * 3) }; };
  const pb = await aBlob(cv, 'image/png'), jb = await aBlob(cv, 'image/jpeg', q / 100);
  if (!pb || !jb) throw new Error('toBlob');
  const pi = await leer(pb), ji = await leer(jb);
  if (!curvas.has(modalidad)) { const pts = []; for (const k of QS) { const b = await aBlob(cv, 'image/jpeg', k / 100); if (b) pts.push({ q: k, bytes: b.size }); } curvas.set(modalidad, pts); }
  return { fiel: await lienzoFiel(), png: { bytes: pb.size, img: pi, ...comparar(pi) }, jpg: { bytes: jb.size, img: ji, ...comparar(ji) } };
}

/* El códec tarda y el texto definitivo es más alto que "Calculando": sin reservarle sitio, la página crecía unos 57 px a 768 px cuando llegaba el resultado y corría lo que
 * se estaba leyendo (y la barra Anterior / Siguiente). `hueco` ocupa desde el principio lo que ocupará el resultado, con cifras del mismo largo que no se ven ni se leen. */
const hueco = (visible, forma) => `<span class="m1-hueco"><span aria-hidden="true">${forma}</span><span>${visible}</span></span>`;
const infoHTML = x => `${pv(bytesTxt(x.bytes), 'image')}<br>${t('m1.comp.diff', { n: nI(x.distintos), total: nI(CROP.w * CROP.h) })}<br>${t('m1.comp.err', { e: fmt.num(x.errorMedio, 2) })}`;
const FORMA = { png: { bytes: RAW / 2, distintos: 0, errorMedio: 0 }, jpg: { bytes: RAW / 9, distintos: CROP.w * CROP.h, errorMedio: 1 } };
const RAZON = { png: 2, jpg: 20 };

function cifrasLamina(r) {
  const s = ultima && ultima.salidas, kind = state.m1.compression;
  for (const [id, k] of [['m1c-k-png', 'lossless'], ['m1c-k-jpg', 'lossy']]) { const kp = $(id) && $(id).closest('.kpi'); if (kp) kp.classList.toggle('on', kind === k); }
  if (!s) { setText('m1c-k-raw', '-'); setText('m1c-k-png', '-'); setText('m1c-k-jpg', '-'); return; }
  const b = s.exacto.bytesSinComprimir; setText('m1c-k-raw', GB(b));
  const cifra = x => `${GB(b / x)} · ${fmt.num(x, 1)} : 1`;
  if (!r) { for (const k of ['png', 'jpg']) $(`m1c-k-${k}`).innerHTML = hueco('…', cifra(RAZON[k])); return; }
  setText('m1c-k-png', cifra(RAW / r.png.bytes)); setText('m1c-k-jpg', cifra(RAW / r.jpg.bytes));
}

function pintarResultado(r, q) {
  dibujar('m1-cp-png-c', r.png.img); dibujar('m1-cp-jpg-c', r.jpg.img);
  $('m1-cp-png-i').innerHTML = infoHTML(r.png); $('m1-cp-jpg-i').innerHTML = infoHTML(r.jpg);
  const nota = $('m1-cp-pngnote'); if (nota) { nota.hidden = r.png.distintos === 0; nota.textContent = t(r.fiel === false ? 'm1.comp.pngNoise' : 'm1.comp.pngNote'); }
  pintarCurva(curvas.get(state.modality) || [], q, r.png.bytes);
  cifrasLamina(r);
  $('m1-sec-comp').dataset.ready = `${q}`;
  if (alMedir) alMedir();
}

/** Actualiza el banco (se llama en cada cambio de estado). `recorte` es el ImageData del recorte de la modalidad vigente. */
export function compresionLive(recorte, salidas) {
  const sec = $('m1-sec-comp'); if (!sec) return;
  const q = state.m1.jpegQ, kind = state.m1.compression, src = opaco(recorte);
  ultima = { salidas };
  setText('m1-cp-orig-t', t('m1.comp.orig')); setText('m1-cp-png-t', t('m1.comp.png')); setText('m1-cp-jpg-t', t('m1.comp.jpg', { q }));
  for (const [k, activo] of [['orig', kind === 'none'], ['png', kind === 'lossless'], ['jpg', kind === 'lossy']]) {
    const f = $(`m1-cp-${k}`); if (f) f.classList.toggle('on', activo);
    setText(`m1-cp-${k}-sel`, activo ? t('m1.comp.chosen') : '');
  }
  /* La calidad solo existe en la compresión con pérdida: fuera de ella la barra se apaga y dice por qué */
  const q$ = $('m1-q'); if (q$) { q$.classList.toggle('is-off', kind !== 'lossy'); const inp = q$.querySelector('input'); if (inp) inp.disabled = kind !== 'lossy'; }
  setText('m1-q-hint', kind === 'lossy' ? t('m1.comp.qHint.lossy') : kind === 'lossless' ? t('m1.comp.qHint.lossless') : t('m1.comp.qHint.none'));
  dibujar('m1-cp-orig-c', src);
  $('m1-cp-orig-i').innerHTML = `${pv(bytesTxt(RAW), 'exact')}<br>${t('m1.comp.origNote')}`;
  const key = `${state.modality}|${q}`;
  if (cache.has(key)) { pintarResultado(cache.get(key), q); return; }
  const mia = ++ticket;
  sec.dataset.ready = ''; cifrasLamina(null);
  ['png', 'jpg'].forEach(k => { const i = $(`m1-cp-${k}-i`); if (i) i.innerHTML = hueco(t('m1.comp.pending'), infoHTML(FORMA[k])); });
  recomprimir(src, q, state.modality).then(r => { cache.set(key, r); if (mia === ticket) pintarResultado(r, q); })
    .catch(() => { if (mia === ticket) { ['png', 'jpg'].forEach(k => { const i = $(`m1-cp-${k}-i`); if (i) i.textContent = t('m1.comp.fail'); }); sec.dataset.ready = 'error'; } });
}
export const resetCompresion = () => { cache.clear(); curvas.clear(); };
