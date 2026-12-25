/* M2 · dos bancos: la configuración del parche y el caso de fallo de dos escáneres.
 *
 * Las cifras salen del motor (patch-math.js). Las imágenes salen todas de una sola escena de células (nucleus.js), con operaciones reales: la región extraída se dibuja a su MPP;
 * el tile es esa misma imagen remuestreada por promedio de área, y la entrada del encoder, el tile vuelto a remuestrear. Los lienzos guardan los píxeles de verdad (640 x 640, 224 x
 * 224...) y es el CSS quien los lleva a su tamaño en pantalla; las marcas (lupa, barra, recuadros) van encima, sin tocar la imagen.
 * La rejilla muestra la esquina inferior derecha de la lámina: ahí se ven a la vez los vecinos, el stride y lo que hace la política de borde, con las posiciones reales de las
 * últimas ventanas. Cubrir la lámina es un producto de ejes, así que basta con contar ventanas por eje: donde hay una se lee, donde hay dos o más se solapan. */
import { state } from '../../engine/state.js';
import * as P from '../../engine/patch-math.js';
import { makeCanvas } from '../../engine/util.js';
import { t, fmt } from '../../i18n/index.js';
import { prov, pv } from '../../ui/provenance.js';
import { field, grupo, segBtns, errBox, showErr, kv, put, section } from '../../ui/work2d.js';
import { banco, cifras } from '../../ui/banco.js';
import { setText } from '../../ui/dom.js';
import { dibujarEscena, remuestrearLienzo, dibujarRecorte } from './nucleus.js';

const n2 = v => fmt.num(v, 2), n3 = v => fmt.num(v, 3), n1 = v => fmt.auto(Math.round(v * 10) / 10), nI = v => fmt.int(Math.round(v)), nM = v => fmt.auto(Math.round(v * 1e3) / 1e3), nA = v => fmt.auto(Math.round(v * 1e6) / 1e6);
const par = (q, f, u) => `${q.x === q.y ? f(q.x) : `${f(q.x)} × ${f(q.y)}`}${u}`, cuadro = (a, b, u) => `${a} × ${b} ${u}`;
const $ = id => document.getElementById(id);
/** Mayor lado, en píxeles, que se dibuja; los cálculos no tienen ese límite */
export const LADO_MAX = 2048;
/** Lado de la zona que amplía la lupa, en µm (o un tercio del campo, si es menor) */
const LUPA_UM = 16, LADO_REJ = 560;
const CARMESI = '#BE123C', HEMA = '#4C3A7A', AMBAR = '#D97706', INK = '#0F172A';
const conError = (id, fn) => { try { const r = fn(); showErr(id, null); return r; } catch (e) { if (e && e.name === 'PatchMathError') { showErr(id, e); return null; } throw e; } };

const figura = (id, aria, { fit, extra = '' }) => `<figure class="m2p-fig"><div class="m2-lienzo m2p-l"><canvas id="${id}" class="w2-canvas" data-fit="${fit}" width="224" height="224" role="img" aria-label="${aria}"></canvas>${extra}<p class="m2p-no" id="${id}-no" hidden></p></div><figcaption id="${id}-cap"></figcaption></figure>`;
const flecha = '<span class="m2p-flecha" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M1 8H14M9 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const PASOS = ['ext', 'tile', 'enc'], LEYENDA = ['parche', 'vecino', 'solape', 'sin', 'relleno', 'borde'];

/* ---------------------------------------------------------------- calculadora */
const VISTAS_CTL = ['calc', 'rejilla'], entero = v => Number.isInteger(v) && v > 0;
let mppVisto = null;
/** El tamaño de extracción no se escribe: sale de la entrada del encoder, su MPP objetivo y el MPP al que se lee. Se llama al dibujar y tras cada cambio de estado.
 * El campo "MPP original" sigue al MPP de la lámina si este cambia en otro sitio, y el stride sigue al parche mientras sean iguales. */
