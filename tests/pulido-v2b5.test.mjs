/* v2.0b5 · pulido: detalle nuclear, mensajes de error, índice de secciones, artefactos de M1 antes y después, y miniatura de M0.
 * Cada prueba mira lo que una persona ve y lleva control negativo (D46). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, altoEstable, OUT } from './lib/harness.mjs';
import { proximidad, juntos, areaVisible } from './lib/banco.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LANGS = ['es', 'en'], VENTANAS = [[1351, 520], [1440, 900], [768, 1024], [1920, 1080], [2560, 1440]];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const abrir = async (n, w = 1440, h = 900, lang = 'es') => { const r = await openPage(browser, srv.url, { width: w, height: h, lang }); await goStage(r.page, n); await settle(r.page, 300); return r; };
const poner = async (page, o) => { for (const [k, v] of Object.entries(o)) await setState(page, k, v); await settle(page, 250); };
const texto = (page, sel) => page.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim());
const pix = (page, id) => page.evaluate(i => { const c = document.getElementById(i); return { w: c.width, h: c.height, p: Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) }; }, id);

/* ---------------------------------------------------------------- 1. Detalle nuclear */
const UMBRAL = 3;
/** Diferencia media por canal, de 0 a 255, entre la región extraída y la entrada del encoder dentro del núcleo central (radio de 2,8 µm, sin tocar su borde), en la imagen y en la
 * lupa. Con `liso`, mide lo que darían los discos lisos de antes: el mismo núcleo relleno de su color medio y reducido por promedio de área. */
const perdida = (page, liso = false) => page.evaluate(L => {
  const lee = id => { const c = document.getElementById(id); return { n: c.width, p: Float64Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) }; };
  const A = lee('m2p-ext'); let B = lee('m2p-enc'); const um = window.__pdia.state.m2.cfgMpp, d = (n, i) => (i + 0.5) / n - 0.5, campo = A.n * um;
  if (L) {
    const dentro = (x, y) => Math.hypot(d(A.n, x), d(A.n, y)) * campo < 4.6, m = [0, 0, 0]; let k = 0;
    for (let y = 0; y < A.n; y++) for (let x = 0; x < A.n; x++) if (Math.hypot(d(A.n, x), d(A.n, y)) * campo < 3) { k++; for (let c = 0; c < 3; c++) m[c] += A.p[(y * A.n + x) * 4 + c]; }
    for (let y = 0; y < A.n; y++) for (let x = 0; x < A.n; x++) if (dentro(x, y)) for (let c = 0; c < 3; c++) A.p[(y * A.n + x) * 4 + c] = m[c] / k;
    const q = A.n / B.n, r = { n: B.n, p: new Float64Array(B.n * B.n * 4) }; for (let y = 0; y < B.n; y++) for (let x = 0; x < B.n; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) s += A.p[((y * q + j) * A.n + x * q + i) * 4 + c]; r.p[(y * B.n + x) * 4 + c] = s / (q * q); } B = r;
  }
  const dif = (P, Q, f) => { let s = 0, k = 0; for (let y = 0; y < P.n; y++) for (let x = 0; x < P.n; x++) { if (Math.hypot(d(P.n, x), d(P.n, y)) * f > 2.8) continue; const o = (Math.floor(y * Q.n / P.n) * Q.n + Math.floor(x * Q.n / P.n)) * 4; for (let c = 0; c < 3; c++) s += Math.abs(P.p[(y * P.n + x) * 4 + c] - Q.p[o + c]); k += 3; } return s / k; };
  return { imagen: dif(A, B, campo), lupa: L ? 0 : dif(lee('m2p-ext-z'), lee('m2p-enc-z'), 16) };
}, liso);
test('1 · a 0,5 y a 1 µm/px se ve qué se pierde dentro del núcleo, en la imagen y en la lupa; con discos lisos no habría diferencia', async () => {
  const { page, log } = await abrir(3);
  for (const m of ['he', 'pap', 'ihc']) { await setState(page, 'modality', m); const v = [];
    for (const t of [0.5, 1]) { await poner(page, { 'm2.cfgTargetMpp': t }); const r = await perdida(page), n = await perdida(page, true); v.push(r.imagen);
      assert.ok(r.imagen > UMBRAL && r.lupa > UMBRAL, `${m} a ${t}: la diferencia no se ve ${JSON.stringify(r)}`); assert.ok(n.imagen < UMBRAL / 3, `control negativo ${m} a ${t}: con discos lisos la medida debe quedar bajo el umbral (${n.imagen.toFixed(2)})`); }
    assert.ok(v[1] > v[0] * 1.3, `${m}: a 1 µm/px debe perderse más que a 0,5 (${v})`); }
  assert.match(await texto(page, '#m2-sec-patch .m2p'), /simulado/i); noErrors(log, 'detalle'); await page.close();
});
test('1b · el detalle está fijo en µm: el mismo núcleo leído a 0,125 y reducido a la mitad es el leído a 0,25', async () => {
  const { page, log } = await abrir(3); await poner(page, { modality: 'he' }); const a = await pix(page, 'm2p-ext'); assert.equal(a.w, 448);
  await poner(page, { 'm2.cfgMpp': 0.125 }); const b = await pix(page, 'm2p-ext'); assert.equal(b.w, 896);
  const dif = dx => { let s = 0, k = 0; for (let y = 206; y < 242; y++) for (let x = 206; x < 242; x++) { if (Math.hypot(x - 223.5, y - 223.5) > 12) continue; let v = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) v += b.p[((2 * y + j) * 896 + 2 * (x + dx) + i) * 4 + 1]; s += Math.abs(v / 4 - a.p[(y * 448 + x) * 4 + 1]); k++; } return s / k; };
  assert.ok(dif(0) < 4, `el detalle cambia con el MPP (${dif(0).toFixed(1)})`); assert.ok(dif(3) > 12, `control negativo: con el núcleo corrido 0,75 µm debe señalarse (${dif(3).toFixed(1)})`);
  noErrors(log, 'detalle en µm'); await page.close();
});

