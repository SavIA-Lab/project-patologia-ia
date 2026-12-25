/* v2.0b4, entrega B · bancos de M2 sobre la configuración del parche y el caso de fallo de dos escáneres.
 * Las cifras se comparan con el motor, llamado aquí con los mismos datos, y las imágenes, con sus propios píxeles. Cada prueba lleva control negativo (D46). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import * as P from '../src/engine/patch-math.js';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';
import { proximidad, juntos } from './lib/banco.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LANGS = ['es', 'en'], VENTANAS = [[1351, 520], [1440, 900], [768, 1024]];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const abrir = async (w = 1440, h = 900, lang = 'es') => { const r = await openPage(browser, srv.url, { width: w, height: h, lang }); await goStage(r.page, 3); await settle(r.page, 400); return r; };
const texto = (page, sel) => page.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim());
const visible = (page, sel) => page.$eval(sel, e => e.checkVisibility() && e.getBoundingClientRect().height > 0);
const pulsar = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel).then(() => settle(page, 250));
/** Fija valores del estado. La extracción es un resultado: para tener una de N px se escribe el MPP objetivo que la produce, después de lo demás. */
const poner = async (page, { 'm2.cfg.ext': ext, ...o }) => {
  for (const [k, v] of Object.entries(o)) await setState(page, k, v);
  if (ext) { await setState(page, 'm2.cfgTargetMpp', await page.evaluate(e => { const m = window.__pdia.state.m2; return e * m.mpp.x * m.pyr.ds[m.cfg.level] / m.cfg.enc; }, ext)); assert.equal(await page.evaluate(() => window.__pdia.state.m2.cfg.ext), ext); }
  await settle(page, 250);
};
const ini = { 'm2.cfgMpp': 0.25, 'm2.cfg.level': 0, 'm2.cfg.ext': 640, 'm2.cfg.tile': null, 'm2.cfg.enc': 224, 'm2.cfg.stride': 640, 'm2.cfg.border': 'descartar' };

/** Diferencia media por canal entre el lienzo `b` y el promedio de área del lienzo `a` al tamaño de `b`, calculado aquí y no con el código del curso. `dx` corre `a` (control negativo). */
const vieneDe = (page, a, b, dx = 0) => page.evaluate((A, B, D) => {
  const lee = id => { const c = document.getElementById(id); return { n: c.width, p: c.getContext('2d').getImageData(0, 0, c.width, c.height).data }; }, s = lee(A), q = lee(B), k = s.n / q.n; let dif = 0, var_ = 0;
  for (let y = 0; y < q.n; y += 3) for (let x = 0; x < q.n; x += 3) for (let c = 0; c < 3; c++) {
    let v = 0, w = 0; for (let j = Math.floor(y * k); j < Math.min(s.n, Math.ceil((y + 1) * k)); j++) for (let i = Math.floor(x * k); i < Math.min(s.n, Math.ceil((x + 1) * k)); i++) { const f = (Math.min((y + 1) * k, j + 1) - Math.max(y * k, j)) * (Math.min((x + 1) * k, i + 1) - Math.max(x * k, i)); v += s.p[(j * s.n + (i + D) % s.n) * 4 + c] * f; w += f; }
    dif += Math.abs(v / w - q.p[(y * q.n + x) * 4 + c]); var_++;
  }
  return dif / var_;
}, a, b, dx);
const lados = page => page.evaluate(() => ['ext', 'tile', 'enc'].map(k => document.getElementById(`m2p-${k}`).width));