export function recalcularExtraccion(nativo) {
  const m = state.m2, c = m.cfg; if (!nativo) return;
  if (nativo.x !== mppVisto) { mppVisto = nativo.x; m.cfgMpp = nativo.x; }
  const ds = m.pyr.ds[Math.min(c.level, m.pyr.ds.length - 1)]; if (!entero(c.enc) || !(m.cfgTargetMpp > 0) || !(nativo.x * ds > 0)) return;
  const ext = P.tamanoParcheParaMpp(c.enc, m.cfgTargetMpp, nativo.x * ds).redondeado.x; if (c.stride === c.ext) c.stride = ext; c.ext = ext;
}
/** MPP objetivo que corresponde a una extracción ya decidida (al importar), con los decimales justos para que la calculadora devuelva ese mismo tamaño */
export function objetivoDe(ext, enc, mppExtr) {
  const v = ext * mppExtr / enc; for (let d = 2; d <= 8; d++) { const r = Number(v.toFixed(d)); if (r > 0 && P.tamanoParcheParaMpp(enc, r, mppExtr).redondeado.x === ext) return r; } return v;
}
/** Qué dato falta o no sirve, dicho con el nombre que tiene en pantalla */
function errorDeDatos() {
  const m = state.m2, c = m.cfg;
  return !(m.cfgMpp > 0) ? 'mpp' : !(m.cfgTargetMpp > 0) ? 'target' : !entero(c.enc) ? 'enc' : !entero(c.stride) ? 'stride' : c.tile !== null && !entero(c.tile) ? 'tile' : '';
}
function respuesta(ev, lv, exacto, redondo) {
  const c = state.m2.cfg, enc = `${nI(c.enc)} × ${nI(c.enc)} px`, modo = redondo.x === c.enc ? 'same' : redondo.x > c.enc ? 'down' : 'up', cuenta = `${nI(c.enc)} × ${nA(state.m2.cfgTargetMpp)} / ${nA(ev.mppExtraccion.x)} = ${fmt.auto(Math.round(exacto.x * 100) / 100)}`;
  return `<span class="m2q-t">${lv ? t('m2.calc.takeLevel', { l: lv, mpp: nM(ev.mppExtraccion.x) }) : t('m2.calc.take')}</span><b class="m2q-n">${cuadro(nI(redondo.x), nI(redondo.y), 'px')}</b><span class="m2q-mas">${t(`m2.calc.${modo}`, { enc })}</span>
    <code class="m2q-c m2q-mas">${cuenta}${Number.isInteger(exacto.x) ? '' : ` ≈ ${nI(redondo.x)}`}</code><span class="m2q-nota m2q-mas">${t('m2.calc.resize')}</span>`;
}

