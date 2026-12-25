/* v2.0b3, entrega C · la muestra de M1: silueta de un corte o de un extendido a escala sobre el portaobjetos, y el escaneo de lo que queda dentro del recuadro.
 * Se miden los píxeles del dibujo. Cada prueba lleva control negativo (D46). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const MODALIDADES = ['he', 'pap', 'ihc'];

/** Silueta dibujada: parte del vidrio que ocupa, piezas sueltas, peso de la mayor, límites en mm y color medio. `dx` corre el dibujo (control negativo). */
const medirSilueta = (page, dx = 0) => page.evaluate(d => {
  const c = document.getElementById('m1-slide'), e = c.width / 75, H = Math.round(25 * e), k = document.createElement('canvas'); k.width = c.width; k.height = H;
  const g = k.getContext('2d'); g.fillStyle = '#EEF2F6'; g.fillRect(0, 0, k.width, H); g.drawImage(c, 13 * e, 0, 62 * e, H, (13 + d) * e, 0, 62 * e, H);
  const p = g.getImageData(0, 0, k.width, H).data, W = k.width, m = new Uint8Array(W * H), s = [0, 0, 0]; let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 4; y < H - 4; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; if (Math.abs(p[o] - 238) + Math.abs(p[o + 1] - 242) + Math.abs(p[o + 2] - 246) > 34 && !(x > W - 5 && d === 0)) { m[y * W + x] = 1; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let q = 0; q < 3; q++) s[q] += p[o + q]; } }
  let piezas = 0, mayor = 0; const pila = [];
  for (let i = 0; i < m.length; i++) if (m[i] === 1) { let t = 0; pila.push(i); m[i] = 2; while (pila.length) { const j = pila.pop(); t++; for (const v of [j - 1, j + 1, j - W, j + W]) if (m[v] === 1) { m[v] = 2; pila.push(v); } } if (t > 12) piezas++; mayor = Math.max(mayor, t); }
  return { parte: n / (62 * e * 25 * e), piezas, mayor: mayor / Math.max(1, n), mm: [x0, y0, x1, y1].map(v => v / e), color: s.map(v => Math.round(v / Math.max(1, n))) };
}, dx);
/* El corte mide 20 x 10 mm y el extendido, 40 x 20 (muestra.js). El corte ocupa la cuarta parte de lo que ocuparía a 40 x 20: su mínimo de superficie es 0,05 en lugar de 0,2 */
const MM = { he: [20, 10], pap: [40, 20], ihc: [20, 10] };
const enTamano = (s, m) => { const w = s.mm[2] - s.mm[0], h = s.mm[3] - s.mm[1]; return w <= MM[m][0] + 0.2 && h <= MM[m][1] + 0.2 && w > MM[m][0] * 0.65; };
const enVidrio = s => s.mm[0] >= 13.2 && s.mm[2] <= 74.8 && s.mm[1] >= 0.4 && s.mm[3] <= 24.6;

test('C1 · hay silueta en biopsia (una pieza compacta) y en citología (células sueltas), dentro del portaobjetos, distinta en cada modalidad y con el mismo tamaño aunque cambie el área', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang }); await goStage(page, 2); const r = {};
    // con el recuadro mínimo la línea punteada no une las células
    await setState(page, 'm1.area.w', 1); await setState(page, 'm1.area.h', 1);
    for (const m of MODALIDADES) {
      await setState(page, 'modality', m); await settle(page, 500); const s = r[m] = await medirSilueta(page);
      assert.ok(s.parte > (m === 'pap' ? 0.06 : 0.05), `${m}: sin silueta (${JSON.stringify(s)})`); assert.ok(enTamano(s, m), `${m}: la silueta no mide lo previsto: ${s.mm}`); assert.ok(enVidrio(s), `${m}: la silueta se sale del portaobjetos: ${s.mm}`);
      if (m === 'pap') assert.ok(s.piezas > 60 && s.mayor < 0.9, `el extendido no se ve como células sueltas: ${JSON.stringify(s)}`); else assert.ok(s.mayor > 0.97 && s.parte > 0.05, `${m}: el corte no es una pieza compacta: ${JSON.stringify(s)}`);
      const aria = await page.$eval('#m1-slide', c => c.getAttribute('aria-label')); assert.match(aria, lang === 'es' ? (m === 'pap' ? /extendido/ : /corte/) : (m === 'pap' ? /smear/ : /section/));
      assert.match(await page.$eval('#m1-sec-sample', e => e.innerText), lang === 'es' ? /simulado/i : /simulated/i);
    }
    const d = (a, b) => Math.hypot(...a.color.map((x, k) => x - b.color[k])); assert.ok(d(r.he, r.ihc) > 25 && d(r.he, r.pap) > 25 && d(r.pap, r.ihc) > 12, `modalidades iguales: ${JSON.stringify(Object.values(r).map(x => x.color))}`);
    assert.ok(!enTamano(r.pap, 'he') && !enTamano(r.he, 'pap'), 'control negativo: el corte y el extendido no miden lo mismo');
    assert.ok(!enVidrio(await medirSilueta(page, 25)), 'control negativo: una silueta corrida 25 mm fuera del portaobjetos debe señalarse');
    // el tejido no cambia de tamaño con el área: solo cambia el recuadro
    await setState(page, 'm1.area.w', 6); await setState(page, 'm1.area.h', 3); await settle(page, 300); const s2 = await medirSilueta(page);
    assert.ok(s2.mm.every((v, k) => Math.abs(v - r.ihc.mm[k]) < 0.1), `la silueta cambió con el área: ${r.ihc.mm} y ${s2.mm}`);
    noErrors(log, `silueta ${lang}`); await page.close();
  }
});