test('P1 · la cadena: 640 px a 0,25 µm/px y entrada de 224 dan 160 µm y 0,714 µm/px; el tile sale de la región extraída y la entrada del encoder, del tile', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), c = lang === 'es' ? ',' : '.'; await poner(page, ini); const cap = k => texto(page, `#m2p-${k}-cap`);
    assert.match(await cap('ext'), new RegExp(`640 × 640 px.*0\\${c}25 µm/px.*160 µm`)); assert.match(await cap('enc'), new RegExp(`224 × 224 px.*0\\${c}714 µm/px.*160 µm`)); assert.match(await cap('tile'), new RegExp(`640 × 640 px.*0\\${c}25 µm/px.*160 µm`));
    assert.deepEqual(await lados(page), [640, 640, 224], 'los lienzos guardan los píxeles de verdad');
    assert.ok(await vieneDe(page, 'm2p-ext', 'm2p-enc') < 0.6, 'la entrada del encoder no sale de la región extraída'); assert.ok(await vieneDe(page, 'm2p-ext', 'm2p-enc', 60) > 3, 'control negativo: con la región corrida debe señalarse');
    // con un tile propio hay dos remuestreos, y el segundo parte del tile
    await poner(page, { 'm2.cfg.tile': 100 }); assert.deepEqual(await lados(page), [640, 100, 224]); assert.ok(await vieneDe(page, 'm2p-ext', 'm2p-tile') < 0.6);
    const color = await page.evaluate(() => { const c = document.getElementById('m2p-enc'), p = c.getContext('2d').getImageData(0, 0, 224, 224).data, s = document.getElementById('m2p-tile').getContext('2d').getImageData(0, 0, 100, 100).data; let d = 0; for (let y = 0; y < 224; y += 5) for (let x = 0; x < 224; x += 5) { const i = Math.floor((x + 0.5) * 100 / 224), j = Math.floor((y + 0.5) * 100 / 224); if (Math.floor(x * 100 / 224) === Math.ceil((x + 1) * 100 / 224) - 1 && Math.floor(y * 100 / 224) === Math.ceil((y + 1) * 100 / 224) - 1) d = Math.max(d, Math.abs(p[(y * 224 + x) * 4] - s[(j * 100 + i) * 4])); } return d; });
    assert.ok(color <= 1, `la entrada del encoder no sale del tile (${color})`); assert.match(await texto(page, '#m2p-avisos'), /tile/); assert.ok(await visible(page, '#m2p-avisos'));
    // la lupa enseña los píxeles: con menos píxeles, menos tonos distintos en la misma zona
    await poner(page, ini); const tonos = await page.evaluate(() => ['ext', 'enc'].map(k => { const z = document.getElementById(`m2p-${k}-z`), p = z.getContext('2d').getImageData(0, 48, 96, 1).data; let n = 1; for (let i = 4; i < p.length; i += 4) if (p[i] !== p[i - 4] || p[i + 1] !== p[i - 3]) n++; return n; })); assert.ok(tonos[1] >= 3, JSON.stringify(tonos));
    assert.equal(await page.$eval('#m2-sec-patch .m2p', e => /simulado|simulated/i.test(e.innerText)), true); noErrors(log, `cadena ${lang}`); await page.close();
  }
});