/* ---------------------------------------------------------------- estructura */
export function parcheHTML() {
  const ds = state.m2.pyr.ds, px = { step: 1, min: 1 }, aprox = (path, xs) => grupo(t('m2.calc.approx'), null, segBtns(path, P.TABLA_MPP_AUMENTO_ILUSTRATIVA.filter(r => xs.includes(r.aumento)).map(r => [r.mpp, `${r.aumento}×`]), true), 'w2-grp-col');
  const calc = `<div class="m2q">
      <div class="m2q-f">${field('m2.cfgMpp', t('m2.calc.mpp'), 'µm/px', { min: 0.001, help: { key: 'm2original', topic: 'mag' } })}${aprox('m2.cfgMpp', [40, 20])}</div>
      <div class="m2q-f">${field('m2.cfgTargetMpp', t('m2.calc.target'), 'µm/px', { min: 0.001, help: { key: 'm2objetivo', topic: 'patch' } })}${aprox('m2.cfgTargetMpp', [40, 20, 10])}</div>
      <div class="m2q-f">${field('m2.cfg.enc', t('m2.calc.size'), 'px', { ...px, help: { key: 'm2entrada', topic: 'patch' } })}</div></div>`;
  const rej = `${grupo(t('m2.cfg.level'), null, segBtns('m2.cfg.level', ds.map((_, i) => [i, String(i)]), true), 'w2-grp-col')}
    <div class="w2-row w2-row-s">${field('m2.cfg.stride', t('m2.cfg.stride'), 'px', { ...px, help: { key: 'm2stride', topic: 'patch' } })}${field('m2.cfg.tile', t('m2.cfg.tile'), 'px', { ...px, help: { key: 'm2tile', topic: 'patch' } })}</div>
    ${grupo(t('m2.cfg.border'), { key: 'm2borde', topic: 'patch' }, segBtns('m2.cfg.border', P.POLITICAS_BORDE.filter(p => p !== 'roi').map(p => [p, t(`m2.cfg.b.${p}`)])), 'w2-grp-col')}
    <div class="w2-row"><button type="button" class="btn btn-sm" id="m2-ver-pir" data-action="m2-ver-pir">${t('m2.cfg.toPyramid')}</button></div>`;
  const controls = `${grupo(t('m2.grp.label'), null, segBtns('m2.cfgVista', VISTAS_CTL.map(v => [v, t(`m2.calc.v.${v}`)])), 'w2-grp-col')}
    <div class="m2q-v" data-v="calc">${calc}</div><div class="m2q-v" data-v="rejilla">${rej}</div>
    ${errBox('m2-err-cfg')}<div class="m2q-r" id="m2-calc-out" role="status"></div>`;
  const lupa = id => `<i class="m2p-marca" id="${id}-m"></i><canvas class="m2p-lupa" id="${id}-z" width="96" height="96" aria-hidden="true"></canvas>`;
  const sim = `<div class="m2p" id="m2-parche-fig">
      <div class="m2p-cad" role="group" aria-label="${t('m2.cfg.chain')}">${PASOS.map(k => figura(`m2p-${k}`, t(`m2.cfg.a.${k}`), { fit: '96-300', extra: lupa(`m2p-${k}`) })).join(flecha)}</div>
      <div class="m2p-rej">${figura('m2p-rej', t('m2.cfg.a.grid'), { fit: '96-300' })}</div>
      <ul class="m2p-ley">${LEYENDA.map(k => `<li id="m2p-ley-${k}"><i class="${k}"></i>${t(`m2.cfg.ley.${k}`)}</li>`).join('')}<li id="m2p-ley-lupa"><i class="lupa"></i><span id="m2p-lupa-t"></span></li><li class="sim"><span class="sim-tag">${t('common.simulated')}</span></li></ul></div>`;
  const live = `${cifras([{ id: 'm2p-k-sol', label: t('m2.cfg.oOverlap'), prov: 'exact' }, { id: 'm2p-k-n', label: t('m2.cfg.oTiles'), prov: 'exact' }, { id: 'm2p-k-borde', label: `<span id="m2p-k-borde-l"></span>`, prov: 'exact' }, { id: 'm2p-k-red', label: t('m2.cfg.kPixels'), prov: 'exact' }])}
    <p class="m2p-avisos" id="m2p-avisos" role="status"></p>`;
  return `<div class="w2-wide">${banco({ id: 'm2-sec-patch', title: t('m2.cfg.title'), topic: 'patch', help: 'm2parche', cls: 'compacto entero', controls, sim, live })}
    <div class="m2p-mas">${section('m2-cfg-tabla', t('m2.cfg.table'), '<div id="m2-cfg-out"></div>')}
    ${section('m2-cfg-json-d', t('m2.cfg.json'), `<p class="w2-sub">${t('m2.cfg.jsonUse')}</p>
      <div class="w2-row"><button type="button" class="btn btn-sm" data-action="m2-cfg-export">${t('m2.cfg.export')}</button><button type="button" class="btn btn-sm" data-action="m2-cfg-import">${t('m2.cfg.import')}</button></div>
      <textarea id="m2-cfg-json" class="w2-area" rows="8" spellcheck="false" aria-label="${t('m2.cfg.json')}"></textarea>${errBox('m2-err-json')}`)}</div></div>`;
}

/* ---------------------------------------------------------------- cadena */
/** Muestra u oculta el mensaje de un lienzo que no se puede dibujar */
function sinDibujo(id, si) { const e = $(`${id}-no`); e.hidden = !si; if (si) { e.textContent = t('m2.cfg.tooBig', { max: nI(LADO_MAX) }); $(id).getContext('2d').clearRect(0, 0, $(id).width, $(id).height); } $(id).parentElement.classList.toggle('vacio', si); }
/** Lupa: la zona central de `um` µm, píxel a píxel, con la marca que dice de dónde sale. Cada píxel de la imagen ocupa un número entero de píxeles de la lupa, para que
 * todos midan lo mismo y el detalle no se deforme. */