/** Parecido (correlación de la luminancia en 24 x 24 celdas) entre la imagen escaneada y lo que hay en el vidrio dentro del recuadro, corrido (dx, dy) mm */
const parecido = (page, w, h, dx = 0, dy = 0) => page.evaluate((W, H, X, Y) => {
  const N = 24, rej = (c, r) => { const k = document.createElement('canvas'); k.width = k.height = N * 8; const g = k.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, ...r, 0, 0, N * 8, N * 8); const p = g.getImageData(0, 0, N * 8, N * 8).data, o = new Float64Array(N * N); for (let y = 0; y < N * 8; y++) for (let x = 0; x < N * 8; x++) { const i = (y * N * 8 + x) * 4; o[(y >> 3) * N + (x >> 3)] += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; } return o; };
  const s = document.getElementById('m1-slide'), g = document.getElementById('m1-gen'), e = s.width / 75, q = 0.35;   // sin la línea punteada
  const fx = q / W, fy = q / H, a = rej(s, [(43.5 - W / 2 + q + X) * e, (12.5 - H / 2 + q + Y) * e, (W - 2 * q) * e, (H - 2 * q) * e]), b = rej(g, [g.width * fx, g.height * fy, g.width * (1 - 2 * fx), g.height * (1 - 2 * fy)]);
  const m = v => v.reduce((t, x) => t + x, 0) / v.length, ma = m(a), mb = m(b); let ab = 0, aa = 0, bb = 0; a.forEach((x, i) => { ab += (x - ma) * (b[i] - mb); aa += (x - ma) ** 2; bb += (b[i] - mb) ** 2; }); return { r: ab / Math.sqrt(aa * bb), prop: g.width / g.height };
}, w, h, dx, dy);
test('C2 · lo que queda dentro del recuadro es lo que se escanea, con la proporción del área, en las tres modalidades', async () => {
  const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang: 'es' }); await goStage(page, 2); await setState(page, 'm1.progress', 1);
  for (const m of MODALIDADES) {
    await setState(page, 'modality', m);
    for (const [w, h] of [[15, 15], [10, 20], [30, 15], [40, 20]]) {
      await setState(page, 'm1.area.w', w); await setState(page, 'm1.area.h', h); await settle(page, 400);
      const p = await parecido(page, w, h); assert.ok(p.r > 0.93, `${m} ${w} x ${h}: lo escaneado no es lo del recuadro (r = ${p.r.toFixed(2)})`); assert.ok(Math.abs(p.prop - w / h) < 0.03, `${m} ${w} x ${h}: proporción ${p.prop.toFixed(2)}`);
    }
    await setState(page, 'm1.area.w', 15); await setState(page, 'm1.area.h', 15); await settle(page, 400);
    const n = await parecido(page, 15, 15, 5, 0); assert.ok(n.r < 0.75, `control negativo ${m}: una zona corrida 5 mm no debería parecerse (r = ${n.r.toFixed(2)})`);
  }
  // un valor no válido no rompe el dibujo
  await setState(page, 'm1.area.w', 0); await settle(page, 300); assert.ok((await medirSilueta(page)).parte > 0.05);
  noErrors(log, 'recuadro y escaneo'); await page.close();
});