/** Parte del dibujo de la rejilla con trama ámbar (solape), velada (sin leer), con relleno y con el borde carmesí del parche extraído */
const rejilla = page => page.evaluate(() => {
  const c = document.getElementById('m2p-rej'), p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = p.length / 4, r = { solape: 0, relleno: 0, parche: 0 };
  for (let i = 0; i < p.length; i += 4) { const [R, G, B] = [p[i], p[i + 1], p[i + 2]]; if (R > 200 && G > 95 && G < 150 && B < 60) r.solape++; if (Math.abs(R - 203) < 4 && Math.abs(G - 213) < 4 && Math.abs(B - 225) < 4) r.relleno++; if (Math.abs(R - 190) < 8 && G < 40 && Math.abs(B - 60) < 12) r.parche++; }
  for (const k in r) r[k] /= n; r.ley = Object.fromEntries(['parche', 'vecino', 'solape', 'sin', 'relleno', 'borde'].map(k => [k, !document.getElementById(`m2p-ley-${k}`).hidden])); return r;
});
test('P2 · la rejilla: sin solape a 640, con solape a 320 y huecos a 960; la política de borde se ve; las cifras son las del motor', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), W = 120000, H = 80000, limpio = s => s.replace(/[.,](?=\d{3})/g, '');
    const cifras = async o => { const c = { ...ini, ...o }, q = P.numeroTiles(W, H, c['m2.cfg.ext'], c['m2.cfg.stride'], c['m2.cfg.border']); assert.equal(limpio(await texto(page, '#m2p-k-n')), `${q.total} (${q.nx} × ${q.ny})`); const b = c['m2.cfg.border'] === 'rellenar' ? q.pxRelleno : q.pxSinCubrir; assert.equal(limpio(await texto(page, '#m2p-k-borde')), `${b.x} × ${b.y} px`); };
    await poner(page, ini); const a = await rejilla(page); await cifras({}); assert.ok(a.solape < 0.001 && !a.ley.solape && a.ley.sin && a.parche > 0.005, JSON.stringify(a)); assert.match(await texto(page, '#m2p-k-sol'), /^0 %/);
    await poner(page, { 'm2.cfg.stride': 320 }); const b = await rejilla(page); await cifras({ 'm2.cfg.stride': 320 }); assert.ok(b.solape > 0.1 && b.ley.solape && !b.ley.sin, `solape: ${JSON.stringify(b)}`); assert.match(await texto(page, '#m2p-k-sol'), /^50 %/);
    await poner(page, { 'm2.cfg.stride': 960 }); const c = await rejilla(page); await cifras({ 'm2.cfg.stride': 960 }); assert.ok(c.solape < 0.001 && c.ley.sin && !c.ley.solape, JSON.stringify(c)); assert.match(await texto(page, '#m2p-k-sol'), /320 px/); assert.ok(await visible(page, '#m2p-avisos'));
    // los huecos: entre dos parches vecinos el dibujo está velado; dentro de un parche, no
    const velo = await page.evaluate(() => { const c = document.getElementById('m2p-rej'), g = c.getContext('2d'), L = c.width; const col = []; for (let x = 4; x < L; x += 2) { const p = g.getImageData(x, 0, 1, L).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] < 235 && p[i] > 150 && p[i + 2] > p[i] + 4) n++; col.push(n / L); } let tramos = 0, d = false; for (const v of col) { const s = v > 0.3; if (s && !d) tramos++; d = s; } return tramos; }); assert.ok(velo >= 2, `no se ven los huecos (${velo} franjas)`);
    // borde: rellenar añade píxeles que no son lámina; la última ventana cierra el borde y se solapa
    await poner(page, { ...ini, 'm2.cfg.border': 'rellenar' }); const r = await rejilla(page); await cifras({ 'm2.cfg.border': 'rellenar' }); assert.ok(r.relleno > 0.02 && r.ley.relleno && !r.ley.sin, JSON.stringify(r)); assert.ok(a.relleno < 0.002, 'control negativo: sin relleno la medida debe dar cero');
    await poner(page, { 'm2.cfg.border': 'ultima-ventana' }); const u = await rejilla(page); await cifras({ 'm2.cfg.border': 'ultima-ventana' }); assert.ok(u.solape > 0.01 && u.ley.solape && !u.ley.sin, JSON.stringify(u));
    noErrors(log, `rejilla ${lang}`); await page.close();
  }
});

test('P3 · las tres imágenes y la rejilla son la misma escena: cambiar el tamaño o el nivel no cambia las células, solo cuántas entran', async () => {
  const { page, log } = await abrir();
  /** Correlación entre el centro de la región extraída y el mismo trozo de tejido en la rejilla */
  const parecido = dx => page.evaluate(d => {
    const e = document.getElementById('m2p-ext'), r = document.getElementById('m2p-rej'), st = window.__pdia.state.m2, N = 30, ds = st.pyr.ds[st.cfg.level], W = Math.floor(st.pyr.w0 / ds), H = Math.floor(st.pyr.h0 / ds), E = st.cfg.ext, S = st.cfg.stride, nx = Math.floor((W - E) / S) + 1, ny = Math.floor((H - E) / S) + 1;
    const x0 = Math.max(0, nx - 3) * S, y0 = Math.max(0, ny - 3) * S, lado = Math.max(W - x0, H - y0) * 1.08, k = r.width / lado, ox = W + lado * 0.05 - lado, oy = H + lado * 0.05 - lado, sx = ((nx - 2) * S - ox) * k, sy = ((ny - 2) * S - oy) * k, q = E * k;
    const lee = (c, x, y, w) => { const t = document.createElement('canvas'); t.width = t.height = N; const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x + w * 0.1, y + w * 0.1, w * 0.8, w * 0.8, 0, 0, N, N); const p = g.getImageData(0, 0, N, N).data; return Array.from({ length: N * N }, (_, i) => p[i * 4 + 1]); };
    const a = lee(e, 0, 0, E), b = lee(r, sx + d * q, sy, q), m = v => v.reduce((s, x) => s + x, 0) / v.length, ma = m(a), mb = m(b); let ab = 0, aa = 0, bb = 0; a.forEach((x, i) => { ab += (x - ma) * (b[i] - mb); aa += (x - ma) ** 2; bb += (b[i] - mb) ** 2; }); return ab / Math.sqrt(aa * bb);
  }, dx);
  for (const m of ['he', 'pap', 'ihc']) for (const [lv, ext] of [[0, 640], [0, 300], [1, 256]]) { await setState(page, 'modality', m); await poner(page, { 'm2.cfg.level': lv, 'm2.cfg.ext': ext, 'm2.cfg.stride': ext }); const r = await parecido(0); assert.ok(r > 0.75, `${m} nivel ${lv} ${ext} px: la rejilla no muestra la región extraída (r = ${r.toFixed(2)})`); }
  await setState(page, 'modality', 'he'); await poner(page, ini); assert.ok(await parecido(0.35) < 0.4, 'control negativo: un trozo corrido no debe parecerse');
  // el centro de la escena es el mismo a cualquier tamaño: 80 µm vistos con 320 px o recortados de 640 px
  const centro = async () => page.evaluate(() => { const c = document.getElementById('m2p-ext'), n = c.width, p = c.getContext('2d').getImageData(n / 2 - 100, n / 2 - 100, 200, 200).data; return Array.from(p.filter((_, i) => i % 4 === 0)); });
  const a = await centro(); await poner(page, { 'm2.cfg.ext': 320 }); const b = await centro(); assert.ok(a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length < 0.5, 'al cambiar la extracción cambiaron las células');
  noErrors(log, 'escena común'); await page.close();
});