function ponerLupa(id, campo, um) {
  const cv = $(id), z = $(`${id}-z`), n = cv.width, lado = Math.max(1, Math.min(n, Math.round(n * um / campo))), k = Math.max(1, Math.ceil(192 / lado)); if (z.width !== lado * k) { z.width = lado * k; z.height = lado * k; }
  const q = `${(um / campo * 100).toFixed(2)}%`, m = $(`${id}-m`); m.style.width = q; m.style.height = q;
  dibujarRecorte(z, cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, n, n), n, campo / um, { pixelado: true });
}
let clave = '', ultima = null;
function dibujarCadena({ ext, tile, enc, mpp, modalidad }) {
  const campo = ext * mpp, um = Math.min(LUPA_UM, campo / 3), no = { ext: ext > LADO_MAX }; no.tile = no.ext || tile > LADO_MAX; no.enc = no.tile || enc > LADO_MAX;
  if (!no.ext) dibujarEscena($('m2p-ext'), mpp, ext, { x: 0, y: 0 }, modalidad);
  if (!no.tile) remuestrearLienzo($('m2p-tile'), $('m2p-ext'), tile);
  if (!no.enc) remuestrearLienzo($('m2p-enc'), $('m2p-tile'), enc);
  for (const k of PASOS) { const id = `m2p-${k}`; sinDibujo(id, no[k]); $(`${id}-z`).hidden = no[k]; $(`${id}-m`).hidden = no[k]; if (!no[k]) ponerLupa(id, campo, um); }
  $('m2p-ley-lupa').hidden = no.ext; setText('m2p-lupa-t', t('m2.cfg.ley.lupa', { um: n1(um) }));
}