/* ---------------------------------------------------------------- 2. Mensajes de error */
/** Nombres de programa en un texto: palabras con mayúscula intermedia, con punto entre letras o con índice entre corchetes */
const internos = s => (s.match(/\b[a-z]+[a-z0-9]*[A-Z]\w*|\b[a-z]\w*\.[a-z]\w*|\w+\[\d+\]/g) || []);
const errores = page => page.$$eval('#work2d .w2-err', e => e.filter(x => x.checkVisibility() && x.textContent.trim()).map(x => x.textContent.trim()));
test('2 · ningún mensaje de error visible usa nombres internos: cada campo de M1 y M2 con valores vacíos, cero, negativos y no enteros, y los dos JSON', async () => {
  for (const x of ['El MPP (mppWsi.x) debe ser un número mayor que 0.', 'Falta el downsample (downsamples[1]).', 'Valor inválido (zStepUm).', 'Valor inválido (ubicacion0.x).']) assert.ok(internos(x).length > 0, `control negativo: "${x}" debe señalarse`);
  assert.ok(internos('Valor inválido (areaMm.w)').length > 0 && internos('Falta «Ancho del área». Escribe 0,25 µm/px o 0.25.').length === 0);
  for (const lang of LANGS) for (const n of [2, 3]) {
    const { page, log } = await abrir(n, 1440, 900, lang); let vistos = 0;
    const grupos = n === 2 ? [{}] : [{ 'm2.mppSource': 'manual', 'm2.grupo': 'calib' }, { 'm2.grupo': 'pyr' }, { 'm2.grupo': 'reg', 'm2.sel.mode': 'fov' }, { 'm2.grupo': 'reg', 'm2.sel.mode': 'px', 'm2.cfgVista': 'rejilla' }];
    for (const g of grupos) { await poner(page, g);
      const campos = await page.$$eval('#work2d input[data-field]', e => e.filter(x => x.checkVisibility()).map(x => ({ path: x.dataset.field, rotulo: x.closest('.w2-field').querySelector('label, span').textContent.replace(/^\d+\.\s*|\?$/g, '').trim() })));
      for (const { path, rotulo } of campos) { const v0 = await page.evaluate(p => p.split('.').reduce((a, k) => a[k], window.__pdia.state), path);
        for (const v of [null, 0, -1, 0.5]) { await setState(page, path, v); await settle(page, 20); const es = await errores(page); vistos += es.length;
          for (const e of es) assert.deepEqual(internos(e), [], `${lang} ${path}=${v}: "${e}"`);
          if (v === null && es.length && /«|"/.test(es.join())) assert.ok(es.some(e => e.includes(rotulo)), `${lang} ${path}: ningún mensaje nombra el campo como en pantalla ("${rotulo}"): ${es}`); }
        await setState(page, path, v0); await settle(page, 20); assert.deepEqual(await errores(page), [], `${path}: queda un error con el valor bueno`); } }
    assert.ok(vistos > 15, `${lang}/${n}: solo se vieron ${vistos} mensajes`);
    // JSON pegado con campos que faltan o de otro tipo
    const [ta, imp, err, sec] = n === 2 ? ['m1-profile-json', 'm1-profile', 'm1-err-json', 'm1-sec-profile'] : ['m2-cfg-json', 'm2-cfg', 'm2-err-json', 'm2-cfg-json-d'];
    await page.evaluate(s => { document.getElementById(s).open = true; }, sec); await page.evaluate(i => document.querySelector(`[data-action="${i}-export"]`).click(), imp); const bueno = JSON.parse(await page.$eval(`#${ta}`, e => e.value));
    const prueba = async o => { await page.$eval(`#${ta}`, (e, v) => { e.value = v; }, typeof o === 'string' ? o : JSON.stringify(o)); await page.evaluate(i => document.querySelector(`[data-action="${i}-import"]`).click(), imp); await settle(page, 60); return texto(page, `#${err}`); };
    const raiz = n === 2 ? bueno : bueno.config, mal = Object.keys(raiz).filter(k => !['schema', 'version', 'color', 'mppSource', 'timingSource', 'etiqueta', 'compression', 'timing'].includes(k)); let nm = 0;
    for (const o of ['{', '{}', { ...bueno, version: 99 }, ...mal.map(k => { const c = { ...raiz, [k]: typeof raiz[k] === 'object' ? { ...raiz[k], x: -1, y: -1, w: -1, h: -1 } : k === 'nivel' ? 1.5 : 'x' }; return n === 2 ? c : { ...bueno, config: c }; })]) { const e = await prueba(o); if (e) nm++; assert.deepEqual(internos(e), [], `${lang} JSON: "${e}"`); assert.ok(!/esquema|schema/i.test(e)); }
    assert.ok(nm >= 7, `${lang}/${n}: solo ${nm} JSON dieron error`); assert.equal(await prueba(bueno), '', 'el JSON bueno no debe dar error');
    noErrors(log, `mensajes ${lang} ${n}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 3. Índice */
test('3 · el índice marca la sección que está arriba: cada una al llevarla al inicio y, en la última pantalla, la primera cuyo título se ve, que incluye la penúltima', async () => {
  for (const [w, h] of VENTANAS) for (const lang of w === 1440 || w === 768 ? LANGS : ['es']) for (const n of [2, 3]) {
    const { page, log } = await abrir(n, w, h, lang); await altoEstable(page); const k = `M${n - 1}/${w}/${lang}`, ids = await page.$$eval('#indice a', a => a.map(x => x.dataset.indice)), penultima = ids[ids.length - 2], marcadas = [];
    const llevar = i => page.evaluate(id => { const t = document.getElementById(id).getBoundingClientRect().top; if (innerWidth <= 980) window.scrollBy(0, t - document.getElementById('indice').getBoundingClientRect().bottom - 8); else { const v = document.getElementById('work2d'); v.scrollTop += t - v.getBoundingClientRect().top - 8; } }, i).then(() => settle(page, 120));
    const vigente = () => page.$$eval('#indice a[aria-current]', a => a.map(x => x.dataset.indice).join());
    /** La primera sección cuyo título queda a la vista, medida en la página */
    const arriba = async () => { const z = await areaVisible(page); return page.evaluate((S, a) => S.find(i => { const r = document.getElementById(i).querySelector('h3, summary').getBoundingClientRect(); return r.top >= a.top - 1 && r.bottom <= a.bottom; }), ids, z); };
    for (const id of ids.slice(0, -1)) { await llevar(id); const v = await vigente(), q = await arriba(); marcadas.push(v); assert.equal(v, q, `${k}: con ${q} arriba se marca ${v}`); }
    assert.equal(marcadas[marcadas.length - 1], penultima, `${k}: la penúltima no llega a marcarse`);
    await page.evaluate(() => { window.scrollTo(0, 1e6); document.getElementById('work2d').scrollTop = 1e6; }); await settle(page, 150); assert.equal(await vigente(), await arriba(), `${k}: última pantalla`);
    // control negativo: el detector distingue otra posición
    await llevar(ids[1]); assert.notEqual(await arriba(), penultima, 'control negativo'); noErrors(log, k); await page.close();
  }
});

/* ---------------------------------------------------------------- 4. M1: artefactos */
const ART = ['seams', 'banding', 'strips', 'cast'];
/** Correlación de los tonos de dos imágenes del mismo tamaño, con la segunda corrida `dx` píxeles */
const parecido = (a, b, dx = 0) => { const u = [], v = []; for (let y = 2; y < a.h - 2; y += 2) for (let x = 2; x < a.w - 2 - dx; x += 2) { u.push(a.p[(y * a.w + x) * 4 + 1]); v.push(b.p[(y * a.w + x + dx) * 4 + 1]); } const m = z => z.reduce((s, q) => s + q, 0) / z.length, mu = m(u), mv = m(v); let uv = 0, uu = 0, vv = 0; u.forEach((q, i) => { uv += (q - mu) * (v[i] - mv); uu += (q - mu) ** 2; vv += (v[i] - mv) ** 2; }); return uv / Math.sqrt(uu * vv); };
const distintos = (a, b) => { let n = 0; for (let i = 0; i < a.p.length; i += 4) if (a.p[i] !== b.p[i] || a.p[i + 1] !== b.p[i + 1] || a.p[i + 2] !== b.p[i + 2]) n++; return n; };
test('4 · artefactos de M1: antes y después son la misma zona; sin artefactos son iguales y cada interruptor cambia solo el después, y su cifra', async () => {
  for (const lang of LANGS) for (const m of ['he', 'pap', 'ihc']) {
    const { page, log } = await abrir(2, 1440, 900, lang); await poner(page, { modality: m, 'm1.zPlanes': 1 }); const antes = await pix(page, 'm1-art-antes'), dos = async () => [await pix(page, 'm1-art-antes'), await pix(page, 'm1-art-despues')];
    assert.equal(await page.$$eval('#m1-sec-art canvas', e => e.length), 2, 'un recorte con dos vistas'); let [a, d] = await dos(); assert.equal(distintos(a, d), 0, `${m}: sin artefactos deben ser iguales`);
    const kpi = () => page.evaluate(() => ['seams', 'banding', 'strips', 'lap', 'cast'].map(k => document.getElementById(`m1a-k-${k}`).textContent)); assert.deepEqual(await kpi(), ['-', '-', '-', '-', '-']);
    for (const k of ART) {
      await poner(page, { [`m1.${k}`]: true }); [a, d] = await dos(); assert.equal(distintos(a, antes), 0, `${k}: cambió el antes`); assert.ok(distintos(a, d) > 1000, `${k}: el después no cambia (${distintos(a, d)})`);
      const r = parecido(a, d); assert.ok(r > 0.75, `${m}/${k}: no son la misma zona (r = ${r.toFixed(2)})`); assert.ok(parecido(a, d, 40) < 0.7 && parecido(a, d, 40) < r - 0.2, `control negativo: con el recorte corrido 40 px debe señalarse (${parecido(a, d, 40).toFixed(2)})`);
      const q = await kpi(); ['seams', 'banding', 'strips', 'cast'].forEach((o, i) => assert.equal(q[i < 3 ? i : 4] !== '-', o === k, `${k}: cifra de ${o} = ${q}`)); if (k === 'strips') { const [s, b] = q[3].replace(/[.,]/g, '').split('→').map(Number); assert.ok(b < s / 2, q[3]); assert.equal(await page.$$eval('#m1-art-despues-m rect', e => e.length), parseInt(q[2], 10)); }
      await poner(page, { [`m1.${k}`]: false });
    }
    // activar uno no cambia cómo sale otro: los campos desenfocados son los mismos con y sin costuras
    const rojos = () => page.$eval('#m1-art-despues-m', e => e.innerHTML); await poner(page, { 'm1.strips': true }); const solo = await rojos(); await poner(page, { 'm1.seams': true, 'm1.banding': true }); assert.equal(await rojos(), solo); assert.ok(solo.includes('rect'));
    noErrors(log, `artefactos ${lang} ${m}`); await page.close();
  }
});
test('4b · los interruptores y el recorte se ven a la vez, sin desbordes, en las cinco ventanas, en ES y EN', async () => {
  for (const [w, h] of VENTANAS) for (const lang of LANGS) {
    const { page, log } = await abrir(2, w, h, lang); await altoEstable(page); for (const k of ART) await setState(page, `m1.${k}`, true); await settle(page, 300);
    for (const plegado of w > 980 ? [false, true] : [false]) { if (plegado) { await page.evaluate(() => window.__pdia.ui.plegarApoyo(true)); await settle(page, 400); }
      const r = await juntos(page, 'm1-sec-art'), tag = `${w}/${lang}/${plegado}`; assert.ok(r.ok, `${tag}: ${JSON.stringify(r)}`); if (h > 520) await proximidad(page, 'm1-sec-art', tag);
      const g = await page.evaluate(() => { const b = document.getElementById('m1-sec-art'), R = b.getBoundingClientRect(), c = [...b.querySelectorAll('canvas')].map(e => e.getBoundingClientRect()); return { ancho: c.map(q => q.width), asp: c.map(q => q.width / q.height), fila: Math.abs(c[0].top - c[1].top), sale: [...b.querySelectorAll('figcaption, figcaption *, .kpi, .kpi *, .toggle-row *, .kpi-note')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > R.right + 0.5 || q.left < R.left - 0.5); }).length }; });
      assert.equal(g.sale, 0, `${tag}: texto desbordado`); assert.ok(g.fila < 1 && Math.abs(g.ancho[0] - g.ancho[1]) < 1 && g.ancho[0] >= 180, `${tag}: ${JSON.stringify(g)}`); }
    if (w === 1351 && lang === 'es') { const n = await juntos(page, 'm1-sec-art', '#m1-sec-art .banco-simwrap{min-height:420px}'); assert.ok(!n.ok, `control negativo: ${JSON.stringify(n)}`); }
    noErrors(log, `proximidad artefactos ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 5. M0: miniatura de la consecuencia */
test('5 · M0: con un fallo elegido se ve lo que recibe el eslabón, sin y con el fallo; sin fallo no hay miniatura', async () => {
  const media = a => a.p.reduce((s, v, i) => (i % 4 === 3 ? s : s + v), 0) / (a.p.length * 0.75), g = (a, x, y) => a.p[(y * a.w + x) * 4 + 1], lap = a => { let s = 0, n = 0; for (let y = 1; y < a.h - 1; y++) for (let x = 1; x < a.w - 1; x++) { s += (g(a, x - 1, y) + g(a, x + 1, y) + g(a, x, y - 1) + g(a, x, y + 1) - 4 * g(a, x, y)) ** 2; n++; } return s / n; };
  /** Diámetro del núcleo central en píxeles, por área: los más oscuros que un punto entre su media y el citoplasma que lo rodea. `R` es el radio con que se busca. */
  const nucleo = (a, R) => { const c = (a.w - 1) / 2, en = (r0, r1) => { const v = []; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const q = Math.hypot(x - c, y - c); if (q >= r0 && q < r1) v.push(g(a, x, y)); } return v; }, m = v => v.reduce((s, x) => s + x, 0) / v.length, n = m(en(0, R * 0.7)), z = m(en(R * 1.25, R * 1.5)); return 2 * Math.sqrt(en(0, R * 1.25).filter(v => v < z - 0.35 * (z - n)).length / Math.PI); };
  const rojo = a => { let n = 0; for (let i = 0; i < a.p.length; i += 4) if (a.p[i] > 150 && a.p[i + 1] < 60) n++; return n; };
  for (const lang of LANGS) for (const [w, h] of [[1440, 900], [1351, 520], [768, 1024]]) {
    const { page, log } = await abrir(1, w, h, lang), k = `${lang}/${w}`, ve = () => page.$eval('#m0-cons', e => e.checkVisibility() && e.getBoundingClientRect().height > 0), textos = new Set(); assert.equal(await ve(), false, `${k}: sin fallo no debe haber miniatura`);
    for (const m of w === 1440 ? ['he', 'pap', 'ihc'] : ['he']) for (const c of ['scanner', 'blur', 'stain', 'center']) {
      await poner(page, { modality: m, 'm0.cause': c }); assert.ok(await ve(), `${k}/${c}`); const a = await pix(page, 'm0-cons-a'), b = await pix(page, 'm0-cons-b'), t = `${k}/${m}/${c}`; textos.add(await texto(page, '#m0-cons-t'));
      if (c === 'center') { assert.ok(Math.abs(rojo(b) / rojo(a) - 2.5) < 0.05, `${t}: ${rojo(a)} y ${rojo(b)}`); continue; }
      assert.ok(distintos(a, b) > a.w * a.h * 0.3 && distintos(a, a) === 0, `${t}: las dos miniaturas son iguales`); const n = nucleo(a, 18); assert.ok(n >= 30 && n <= 38, `${t}: núcleo de ${n} px`);
      if (c === 'scanner') assert.ok(Math.abs(nucleo(b, 9) / n - 0.5) < 0.06, `${t}: el núcleo pasa de ${n} a ${nucleo(b, 9)} px`); if (c === 'blur') assert.ok(lap(b) < lap(a) / 10, `${t}: no está desenfocada`); if (c === 'stain') { assert.ok(media(b) < media(a) - 15, `${t}: no es más oscura`); assert.ok(Math.abs(nucleo(b, 18) - n) <= 3, `${t}: cambió la forma`); }
      const q = await page.evaluate(() => { const f = document.getElementById('m0-cons'), R = f.parentElement.getBoundingClientRect(); return { sale: [...f.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > R.right + 0.5 || r.left < R.left - 0.5); }).length, lado: document.getElementById('m0-cons-b').getBoundingClientRect().width, bajo: f.getBoundingClientRect().top - f.previousElementSibling.getBoundingClientRect().bottom, sim: /simulad|simulated/i.test(f.innerText) }; }); assert.ok(q.sale === 0 && q.lado >= 50 && q.bajo >= 3 && q.bajo < 16 && q.sim, `${t}: ${JSON.stringify(q)}`);
    }
    assert.equal(textos.size, 4); await poner(page, { 'm0.cause': 'none' }); assert.equal(await ve(), false); noErrors(log, `miniatura ${k}`); await page.close();
  }
});