test('P4 · píxel no cuadrado por ejes; tamaños que no se dibujan con mensaje y cifras; valores no válidos sin cifras', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), c = lang === 'es' ? ',' : '.';
    await poner(page, { ...ini, 'm2.mppSource': 'manual', 'm2.mpp': { x: 0.25, y: 0.3 } }); assert.match(await texto(page, '#m2p-ext-cap'), new RegExp(`0\\${c}25 × 0\\${c}3 µm/px.*160 × 192 µm`)); assert.match(await texto(page, '#m2p-avisos'), lang === 'es' ? /MPP en x/ : /MPP in x/); assert.ok(await visible(page, '#m2p-avisos'));
    await poner(page, { 'm2.mpp': { x: 0.25, y: 0.25 } }); assert.equal(await page.$eval('#m2p-avisos', e => e.hidden), true, 'control negativo: con píxel cuadrado no hay aviso');
    await poner(page, { 'm2.cfg.ext': 3000, 'm2.cfg.stride': 3000 }); for (const k of ['ext', 'tile', 'enc']) assert.match(await texto(page, `#m2p-${k}-no`), /2[.,]048/); assert.match(await texto(page, '#m2p-ext-cap'), /750 µm/); assert.ok((await rejilla(page)).parche > 0.005, 'la rejilla se sigue viendo');
    await poner(page, { ...ini, 'm2.cfg.enc': 4000 }); assert.equal(await page.$eval('#m2p-ext-no', e => e.hidden), true); assert.equal(await page.$eval('#m2p-enc-no', e => e.hidden), false);
    for (const [k, v] of [['m2.cfgTargetMpp', 0], ['m2.cfgMpp', null], ['m2.cfg.stride', null], ['m2.cfg.tile', 0], ['m2.cfg.enc', 0.5]]) { await poner(page, ini); await poner(page, { [k]: v }); assert.ok(await visible(page, '#m2-err-cfg'), `${k}: sin mensaje`); assert.equal(await texto(page, '#m2p-k-n'), '-'); assert.equal(await page.$eval('#m2-calc-out', e => e.innerHTML), '', `${k}: queda un resultado viejo`); assert.ok(!/tamano|entradaEncoder|mppO/.test(await texto(page, '#m2-err-cfg')), 'el mensaje usa nombres internos'); assert.equal(await page.$eval('#m2-ver-pir', e => e.disabled), true); assert.equal(await page.$$eval('#m2-sec-patch .banco-live .prov', e => e.filter(x => x.offsetParent).length), 0); }
    // ningún parche entero en el nivel: se dice, y no se dibuja uno falso
    await poner(page, { ...ini, 'm2.cfg.level': 3, 'm2.cfg.ext': 5000, 'm2.cfg.stride': 5000 }); assert.match(await texto(page, '#m2p-rej-cap'), lang === 'es' ? /ningún parche/ : /No whole patch/); const v = await rejilla(page); assert.ok(v.parche < 0.0005 && !v.ley.parche, JSON.stringify(v));
    await poner(page, ini); assert.match(await texto(page, '#m2p-enc-cap'), /224 × 224/); assert.equal(await page.$eval('#m2-sec-patch', e => e.classList.contains('inval')), false);
    noErrors(log, `límites ${lang}`); await page.close();
  }
});