/* ---------------------------------------------------------------- rejilla */
/** Una trama de líneas o puntos para que cada zona se distinga también sin color */
function trama(g, color, tipo) {
  const c = makeCanvas(12, 12), q = c.getContext('2d'); q.strokeStyle = color; q.fillStyle = color; q.lineWidth = 2.4;
  if (tipo === 'puntos') { for (const [x, y] of [[3, 3], [9, 9]]) { q.beginPath(); q.arc(x, y, 1.6, 0, 7); q.fill(); } } else { const s = tipo === 'sube' ? -1 : 1; q.beginPath(); for (const d of [-12, 0, 12]) { q.moveTo(d, s > 0 ? 0 : 12); q.lineTo(d + 12, s > 0 ? 12 : 0); } q.stroke(); }
  return g.createPattern(c, 'repeat');
}
/** Vista de la esquina: las tres últimas ventanas de cada eje y el borde. Todo en píxeles del nivel. */
export function vistaRejilla({ W, H, ext, stride, borde }) {
  const eje = L => { const v = P.ventanasDe(L, ext, stride, borde), k0 = Math.max(0, v.n - 3), ini = Array.from({ length: v.n - k0 }, (_, i) => v.inicio(k0 + i)), fin = Math.max(L, v.n ? v.inicio(v.n - 1) + ext : 0); return { ...v, L, k0, ini, fin, sel: v.n ? v.inicio(Math.max(0, v.n - 2)) : 0, desde: ini.length ? ini[0] : 0 }; };
  const x = eje(W), y = eje(H), hay = x.n > 0 && y.n > 0, lado = Math.max(x.fin - x.desde, y.fin - y.desde) * 1.08, m = lado * 0.05;
  return { x, y, hay, lado, x0: x.fin + m - lado, y0: y.fin + m - lado };
}
/** Cuántas ventanas cubren cada columna (o fila) del dibujo */
function cobertura(e, ext, o, k) {
  const d = new Int32Array(LADO_REJ + 2), px = v => Math.max(0, Math.min(LADO_REJ, Math.round((v - o) * k)));
  for (let i = e.n - 1; i >= 0; i--) { const a = e.inicio(i); if (a + ext <= o) break; d[px(a)]++; d[px(a + ext)]--; }
  for (let i = 1; i <= LADO_REJ; i++) d[i] += d[i - 1];
  const tramos = min => { const out = []; let a = -1; for (let i = 0; i <= LADO_REJ; i++) { const si = i < LADO_REJ && d[i] >= min; if (si && a < 0) a = i; if (!si && a >= 0) { out.push([a, i]); a = -1; } } return out; };
  return { una: tramos(1), dos: tramos(2) };
}
function dibujarRejilla({ W, H, ext, stride, borde, mpp, modalidad }) {
  const v = vistaRejilla({ W, H, ext, stride, borde }), L = LADO_REJ, k = L / v.lado, cv = $('m2p-rej'); cv.width = L; cv.height = L; const g = cv.getContext('2d', { willReadFrequently: true });
  const cx = v.x.sel + ext / 2, cy = v.y.sel + ext / 2, esc = makeCanvas(L, L); dibujarEscena(esc, v.lado / L * mpp, L, { x: (v.x0 + v.lado / 2 - cx) * mpp, y: (v.y0 + v.lado / 2 - cy) * mpp }, modalidad);
  const X = u => (u - v.x0) * k, Y = u => (u - v.y0) * k, lam = [Math.max(0, X(0)), Math.max(0, Y(0)), X(W), Y(H)];
  const ux = v.hay ? cobertura(v.x, ext, v.x0, k) : { una: [], dos: [] }, uy = v.hay ? cobertura(v.y, ext, v.y0, k) : { una: [], dos: [] };
  const rects = (a, b) => { const p = new Path2D(); for (const [x0, x1] of a) for (const [y0, y1] of b) p.rect(x0, y0, x1 - x0, y1 - y0); return p; }, leido = rects(ux.una, uy.una), lamina = new Path2D(); lamina.rect(lam[0], lam[1], lam[2] - lam[0], lam[3] - lam[1]);
  // fuera de la lámina, y encima el relleno que añade la política "rellenar"
  g.fillStyle = '#F1F5F9'; g.fillRect(0, 0, L, L);
  if (borde === 'rellenar') { g.fillStyle = '#CBD5E1'; g.fill(leido); g.fillStyle = trama(g, '#64748B', 'puntos'); g.fill(leido); }
  // la lámina: lo que nadie lee queda velado y rayado; lo leído, con su color
  g.save(); g.clip(lamina); g.drawImage(esc, 0, 0); g.fillStyle = 'rgba(255,255,255,.72)'; g.fillRect(0, 0, L, L); g.fillStyle = trama(g, 'rgba(100,116,139,.55)', 'baja'); g.fillRect(0, 0, L, L);
  g.save(); g.clip(leido); g.drawImage(esc, 0, 0); g.restore();
  const doble = new Path2D(); doble.addPath(rects(ux.dos, uy.una)); doble.addPath(rects(ux.una, uy.dos)); g.save(); g.clip(doble); g.fillStyle = 'rgba(217,119,6,.30)'; g.fillRect(0, 0, L, L); g.fillStyle = trama(g, AMBAR, 'sube'); g.fillRect(0, 0, L, L); g.restore(); g.restore();
  // borde de la lámina, ventanas vecinas y parche extraído
  g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(lam[2], lam[1]); g.lineTo(lam[2], lam[3]); g.lineTo(lam[0], lam[3]); g.stroke();
  g.strokeStyle = HEMA; g.lineWidth = 3; if (v.hay) for (const a of v.x.ini) for (const b of v.y.ini) g.strokeRect(X(a), Y(b), ext * k, ext * k);
  if (v.hay) { g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(X(v.x.sel), Y(v.y.sel), ext * k, ext * k); g.strokeStyle = CARMESI; g.lineWidth = 5.5; g.strokeRect(X(v.x.sel), Y(v.y.sel), ext * k, ext * k); }
  return { hay: v.hay, solape: ux.dos.length + uy.dos.length > 0, vecinos: v.x.n * v.y.n > 1 };
}

/* ---------------------------------------------------------------- actualización en vivo */
/** `pir` es la pirámide calculada (o null) y `nativo`, el MPP del nivel 0 */
export function parcheLive(pir, nativo) {
  const sec = $('m2-sec-patch'); if (!sec) return;
  const c = state.m2.cfg, lv = pir ? Math.min(c.level, pir.length - 1) : 0;
  document.querySelectorAll('.m2q-v').forEach(v => { v.hidden = v.dataset.v !== state.m2.cfgVista; }); $('m2-calc-out').classList.toggle('corta', state.m2.cfgVista !== 'calc');
  const mal = errorDeDatos(), r = pir && !mal ? conError('m2-err-cfg', () => {
    const ev = P.evaluarPatchConfig({ mppOriginal: nativo, nivel: lv, downsample: pir[lv].downsample, tamanoExtraccion: c.ext, tamanoTile: c.tile, entradaEncoder: c.enc, stride: c.stride, politicaBorde: c.border });
    const W = Math.max(1, Math.floor(state.m2.pyr.w0 / pir[lv].downsample)), H = Math.max(1, Math.floor(state.m2.pyr.h0 / pir[lv].downsample)); return { ev, W, H, til: P.numeroTiles(W, H, c.ext, c.stride, c.border) };
  }) : null;
  if (mal || !pir) $('m2-err-cfg').textContent = t(mal ? `m2.calc.e.${mal}` : 'm2.cfg.errPyramid');
  sec.classList.toggle('inval', !r); $('m2-ver-pir').disabled = !r;
  if (!r) { ['sol', 'n', 'borde', 'red'].forEach(k => setText(`m2p-k-${k}`, '-')); setText('m2p-k-borde-l', t('m2.cfg.kUnread')); PASOS.forEach(k => put(`m2p-${k}-cap`, '')); ['m2p-rej-cap', 'm2p-avisos', 'm2-cfg-out', 'm2-calc-out'].forEach(i => put(i, '')); clave = ''; return; }
  const { ev, W, H, til } = r, tile = ev.config.tamanoTile.w, q = { ext: c.ext, tile, enc: c.enc, stride: c.stride, borde: c.border, mpp: ev.mppExtraccion.x, modalidad: state.modality, W, H }, k = JSON.stringify(q);
  if (k !== clave || !$('m2p-ext').dataset.ok) { clave = k; dibujarCadena(q); ultima = dibujarRejilla(q); $('m2p-ext').dataset.ok = '1'; }
  setText('m2p-lupa-t', t('m2.cfg.ley.lupa', { um: n1(Math.min(LUPA_UM, c.ext * ev.mppExtraccion.x / 3)) }));
  // cada paso con sus píxeles, su MPP y su campo visual, que es el mismo en los tres
  const campo = `<span>${par(ev.fov, n1, ' µm')}</span>`, paso = (id, lado, mpp, tipo) => put(`m2p-${id}-cap`, `<b>${t(`m2.cfg.s.${id}`)}</b><span>${cuadro(nI(lado), nI(lado), 'px')}</span><span>${par(mpp, nM, ' µm/px')}</span>${campo}${prov(tipo)}`);
  paso('ext', c.ext, ev.mppExtraccion, 'sim'); paso('tile', tile, ev.mppTile, tile === c.ext ? 'sim' : 'image'); paso('enc', c.enc, ev.mppEncoder, 'image');
  put('m2p-rej-cap', `<b>${t('m2.cfg.s.grid')}</b><span>${t(ultima.hay ? 'm2.cfg.gridCap' : 'm2.cfg.gridNone', { l: lv, s: nI(c.stride) })}</span>`);
  const hueco = ev.overlap.hueco, relleno = c.border === 'rellenar', falta = relleno ? til.pxRelleno : til.pxSinCubrir, ley = { parche: ultima.hay, vecino: ultima.vecinos, solape: ultima.solape, sin: til.pxSinCubrir.x + til.pxSinCubrir.y > 0, relleno: til.pxRelleno.x + til.pxRelleno.y > 0, borde: true };
  LEYENDA.forEach(i => { $(`m2p-ley-${i}`).hidden = !ley[i]; });
  setText('m2p-k-sol', ev.overlap.hayHueco ? t('m2.cfg.gap', { px: nI(hueco.x) }) : `${n1(ev.overlap.x * 100)} %`); setText('m2p-k-n', `${nI(til.total)} (${nI(til.nx)} × ${nI(til.ny)})`);
  setText('m2p-k-borde-l', t(relleno ? 'm2.cfg.kPad' : 'm2.cfg.kUnread')); setText('m2p-k-borde', cuadro(nI(falta.x), nI(falta.y), 'px'));
  setText('m2p-k-red', `${nI(ev.reduccion.pixelesOrigen)} → ${nI(ev.reduccion.pixelesDestino)}`);
  const asim = ev.mppOriginal.x !== ev.mppOriginal.y; put('m2p-avisos', [...ev.advertencias.map(a => t(`m2.cfg.w.${a}`)), ...(asim ? [t('m2.cfg.axisX')] : [])].join(' ')); $('m2p-avisos').hidden = !(ev.advertencias.length || asim);
  const o = P.tamanoParcheParaMpp(c.enc, state.m2.cfgTargetMpp, ev.mppExtraccion); put('m2-calc-out', respuesta(ev, lv, o.exacto, o.redondeado));
  put('m2-cfg-out', kv([
    [t('m2.cfg.oMppExt'), pv(par(ev.mppExtraccion, n3, ' µm/px'), 'exact')], [t('m2.cfg.oFov'), pv(`${n1(ev.fov.x)} × ${n1(ev.fov.y)} µm`, 'exact')],
    [t('m2.cfg.oMppTile'), pv(par(ev.mppTile, n3, ' µm/px'), 'exact')], [t('m2.cfg.oMppEnc'), pv(par(ev.mppEncoder, n3, ' µm/px'), 'exact')],
    [t('m2.cfg.oResize'), pv(par(ev.factorResize.extraccionAEncoder, n3, ''), 'exact')], [t('m2.cfg.oPixels'), pv(`${nI(ev.reduccion.pixelesOrigen)} → ${nI(ev.reduccion.pixelesDestino)} (${n2(ev.reduccion.reduccion * 100)} %)`, 'exact')],
    [t('m2.cfg.oOverlap'), pv(`${n1(ev.overlap.x * 100)} % × ${n1(ev.overlap.y * 100)} %`, 'exact')], [t('m2.cfg.oTiles'), pv(`${nI(til.total)} (${nI(til.nx)} × ${nI(til.ny)}) ${t('m2.cfg.theoretical')}`, 'exact')],
    [t('m2.cfg.tErr'), pv(`${fmt.num(o.errorMpp.x, 4)} µm/px (${n2(o.errorRelativo.x * 100)} %)`, 'exact')]
  ]));
}