test('P5 · "Ver en la pirámide" deja la región en tamaño digital fijo con los px y el nivel del parche, dentro de la lámina, y lleva al banco; el JSON va plegado y vuelve igual', async () => {
  for (const [w, h] of [[1351, 520], [768, 1024]]) for (const lang of LANGS) {
    const { page, log } = await abrir(w, h, lang); await poner(page, { 'm2.cfg.level': 2, 'm2.cfg.ext': 512, 'm2.cfg.stride': 512, 'm2.sel.x': 119000, 'm2.sel.y': 500 });
    const s0 = await page.evaluate(() => ({ ...window.__pdia.state.m2.sel })); assert.ok(s0.mode === 'fov' && s0.level !== 2, 'control negativo: antes de pulsar la región es otra');
    await pulsar(page, '#m2-ver-pir'); await settle(page, 300); const s = await page.evaluate(() => ({ ...window.__pdia.state.m2.sel, grupo: window.__pdia.state.m2.grupo }));
    assert.deepEqual([s.mode, s.px, s.level, s.grupo], ['px', 512, 2, 'reg']); assert.ok(s.x + 512 * 16 <= 120000 && s.y === 500, JSON.stringify(s)); assert.match(await texto(page, '#m2e-k-px'), /512 × 512 px/); assert.match(await texto(page, '#m2e-k-nivel'), /^2/); assert.match((await texto(page, '#m2e-k-ext')).replace(/[.,]/g, ''), /8192 × 8192/);
    const y = await page.evaluate(() => document.getElementById('m2-sec-pyramid').getBoundingClientRect().top - (innerWidth <= 980 ? document.getElementById('indice').getBoundingClientRect().bottom : document.getElementById('work2d').getBoundingClientRect().top)); assert.ok(y > -2 && y < 30, `no lleva a la pirámide (${y})`);
    assert.equal(await page.$$eval('canvas', e => e.filter(c => c.getContext('webgl2') || c.getContext('webgl')).length), 1, 'no se añade otro renderizador');
    if (w === 768) { noErrors(log, `pirámide ${w} ${lang}`); await page.close(); continue; }
    assert.equal(await page.$eval('#m2-cfg-json-d', e => e.open), false); await pulsar(page, '#m2-cfg-json-d summary'); assert.ok((await texto(page, '#m2-cfg-json-d .w2-sub')).length > 30); await pulsar(page, '[data-action="m2-cfg-export"]');
    const j = await page.$eval('#m2-cfg-json', e => e.value); await poner(page, { 'm2.cfg.ext': 100, 'm2.cfg.level': 0 }); await pulsar(page, '[data-action="m2-cfg-import"]'); assert.deepEqual(await page.evaluate(() => { const c = window.__pdia.state.m2.cfg; return [c.level, c.ext, c.tile, c.enc, c.stride, c.border]; }), [2, 512, null, 224, 512, 'descartar']); assert.equal(JSON.parse(j).config.nivel, 2); assert.match(await texto(page, '#m2p-ext-cap'), /512 × 512/, 'tras importar la figura no se redibujó');
    noErrors(log, `pirámide ${w} ${lang}`); await page.close();
  }
});