/* ---------------------------------------------------------------- caso de fallo: dos escáneres */
const FALLO = ['a', 'b', 'c'], BARRA_UM = 10, NUCLEO_UM = 9;
export function falloHTML() {
  const controls = `<div class="w2-row w2-row-s">${field('m2.fail.mppA', t('m2.fail.mppA'), 'µm/px', { min: 0.01 })}${field('m2.fail.mppB', t('m2.fail.mppB'), 'µm/px', { min: 0.01 })}${field('m2.fail.px', t('m2.fail.px'), 'px', { step: 1, min: 8 })}</div>
    ${errBox('m2-err-fail')}<div id="m2-fail-out"></div>`;
  const barra = '<span class="m2-barra" aria-hidden="true"><b></b></span>', campo = id => `<i class="m2f-campo" id="${id}-campo" hidden><b></b></i>`;
  const sim = `<div class="w2-figs m2-fallo">${FALLO.map(k => figura(`m2-fail-${k}`, t(`m2.fail.a${k.toUpperCase()}`), { fit: '110-320', extra: `${k === 'c' ? '' : campo(`m2-fail-${k}`)}${barra}` })).join('')}</div>`;
  return `<div class="w2-wide">${banco({ id: 'm2-sec-fail', title: t('m2.fail.title'), topic: 'fail', help: 'm2fallo', cls: 'compacto entero', controls, sim, live: `<p class="m2-veredicto" id="m2-fail-mira"></p>` })}</div>`;
}
let claveFallo = '';
export function falloLive() {
  const sec = $('m2-sec-fail'); if (!sec) return;
  const f = state.m2.fail, r = conError('m2-err-fail', () => (P.mppPorEje(f.mppA, 'mppA'), P.mppPorEje(f.mppB, 'mppB'), P.tamanoPorEje(f.px, 'parcheFallo'), { a: P.fov(f.px, f.mppA).x, b: P.fov(f.px, f.mppB).x, fix: P.tamanoParcheParaMpp(f.px, f.mppB, f.mppA).redondeado.x, na: P.pixelesNucleo(NUCLEO_UM, f.mppA).x, nb: P.pixelesNucleo(NUCLEO_UM, f.mppB).x }));
  sec.classList.toggle('inval', !r);
  if (!r) { ['m2-fail-out', 'm2-fail-mira', ...FALLO.map(k => `m2-fail-${k}-cap`)].forEach(i => put(i, '')); claveFallo = ''; return; }
  const no = f.px > LADO_MAX, noC = no || r.fix > LADO_MAX, campos = { a: r.a, b: r.b, c: r.fix * f.mppA }, k = JSON.stringify([f, state.modality]);
  if (k !== claveFallo || !$('m2-fail-a').dataset.ok) {
    claveFallo = k; $('m2-fail-a').dataset.ok = '1'; const o = { x: 0, y: 0 };
    if (!no) { dibujarEscena($('m2-fail-a'), f.mppA, f.px, o, state.modality); dibujarEscena($('m2-fail-b'), f.mppB, f.px, o, state.modality); }
    // la corrección: la escena leída en A con el campo de B y remuestreada al tamaño de entrada
    if (!noC) { const g = makeCanvas(1, 1); dibujarEscena(g, f.mppA, r.fix, o, state.modality); remuestrearLienzo($('m2-fail-c'), g, f.px); }
    FALLO.forEach(i => sinDibujo(`m2-fail-${i}`, i === 'c' ? noC : no));
  }
  // la misma barra de 10 µm en las tres, a la escala de cada una; en campos menores de 10 µm no cabe
  for (const i of FALLO) { const b = $(`m2-fail-${i}`).parentElement.querySelector('.m2-barra'); b.hidden = (i === 'c' ? noC : no) || campos[i] < BARRA_UM * 1.1; b.style.width = `${(BARRA_UM / campos[i] * 100).toFixed(3)}%`; b.firstElementChild.textContent = `${BARRA_UM} µm`; }
  // el campo menor se marca, centrado, dentro del mayor: con B a más MPP, el de A dentro de B
  const enB = r.b > r.a, igual = Math.abs(r.a - r.b) < 1e-9; for (const i of ['a', 'b']) { const e = $(`m2-fail-${i}-campo`), si = !no && !igual && (i === 'b') === enB; e.hidden = !si; if (si) { const q = `${(Math.min(r.a, r.b) / Math.max(r.a, r.b) * 100).toFixed(3)}%`; e.style.width = q; e.style.height = q; e.firstElementChild.textContent = t('m2.fail.fieldOf', { x: enB ? 'A' : 'B' }); } }
  const cap = (id, tit, px, mpp, campo, tipo) => put(`m2-fail-${id}-cap`, `<b>${tit}</b><span>${px}</span><span>${nM(mpp)} µm/px</span><span>${n1(campo)} µm</span>${prov(tipo)}`);
  cap('a', t('m2.fail.tA'), cuadro(nI(f.px), nI(f.px), 'px'), f.mppA, r.a, 'sim'); cap('b', t('m2.fail.tB'), cuadro(nI(f.px), nI(f.px), 'px'), f.mppB, r.b, 'sim'); cap('c', t('m2.fail.tC'), `${nI(r.fix)} px → ${nI(f.px)} px`, campos.c / f.px, campos.c, 'image');
  put('m2-fail-mira', igual ? t('m2.fail.lookSame') : t('m2.fail.look', { a: n1(r.na), b: n1(r.nb), g: enB ? 'B' : 'A', p: enB ? 'A' : 'B', mg: nM(Math.max(f.mppA, f.mppB)), mp: nM(Math.min(f.mppA, f.mppB)) }));
  put('m2-fail-out', kv([
    [t('m2.fail.oFovA'), pv(`${n1(r.a)} µm`, 'exact')], [t('m2.fail.oFovB'), pv(`${n1(r.b)} µm`, 'exact')], [t('m2.fail.oRatio'), pv(`${n2(r.b / r.a)}×`, 'exact')],
    [t('m2.fail.oNuc'), pv(`${n1(r.na)} px / ${n1(r.nb)} px`, 'exact')], [t('m2.fail.oFix'), pv(`${nI(r.fix)} → ${nI(f.px)} px`, 'exact')]
  ]));
}