test('P6 · la calculadora: MPP original, MPP objetivo y tamaño del encoder dan el tamaño de extracción, y dice que es con resize', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), n = () => texto(page, '#m2-calc-out .m2q-n'), todo = () => texto(page, '#m2-calc-out'), es = lang === 'es', ext = () => page.evaluate(() => window.__pdia.state.m2.cfg.ext);
    // al entrar solo se piden tres datos, y el resultado está a la vista
    assert.equal(await page.$$eval('#m2-sec-patch .banco-controls input', e => e.filter(x => x.offsetParent).length), 3); assert.equal(await n(), '448 × 448 px'); assert.match(await todo(), /resize/); assert.match(await todo(), /crop/); assert.match(await todo(), es ? /224 × 0,5 \/ 0,25 = 448/ : /224 × 0\.5 \/ 0\.25 = 448/);
    for (const [mpp, obj, enc, modo] of [[0.25, 0.5, 256, 'down'], [0.2528, 0.5, 224, 'down'], [0.5, 0.5, 224, 'same'], [0.5, 0.25, 224, 'up'], [0.25, 1, 384, 'down']]) {
      await poner(page, { 'm2.cfgMpp': mpp, 'm2.cfgTargetMpp': obj, 'm2.cfg.enc': enc }); const e = Math.round(enc * obj / mpp); assert.equal((await n()).replace(/[.,]/g, ''), `${e} × ${e} px`, `${mpp}/${obj}/${enc}`); assert.equal(await ext(), e); assert.equal(await page.$eval('#m2p-ext', c => c.width), e, 'la figura no sigue al resultado');
      assert.match(await todo(), { down: es ? /redúcelos con resize/ : /resize them down/, same: es ? /No hace falta resize/ : /No resize needed/, up: es ? /amplíalos con resize.*no añade detalle/ : /resize them up.*adds no detail/ }[modo]);
    }
    // los botones de aumento aproximado escriben el MPP; el MPP original es el de la lámina en todo M2, en los dos sentidos
    await pulsar(page, '[data-set="m2.cfgMpp"][data-value="0.25"]'); await pulsar(page, '[data-set="m2.cfgTargetMpp"][data-value="1"]'); await poner(page, { 'm2.cfg.enc': 224 }); assert.equal(await n(), '896 × 896 px'); assert.match(await texto(page, '[data-set="m2.cfgMpp"][data-value="0.25"]'), /^40×$/); assert.match(await texto(page, '#m2-sec-patch .m2q-f .w2-gl'), es ? /aprox/ : /Approx/);
    await poner(page, { 'm2.cfgMpp': 0.5 }); assert.deepEqual(await page.evaluate(() => [window.__pdia.state.m2.mppSource, window.__pdia.state.m2.mpp.x, window.__pdia.state.m2.mpp.y]), ['manual', 0.5, 0.5]);
    await poner(page, { 'm2.mpp.x': 0.25, 'm2.mpp.y': 0.25 }); assert.equal(await page.$eval('#f-m2-cfgMpp', e => e.value), '0.25'); assert.equal(await n(), '896 × 896 px');
    // el stride sigue al parche mientras sean iguales, y deja de seguirlo si se cambia
    const stride = () => page.evaluate(() => window.__pdia.state.m2.cfg.stride); assert.equal(await stride(), 896); await poner(page, { 'm2.cfg.stride': 200, 'm2.cfgTargetMpp': 0.5 }); assert.equal(await stride(), 200); assert.equal(await ext(), 448);
    // en otro nivel se cuenta con el MPP de ese nivel, y se dice
    await poner(page, { 'm2.cfg.level': 1, 'm2.cfgTargetMpp': 2 }); assert.equal(await n(), '448 × 448 px'); assert.match(await todo(), es ? /nivel 1 \(1 µm\/px\)/ : /level 1 \(1 µm\/px\)/);
    // el error de la captura: un MPP escrito en el tamaño del encoder
    await poner(page, { 'm2.cfg.enc': 0.5 }); assert.match(await texto(page, '#m2-err-cfg'), es ? /píxeles enteros.*campo 2/ : /whole number of pixels.*field 2/); await poner(page, { 'm2.cfg.enc': 224 }); assert.equal(await page.$eval('#m2-err-cfg', e => e.textContent), '', 'control negativo: con un tamaño válido no queda mensaje');
    noErrors(log, `calculadora ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- caso de fallo */
/** Marcas del caso de fallo, medidas en la página: barra y recuadro como parte del ancho de su imagen, y centro del recuadro */
const marcas = page => page.evaluate(() => Object.fromEntries(['a', 'b', 'c'].map(k => { const c = document.getElementById(`m2-fail-${k}`), r = c.getBoundingClientRect(), b = c.parentElement.querySelector('.m2-barra'), q = b.getBoundingClientRect(), e = document.getElementById(`m2-fail-${k}-campo`), z = e && !e.hidden ? e.getBoundingClientRect() : null; return [k, { barra: q.width / r.width, texto: b.innerText, lado: r.width, campo: z && { w: z.width / r.width, h: z.height / r.height, cx: (z.left + z.width / 2 - r.left) / r.width, cy: (z.top + z.height / 2 - r.top) / r.height, borde: getComputedStyle(e).borderTopStyle } }]; })));
test('F1 · caso de fallo: la barra mide 10 µm a la escala de cada imagen, el recuadro de B es el campo de A, y la corrección se parece a B', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang);
    for (const [a, b, px] of [[0.25, 0.5, 224], [0.25, 0.3, 256], [0.5, 0.25, 224], [0.22, 0.88, 300]]) {
      await poner(page, { 'm2.fail.mppA': a, 'm2.fail.mppB': b, 'm2.fail.px': px }); const m = await marcas(page), fix = P.tamanoParcheParaMpp(px, b, a).redondeado.x, campo = { a: px * a, b: px * b, c: fix * a }, tag = `${a}/${b}/${px}`;
      for (const k of ['a', 'b', 'c']) { assert.equal(m[k].texto, '10 µm'); assert.ok(Math.abs(m[k].barra - 10 / campo[k]) < 0.006, `${tag} ${k}: la barra mide ${(m[k].barra * campo[k]).toFixed(2)} µm`); }
      const [mayor, menor] = b > a ? ['b', 'a'] : ['a', 'b'], z = m[mayor].campo; assert.ok(z && !m[menor].campo && z.borde === 'dashed', `${tag}: recuadro`); assert.ok(Math.abs(z.w - campo[menor] / campo[mayor]) < 0.01 && Math.abs(z.h - z.w) < 0.01 && Math.abs(z.cx - 0.5) < 0.01 && Math.abs(z.cy - 0.5) < 0.01, `${tag}: ${JSON.stringify(z)}`);
      // lo que hay dentro del recuadro es lo que se ve en la otra imagen
      const par = (d = 0) => page.evaluate((M, m, f, D) => { const N = 28, lee = (id, u, w) => { const c = document.getElementById(id), t = document.createElement('canvas'); t.width = t.height = N; const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, c.width * u, c.height * ((1 - w) / 2), c.width * w, c.height * w, 0, 0, N, N); const p = g.getImageData(0, 0, N, N).data; return Array.from({ length: N * N }, (_, i) => p[i * 4 + 1]); }; const a = lee(`m2-fail-${M}`, (1 - f) / 2 + D, f), b = lee(`m2-fail-${m}`, 0, 1); return a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length; }, mayor, menor, campo[menor] / campo[mayor], d);
      assert.ok(await par() < 6, `${tag}: el recuadro no contiene lo que muestra la otra imagen (${await par()})`); if (px === 224 && b > a) assert.ok(await par(0.15) > 9, 'control negativo: con el recuadro corrido debe señalarse');
      if (b > a) { const d = await page.evaluate(() => { const p = ['b', 'c'].map(k => { const c = document.getElementById(`m2-fail-${k}`); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; }); let s = 0; for (let i = 0; i < p[0].length; i += 4) s += Math.abs(p[0][i + 1] - p[1][i + 1]); return s / (p[0].length / 4); }); assert.ok(d < 6, `${tag}: la corrección no se parece a B (${d.toFixed(1)})`); }
    }
    // una sola frase que dice qué mirar, y la tabla al lado de las imágenes
    await poner(page, { 'm2.fail.mppA': 0.25, 'm2.fail.mppB': 0.5, 'm2.fail.px': 224 }); const t = await texto(page, '#m2-fail-mira'); assert.match(t, /36 px.*18 px/); assert.equal((t.match(/\.(\s|$)/g) || []).length, 1, `más de una frase: ${t}`);
    const q = await page.evaluate(() => { const a = document.getElementById('m2-fail-out').getBoundingClientRect(), b = document.querySelector('#m2-sec-fail .banco-simwrap').getBoundingClientRect(); return a.right <= b.left && a.top < b.bottom && a.bottom > b.top; }); assert.ok(q, 'la tabla no va al lado'); assert.ok((await marcas(page)).a.lado >= 200, 'las imágenes siguen pequeñas');
    await poner(page, { 'm2.fail.mppB': 0.25 }); assert.ok(Object.values(await marcas(page)).every(x => !x.campo)); assert.ok(!/18 px/.test(await texto(page, '#m2-fail-mira')));
    await poner(page, { 'm2.fail.mppB': 5 }); assert.equal(await page.$eval('#m2-fail-c-no', e => e.hidden), false, 'leer 4.480 px en A no se dibuja y se dice'); await poner(page, { 'm2.fail.mppB': 0 }); assert.ok(await visible(page, '#m2-err-fail')); assert.equal(await texto(page, '#m2-fail-mira'), '');
    noErrors(log, `fallo ${lang}`); await page.close();
  }
});

test('F2 · "Tamaño del archivo" en el Taller y en el índice; "Formatos de archivo" sigue en el Apoyo; los temas del parche y del fallo abren desde su título', async () => {
  for (const [lang, tam, ind, form] of [['es', 'Tamaño del archivo', 'Tamaño', 'Formatos de archivo'], ['en', 'File size', 'Size', 'File formats']]) {
    const { page, log } = await abrir(1440, 900, lang), titulo = sel => page.$eval(sel, e => e.textContent.trim());
    assert.equal(await titulo('#m2-sec-formats h3'), tam); assert.equal(await titulo('[data-indice="m2-sec-formats"]'), ind); await pulsar(page, '#m2-sec-formats .sec-link'); assert.equal(await titulo('#apoyo-h'), form);
    for (const [sec, tema] of [['m2-sec-patch', 'patch'], ['m2-sec-fail', 'fail']]) { await pulsar(page, `#${sec} .sec-link`); assert.equal(await page.$eval('.apoyo-art', e => e.dataset.topic), tema); assert.ok((await texto(page, '.apoyo-art')).length > 500); }
    noErrors(log, `tamaño ${lang}`); await page.close();
  }
});

const BANCOS = [['m2-sec-patch', '#m2-sec-patch .m2p-l{width:230px!important;max-width:none!important}'], ['m2-sec-fail', '#m2-sec-fail .banco-simwrap{min-height:420px}']];
test('F3 · en los bancos del parche y del fallo la figura y todos los controles se ven a la vez a 1351 x 520, 1440 x 900 y 768 x 1024 (ES y EN, Apoyo abierto y plegado, con avisos), y nada se desborda', async () => {
  for (const [w, h] of VENTANAS) for (const lang of LANGS) for (const [conAviso, vista] of [[false, 'calc'], [true, 'calc'], [true, 'rejilla']]) {
    const { page, log } = await abrir(w, h, lang); await setState(page, 'm2.cfgVista', vista); if (conAviso) await poner(page, { 'm2.cfg.stride': 960, 'm2.cfg.tile': 300, 'm2.cfgTargetMpp': 0.5 });
    for (const plegado of w > 980 ? [false, true] : [false]) {
      if (plegado) { await page.evaluate(() => window.__pdia.ui.plegarApoyo(true)); await settle(page, 400); }
      for (const [id, css] of BANCOS) {
        const r = await juntos(page, id), tag = `${id} ${w}/${lang} plegado=${plegado} aviso=${conAviso} ${vista}`; assert.ok(r.ok, `${tag}: ${JSON.stringify(r)}`); if (h > 520) await proximidad(page, id, tag);
        const sale = await page.evaluate(i => { const b = document.getElementById(i), R = b.getBoundingClientRect(); return [...b.querySelectorAll('figcaption *, .kpi, .m2p-ley li, .m2q-f, .m2q-r *, input, button')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > R.right + 0.5 || q.left < R.left - 0.5); }).length + [...b.querySelectorAll('figure')].filter(f => [...f.querySelectorAll('figcaption *')].some(e => { const q = e.getBoundingClientRect(), F = f.getBoundingClientRect(); return q.right > F.right + 3 || q.left < F.left - 3; })).length; }, id); assert.equal(sale, 0, `${tag}: texto desbordado`);
        if (h === 520 && lang === 'es' && !plegado && !conAviso) { const n = await juntos(page, id, css); assert.ok(!n.ok, `control negativo ${id}: ${JSON.stringify(n)}`); }
      }
    }
    noErrors(log, `proximidad ${w} ${lang}`); await page.close();
  }
});

test('F4 · en ventanas anchas (1920 y 2560) las cifras del fallo caben en la columna de controles, sin quedar bajo las imágenes', async () => {
  const tapadas = page => page.evaluate(() => { const L = document.querySelector('#m2-sec-fail .banco-simwrap').getBoundingClientRect().left; return [...document.querySelectorAll('#m2-fail-out dd, #m2-fail-out dd *')].filter(e => e.getBoundingClientRect().right > L).length; });
  for (const [w, h, lang] of [[1920, 1080, 'es'], [2560, 1440, 'en']]) {
    const { page, log } = await abrir(w, h, lang); assert.ok(await visible(page, '#m2-fail-out')); assert.equal(await tapadas(page), 0, `${w}: cifras tapadas`);
    await page.addStyleTag({ content: '#work2d #m2-sec-fail .banco-ctl .w2-kv{grid-template-columns:260px minmax(0,1fr)!important}' }); assert.ok(await tapadas(page) > 0, 'control negativo: con la columna ancha debe señalarse');
    noErrors(log, `ancho ${w}`); await page.close();
  }
});
