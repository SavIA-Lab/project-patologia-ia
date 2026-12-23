/* v2.0b3, entrega B · banco de la pirámide de M2: la escena 3D, sus cifras, el orden de OpenSlide, la región de lectura, los recursos y el sitio que ocupa.
 * Las cifras se comparan con el motor (patch-math.js), llamado aquí con los mismos datos. Cada prueba mira lo que una persona ve y lleva control negativo (D46). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import * as P from '../src/engine/patch-math.js';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';
import { proximidad } from './lib/banco.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LANGS = ['es', 'en'], VISOR = [1351, 520], MODALIDADES = ['he', 'pap', 'ihc'];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const abrir = async (w = 1440, h = 900, lang = 'es') => { const r = await openPage(browser, srv.url, { width: w, height: h, lang }); await goStage(r.page, 3); await settle(r.page, 500); return r; };
const info = page => page.evaluate(() => window.__pdia.loaded.get('wsi-pyramid').api.escena().info());
const pulsar = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel).then(() => settle(page, 250));
const plegarApoyo = page => page.evaluate(() => window.__pdia.ui.plegarApoyo(true)).then(() => settle(page, 400));
const texto = (page, sel) => page.$eval(sel, e => e.textContent.trim());
/** Número escrito en la página: es-CO (1.234,5) o en-US (1,234.5) */
const num = (s, lang) => { const m = String(s).match(/-?[\d.,]*\d/)[0]; return +(lang === 'es' ? m.replace(/\./g, '').replace(',', '.') : m.replace(/,/g, '')); };

/** Lo que se ve en el lienzo: captura de la escena sin rótulos ni botones. Devuelve la parte que no es fondo y el color medio de esa parte. */
async function visto(page, css = '') {
  await page.evaluate(c => { const s = document.createElement('style'); s.id = 'solo-lienzo'; s.textContent = `.m2e-capa,.m2e-flechas,.m2e-vistas,.m2e-pie,.toast,#toast{visibility:hidden!important}${c}`; document.head.appendChild(s); }, css); await settle(page, 200);
  const r = await page.$eval('#m2-escena', e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; });
  const b64 = await page.screenshot({ clip: r, encoding: 'base64' });
  const v = await page.evaluate(async d => {
    const im = new Image(); im.src = `data:image/png;base64,${d}`; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const p = g.getImageData(0, 0, c.width, c.height).data, s = [0, 0, 0]; let n = 0, h = 0;
    for (let i = 0; i < p.length; i += 4) { h = (h * 31 + p[i] + p[i + 1] * 3 + p[i + 2] * 7) >>> 0; if (Math.abs(p[i] - 248) + Math.abs(p[i + 1] - 250) + Math.abs(p[i + 2] - 252) > 40) { n++; for (let k = 0; k < 3; k++) s[k] += p[i + k]; } }
    return { parte: n / (p.length / 4), color: s.map(x => Math.round(x / Math.max(1, n))), huella: h };
  }, b64);
  await page.evaluate(() => document.getElementById('solo-lienzo').remove()); return v;
}

/* ---------------------------------------------------------------- 1. La escena se dibuja */
test('B1 · la escena de la pirámide se dibuja (no queda vacía) en ES y EN y cambia con la modalidad; un lienzo oculto se señala', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), col = {};
    for (const m of MODALIDADES) {
      await setState(page, 'modality', m); await settle(page, 500); const v = await visto(page), i = await info(page); col[m] = v.color;
      assert.ok(v.parte > 0.08, `${lang}/${m}: la escena está vacía o casi (${(v.parte * 100).toFixed(1)} % dibujado)`);
      assert.ok(i.montada && i.niveles === 4 && i.llamadas > 0 && i.llamadas <= 40, `${lang}/${m}: ${JSON.stringify(i)}`);
      for (const [a, b] of i.texturas) assert.ok(a <= 512 && b <= 512, `textura de ${a} x ${b}`);
    }
    const d = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));
    assert.ok(d(col.he, col.pap) > 12 && d(col.he, col.ihc) > 12 && d(col.pap, col.ihc) > 12, `las modalidades no se distinguen: ${JSON.stringify(col)}`);
    if (lang === 'es') assert.ok((await visto(page, '#m2-escena canvas{visibility:hidden!important}')).parte < 0.002, 'control negativo: sin lienzo la medida debe dar vacío');
    // es el único lienzo WebGL de la página, prestado: no se crea otro renderizador
    assert.equal(await page.$$eval('#m2-escena > canvas', e => e.length), 1); assert.equal(await page.$$eval('#gl-host canvas', e => e.length), 0);
    assert.ok((await page.$eval('#m2-escena > canvas', c => c.getAttribute('aria-label'))).length > 40, 'el lienzo no describe la escena');
    noErrors(log, `escena ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 2 y 3. Controles, motor y orden */
const rotulos = page => page.$$eval('.m2e-lbl', els => els.map(e => ({ n: +e.dataset.nivel, y: e.getBoundingClientRect().top, mpp: e.querySelector('.m2e-mpp').textContent, texto: e.textContent, alto: e.getBoundingClientRect().height, sel: e.getAttribute('aria-pressed') })).sort((a, b) => a.n - b.n));
const escribir = async (page, campo, v) => { await page.evaluate((c, x) => { const i = document.querySelector(`[data-field="${c}"]`); i.focus(); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, campo, String(v)); await settle(page, 300); };

test('B2 · la escena sigue a los controles: cambiar el downsample, los niveles, el MPP o el tamaño cambia rótulos, tabla y número de niveles dibujados, con las cifras del motor', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang);
    const comprobar = async (q, mpp, w0, h0, ds) => {
      const pir = P.construirPiramide({ mppNativo: { x: mpp, y: mpp }, dimensionesNivel0: { w: w0, h: h0 }, downsamples: ds }), r = await rotulos(page), i = await info(page);
      assert.equal(i.niveles, ds.length, `${lang} ${q}: niveles dibujados`); assert.equal(r.length, ds.length, `${lang} ${q}: rótulos`);
      for (const [k, p] of pir.entries()) {
        assert.ok(Math.abs(num(r[k].mpp, lang) - p.mpp.x) < 6e-4, `${lang} ${q}: rótulo del nivel ${k} ${r[k].mpp}, motor ${p.mpp.x}`);
        assert.ok(Math.abs(num(await texto(page, `#m2-pr-mx-${k}`), lang) - p.mpp.x) < 6e-4, `${lang} ${q}: tabla del nivel ${k}`);
        const d = await texto(page, `#m2-pr-d-${k}`); assert.equal(num(d.split('×')[0], lang), Math.round(p.dimensiones.x)); assert.ok(r[k].texto.includes(d.replace('≈ ', '')), `${lang} ${q}: el rótulo ${r[k].texto} no lleva ${d}`);
      }
      return r;
    };
    const a = await comprobar('inicio', 0.25, 120000, 80000, [1, 4, 16, 32]);
    await escribir(page, 'm2.pyr.ds.2', 20); const b = await comprobar('downsample 20', 0.25, 120000, 80000, [1, 4, 20, 32]);
    assert.notEqual(a[2].mpp, b[2].mpp); assert.equal(a[1].mpp, b[1].mpp);
    await pulsar(page, '[data-action="m2-add-level"]'); await comprobar('añadir', 0.25, 120000, 80000, [1, 4, 20, 32, 64]);
    await pulsar(page, '[data-action="m2-remove-level"]'); await pulsar(page, '[data-action="m2-remove-level"]'); await comprobar('quitar', 0.25, 120000, 80000, [1, 4, 20]);
    await pulsar(page, '[data-action="m2-preset"][data-v="frac"]'); await comprobar('decimales', 0.25, 120000, 80000, [1, 4.0002, 16.0009, 32.37]);
    await escribir(page, 'm2.pyr.w0', 60000); await setState(page, 'm2.mppSource', 'manual'); await setState(page, 'm2.mpp', { x: 0.5, y: 0.5 }); await settle(page, 300);
    await comprobar('manual', 0.5, 60000, 80000, [1, 4.0002, 16.0009, 32.37]);
    // valores que no sirven: error escrito y la escena lo dice, sin cifras viejas en la franja
    await setState(page, 'm2.grupo', 'pyr'); await escribir(page, 'm2.pyr.ds.2', 2);
    assert.ok((await texto(page, '#m2-err-pyr')).length > 5); assert.equal(await page.$eval('#m2-inval', e => e.hidden), false); assert.equal(await texto(page, '#m2e-k-mpp'), '-'); assert.equal(await page.$$eval('#m2-sec-pyramid .prov', e => e.filter(x => x.offsetParent).length), 0, 'sin cifra no va la etiqueta "exacto"');
    await escribir(page, 'm2.pyr.ds.2', 16); assert.equal(await page.$eval('#m2-inval', e => e.hidden), true); assert.notEqual(await texto(page, '#m2e-k-mpp'), '-');
    noErrors(log, `controles ${lang}`); await page.close();
  }
});

/** Orden de OpenSlide tal como se ve: de abajo arriba crece el índice y crece el MPP */
const ordenOpenSlide = r => r.every((x, i) => x.n === i && (!i || (x.y < r[i - 1].y && x.mpp > r[i - 1].mpp)));
test('B3 · orden de OpenSlide: el nivel 0 es la base y el de mayor resolución, el MPP crece con el índice y no queda texto de "pantalla" ni "orden visual"', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang);
    for (const p of ['course', 'pow2', 'frac']) {
      await pulsar(page, `[data-action="m2-preset"][data-v="${p}"]`);
      const r = (await rotulos(page)).map(x => ({ ...x, mpp: num(x.mpp, lang) })), i = await info(page);
      assert.ok(ordenOpenSlide(r), `${lang}/${p}: ${JSON.stringify(r)}`);
      assert.ok(i.ys.every((y, k) => !k || y > i.ys[k - 1]) && i.lados.every((l, k) => !k || l < i.lados[k - 1]), `${p}: ${JSON.stringify(i)}`);
      assert.match(r[0].texto, lang === 'es' ? /^Nivel 0 · mayor resolución/ : /^Level 0 · highest resolution/);
      assert.ok(!ordenOpenSlide(r.map((x, k) => ({ ...x, n: r.length - 1 - k }))), 'control negativo: el orden invertido no se señaló');
    }
    await page.evaluate(() => document.querySelectorAll('#work2d details').forEach(d => { d.open = true; })); await settle(page, 200);
    const visibles = await page.evaluate(() => [document.getElementById('work2d').innerText, document.getElementById('apoyo').innerText, ...[...document.querySelectorAll('#work2d [title], #work2d [aria-label]')].map(e => `${e.title} ${e.getAttribute('aria-label')}`)].join('\n'));
    const malo = /en pantalla|orden visual|pantalla \d|on screen|visual order|screen order/i;
    assert.ok(!malo.test(visibles), `${lang}: ${(visibles.match(malo) || [])[0]}`); assert.ok(malo.test('1.º en pantalla'), 'control negativo');
    noErrors(log, `orden ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 4. Región de lectura */
test('B4 · región en el nivel 2 con 512 px y downsample 16: campo, huella en el nivel 0 y llamada read_region coinciden con el motor, en los dos modos; clic y flechas mueven la región', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang);
    await setState(page, 'm2.sel.mode', 'px'); await setState(page, 'm2.sel.px', 512); await setState(page, 'm2.sel.level', 2); await settle(page, 300);
    const mpp2 = P.mppNivel({ x: 0.25, y: 0.25 }, 16).x, reg = P.regionOpenSlide({ ubicacion0: { x: 60000, y: 40000 }, downsampleNivel: 16, tamano: { w: 512, h: 512 } });
    assert.equal(mpp2, 4); assert.equal(reg.extensionNivel0.x, 8192);
    assert.equal(num(await texto(page, '#m2e-k-fov'), lang), 512 * mpp2); assert.equal(num(await texto(page, '#m2e-k-ext'), lang), 8192); assert.equal(num(await texto(page, '#m2e-k-px'), lang), 512);
    assert.equal(await texto(page, '#m2-readregion'), 'slide.read_region((60000, 40000), 2, (512, 512))');
    assert.deepEqual((await rotulos(page)).map(x => x.sel), ['false', 'false', 'true', 'false']);
    // campo visual fijo: al cambiar de nivel el campo no cambia y los píxeles sí
    await setState(page, 'm2.sel.mode', 'fov'); await setState(page, 'm2.sel.fovUm', 2048); const px = [];
    for (const k of [0, 1, 2, 3]) { await page.evaluate(n => document.querySelector(`.m2e-lbl[data-nivel="${n}"]`).click(), k); await settle(page, 200); assert.equal(num(await texto(page, '#m2e-k-fov'), lang), 2048); px.push(num(await texto(page, '#m2e-k-px'), lang)); assert.ok((await texto(page, '#m2-readregion')).endsWith(`, ${k}, (${px[k]}, ${px[k]}))`)); }
    assert.deepEqual(px, [8192, 2048, 512, 256]);
    // la región se ve: el dibujo cambia al moverla con el teclado y con un clic
    const pos = () => page.evaluate(() => [window.__pdia.state.m2.sel.x, window.__pdia.state.m2.sel.y]), a = await pos(), va = await visto(page);
    await page.focus('#m2-escena > canvas'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp'); await settle(page, 200); const b = await pos();
    assert.ok(b[0] > a[0] && b[1] < a[1], `flechas: ${a} a ${b}`); assert.notEqual((await visto(page)).huella, va.huella, 'mover la región no cambió el dibujo');
    const r = await page.$eval('#m2-escena', e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; });
    await page.mouse.click(r[0] + r[2] * 0.3, r[1] + r[3] * 0.72); await settle(page, 200); const c = await pos();
    assert.notDeepEqual(c, b, 'el clic sobre un nivel no movió la región'); assert.ok(c[0] >= 0 && c[1] >= 0 && c[0] + 8192 <= 120000 && c[1] + 8192 <= 80000, `fuera de la lámina: ${c}`);
    noErrors(log, `región ${lang}`); await page.close();
  }
});

test('B4b · el parche fijado se marca sobre el nivel 0 solo si existe, y se conserva al entrar y salir de M2', async () => {
  const { page, log } = await abrir(); assert.equal((await info(page)).fijado, false); const sin = await visto(page);
  await page.evaluate(() => window.__pdia.setStage(4, true)); await settle(page, 300); await page.click('[data-action="pin-atypical"]'); await settle(page, 200);
  await goStage(page, 3); await settle(page, 500); assert.equal((await info(page)).fijado, true); assert.notEqual((await visto(page)).huella, sin.huella, 'la marca del parche no se ve');
  assert.match(await texto(page, '#m2e-nota'), /parche fijado/); noErrors(log, 'parche'); await page.close();
});

/** Ancho en pantalla (px de la captura) del borde inferior de la huella sobre el nivel 0, contando el rojo del marco. En vista cenital y con la región cerca del borde
 * de abajo, ese borde es horizontal y es lo más bajo que hay en rojo: los marcos de los niveles de arriba y las aristas quedan por encima. */
async function anchoHuella(page) {
  await page.evaluate(() => { const s = document.createElement('style'); s.id = 'solo-lienzo'; s.textContent = '.m2e-capa,.m2e-flechas,.m2e-vistas,.m2e-pie,.toast,#toast{visibility:hidden!important}'; document.head.appendChild(s); }); await settle(page, 200);
  const r = await page.$eval('#m2-escena', e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; });
  const b64 = await page.screenshot({ clip: r, encoding: 'base64' }); await page.evaluate(() => document.getElementById('solo-lienzo').remove());
  return page.evaluate(async d => {
    const im = new Image(); im.src = `data:image/png;base64,${d}`; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const p = g.getImageData(0, 0, c.width, c.height).data, rojo = (x, y) => { const i = (y * c.width + x) * 4; return p[i] - p[i + 1] > 95 && p[i] - p[i + 2] > 60; };
    for (let y = c.height - 1; y >= 0; y--) for (let x = 0; x < c.width; x++) if (rojo(x, y)) { let a = x, b = x; for (let X = 0; X < c.width; X++) if (rojo(X, y) || rojo(X, y - 1)) { a = Math.min(a, X); b = Math.max(b, X); } return b - a + 1; }
    return 0;
  }, b64);
}
test('B4c · la huella se dibuja a su tamaño: leer 512 px en los niveles 0, 1, 2 y 3 deja huellas en proporción 1, 4, 16 y 32; si es muy pequeña la señala una flecha que no la toca ni es roja', async () => {
  const { page, log } = await abrir(2560, 1440); await page.setViewport({ width: 2560, height: 1440, deviceScaleFactor: 2 }); await settle(page, 400);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await pulsar(page, '[data-action="m2-vista"][data-v="cenital"]');
  await setState(page, 'm2.sel.mode', 'px'); await setState(page, 'm2.sel.px', 512); await setState(page, 'm2.sel.x', 1500); await setState(page, 'm2.sel.y', 62000);
  const ancho = [], flechas = [];
  for (const k of [0, 1, 2, 3]) { await setState(page, 'm2.sel.level', k); await settle(page, 300); ancho.push(await anchoHuella(page)); flechas.push(await page.$$eval('.m2e-flechas g', e => e.map(x => +x.dataset.nivel))); }
  // la unidad sale de la huella mayor; se admite 1,5 px de redondeo de pantalla a cada lado
  const u = ancho[3] / 32; for (const [k, f] of [[0, 1], [1, 4], [2, 16]]) assert.ok(Math.abs(ancho[k] - f * u) <= 3, `nivel ${k}: ${ancho[k]} px dibujados, ${(f * u).toFixed(1)} esperados (${ancho})`);
  assert.ok(ancho[2] / ancho[0] > 8, `del nivel 0 al 2 la huella debe crecer 16 veces; crece ${(ancho[2] / ancho[0]).toFixed(1)} (${ancho})`);
  assert.ok(flechas[0].includes(0) && flechas[1].includes(0) && !flechas[2].includes(0) && !flechas[3].length, `flechas: ${JSON.stringify(flechas)}`);
  await setState(page, 'm2.sel.level', 0); await setState(page, 'm2.sel.x', 60000); await setState(page, 'm2.sel.y', 40000); await settle(page, 300);
  const f = await page.$eval('.m2e-flechas g', g => { const c = getComputedStyle(g.querySelector('path:not(.halo)')).stroke.match(/\d+/g).map(Number), b = g.querySelector('path:not(.halo)').getBoundingClientRect(); return { c, texto: g.textContent, w: b.width, h: b.height }; });
  assert.ok(f.c[0] - f.c[1] < 40, `la flecha tiene el color del marco: ${f.c}`); assert.equal(f.texto, 'huella'); assert.ok(f.w > 10 && f.h > 10); assert.match(await texto(page, '#m2e-nota'), /flecha/);
  noErrors(log, 'huella proporcional'); await page.close();
});

/* ---------------------------------------------------------------- 5. Sin objetos huérfanos */
test('B5 · sin objetos huérfanos: tres cambios de modalidad y vuelta, y entrar y salir de M2, dejan las mismas geometrías y texturas; el lienzo vuelve a las etapas 3D', async () => {
  const { page, log } = await abrir();
  const mem = async () => (await info(page)).memoria, vuelta = async () => { for (const m of ['pap', 'ihc', 'he']) { await setState(page, 'modality', m); await settle(page, 350); } };
  await vuelta(); const a = await mem(); await vuelta(); await vuelta(); assert.deepEqual(await mem(), a, 'los cambios de modalidad dejan objetos');
  for (let k = 0; k < 6; k++) await setState(page, 'm2.sel.level', k % 4); await setState(page, 'm2.sel.level', 1); await settle(page, 300); assert.deepEqual(await mem(), a, 'cambiar de nivel deja objetos');
  // control negativo: con un nivel más la medida sube; al quitarlo vuelve
  await pulsar(page, '[data-action="m2-add-level"]'); const m = await mem(); assert.ok(m.texturas === a.texturas + 1 && m.geometrias > a.geometrias, `control negativo: ${JSON.stringify([a, m])}`);
  await pulsar(page, '[data-action="m2-remove-level"]'); assert.deepEqual(await mem(), a);
  // por E2 (3D) y de vuelta, dos veces: la primera carga E2, la segunda no debe sumar nada
  const ida = async () => { await goStage(page, 4); await settle(page, 400); const s = await page.evaluate(() => { const c = document.querySelector('#gl-host canvas'); const r = c && c.getBoundingClientRect(), v = document.getElementById('gl-host').getBoundingClientRect(); return { esta: !!c, montada: window.__pdia.loaded.get('wsi-pyramid').api.escena().info().montada, w: r && r.width, h: r && r.height, vw: v.width, vh: v.height, aria: c && c.getAttribute('aria-label') }; }); await goStage(page, 3); await settle(page, 500); return s; };
  const s = await ida(); assert.ok(s.esta && !s.montada && Math.abs(s.w - s.vw) < 2 && Math.abs(s.h - s.vh) < 2, `el lienzo no volvió a su sitio con su tamaño: ${JSON.stringify(s)}`);
  const b = await mem(); await ida(); await ida(); assert.deepEqual(await mem(), b, 'entrar y salir de M2 deja objetos');
  assert.ok((await visto(page)).parte > 0.08, 'al volver a M2 la escena no se dibuja');
  // cambio de idioma con la escena abierta
  await page.evaluate(() => window.__pdia.setLang('en')); await settle(page, 400); assert.deepEqual(await mem(), b); assert.match((await rotulos(page))[1].texto, /^Level 1/);
  noErrors(log, 'huérfanos'); await page.close();
});

/* ---------------------------------------------------------------- 6. Sitio */
const cabeTodo = (page, css = '') => page.evaluate((c, z) => new Promise(res => {
  const st = document.createElement('style'); st.textContent = c; document.head.appendChild(st);
  const w = document.getElementById('work2d'), b = document.getElementById('m2-sec-pyramid'), sim = b.querySelector('.banco-simwrap'), ctl = b.querySelector('.banco-controls');
  // desde el inicio del banco se baja solo lo necesario para ver el último control del grupo
  w.scrollTop = b.offsetTop - 8;
  requestAnimationFrame(() => { const fin = Math.min(w.getBoundingClientRect().bottom, document.getElementById('cam-controls').getBoundingClientRect().top); w.scrollTop += Math.max(0, ctl.getBoundingClientRect().bottom - fin + 2);
    setTimeout(() => { const W = w.getBoundingClientRect(), S = sim.getBoundingClientRect(), C = ctl.getBoundingClientRect(), abajo = Math.min(W.bottom, document.getElementById('cam-controls').getBoundingClientRect().top);
      st.remove(); res({ ok: S.top >= W.top - 1 && S.bottom <= abajo + 1 && C.top >= W.top - 1 && C.bottom <= abajo + 1, sim: [S.top - W.top, abajo - S.bottom].map(Math.round), ctl: [C.top - W.top, abajo - C.bottom].map(Math.round), escena: Math.round(b.querySelector('#m2-escena').getBoundingClientRect().height) }); }, 350); });
}), css);

test('B6 · a 1351 x 520 la escena, su franja y el grupo de controles entero se ven a la vez (ES y EN, Apoyo abierto y plegado, los tres grupos); a 1440 x 900 y 768 x 1024 hay menos de 24 px entre controles y escena, que queda fija', async () => {
  for (const lang of LANGS) for (const plegado of [false, true]) {
    const { page, log } = await abrir(...VISOR, lang); if (plegado) await plegarApoyo(page);
    for (const [g, extra] of [['calib', ['m2.mppSource', 'scanner']], ['calib', ['m2.mppSource', 'manual']], ['pyr'], ['reg', ['m2.sel.mode', 'px']], ['reg', ['m2.sel.mode', 'fov']]]) {
      if (extra) await setState(page, ...extra); await setState(page, 'm2.grupo', g); await settle(page, 300);
      const r = await cabeTodo(page); assert.ok(r.ok && r.escena >= 150, `${lang} plegado=${plegado} ${g} ${extra || ''}: ${JSON.stringify(r)}`);
    }
    // con poco alto, los rótulos en 3D pasan a la franja: los niveles y su MPP siempre están escritos
    const l = await page.evaluate(() => ({ capa: !document.querySelector('.m2e-capa').hidden, franja: !document.getElementById('m2e-niveles').hidden, alto: document.getElementById('m2-escena').clientHeight }));
    assert.equal(l.capa, l.alto >= 220, JSON.stringify(l)); assert.equal(l.franja, !l.capa, JSON.stringify(l));
    if (lang === 'es' && !plegado) { const n = await cabeTodo(page, '#m2-escena{height:520px!important}'); assert.ok(!n.ok, `control negativo: sin el ajuste de alto debería salirse (${JSON.stringify(n)})`); }
    noErrors(log, `520 ${lang}`); await page.close();
  }
  for (const [w, h] of [[1440, 900], [768, 1024]]) for (const lang of LANGS) {
    const { page, log } = await abrir(w, h, lang);
    for (const g of ['calib', 'pyr', 'reg']) { await setState(page, 'm2.grupo', g); await settle(page, 200); await proximidad(page, 'm2-sec-pyramid', `${w}/${lang}/${g}`); }
    noErrors(log, `proximidad ${w} ${lang}`); await page.close();
  }
});

/** Aviso de escala que ve la persona: su texto, si cabe entero en la escena y si algo lo tapa o lo cruza */
const avisoEscala = page => page.evaluate(() => {
  const E = document.getElementById('m2-escena').getBoundingClientRect(), e = [...document.querySelectorAll('.m2e-pie .m2e-larga, .m2e-pie .m2e-corta')].filter(x => x.offsetParent && getComputedStyle(x).visibility === 'visible');
  if (e.length !== 1) return { n: e.length }; const r = e[0].getBoundingClientRect();
  const choca = [...document.querySelectorAll('.m2e-vistas button, .m2e-lbl, .m2e-pie .sim-tag')].filter(x => x.offsetParent).some(x => { const q = x.getBoundingClientRect(); return q.left < r.right && r.left < q.right && q.top < r.bottom - 1 && r.top < q.bottom - 1; });
  return { n: 1, texto: e[0].textContent, dentro: r.top >= E.top && r.bottom <= E.bottom && r.left >= E.left && r.right <= E.right && r.width > 40, choca };
});
test('B6b · el aviso de que los niveles no están a escala se ve en todas las ventanas, también a 1351 x 520 (ES y EN, Apoyo abierto y plegado) y a 390 px', async () => {
  for (const lang of LANGS) for (const [w, h, plegado] of [[...VISOR, false], [...VISOR, true], [1440, 900, false], [768, 1024, false], [390, 844, false]]) {
    const { page, log } = await abrir(w, h, lang); if (plegado) await plegarApoyo(page);
    const a = await avisoEscala(page); assert.ok(a.n === 1 && a.dentro && !a.choca, `${lang} ${w}x${h} plegado=${plegado}: ${JSON.stringify(a)}`); assert.match(a.texto, lang === 'es' ? /no( está)? a escala/ : /not to scale/);
    if (h === 520 && !plegado && lang === 'es') { await page.addStyleTag({ content: '.m2e-corta{display:none!important}' }); assert.equal((await avisoEscala(page)).n, 0, 'control negativo: sin la versión corta debe señalarlo'); }
    noErrors(log, `aviso ${lang} ${w}`); await page.close();
  }
});

/* ---------------------------------------------------------------- Vistas y teclado */
test('B7 · vistas fijas y restablecer con el teclado; arrastrar gira con límites; ningún rótulo tapa a otro ni los botones de vista la pirámide; sin animación si se pide movimiento reducido', async () => {
  const { page, log } = await abrir(); await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const ini = await info(page), vista = async v => { await page.focus(`[data-action="m2-vista"][data-v="${v}"]`); await page.keyboard.press('Enter'); await settle(page, 200); return info(page); };
  const elev = i => Math.asin(i.dir[1]) * 180 / Math.PI;
  const f = await vista('frontal'), c = await vista('cenital'); assert.ok(elev(f) < 20 && elev(c) > 80, `${elev(f)} ${elev(c)}`); assert.equal(c.cuadros - f.cuadros, 1, 'con movimiento reducido la vista cambia en un solo cuadro');
  assert.equal(await page.$eval('[data-action="m2-vista"][data-v="cenital"]', b => b.getAttribute('aria-pressed')), 'true');
  const r = await page.$eval('#m2-escena', e => { const q = e.getBoundingClientRect(); return [q.left + q.width * 0.35, q.top + q.height * 0.5]; });
  await vista('oblicua'); const p0 = await page.evaluate(() => window.__pdia.state.m2.sel.x);
  await page.mouse.move(...r); await page.mouse.down(); await page.mouse.move(r[0] + 160, r[1] - 700, { steps: 12 }); await page.mouse.up(); await settle(page, 200);
  const g = await info(page); assert.ok(Math.hypot(...g.dir.map((x, i) => x - ini.dir[i])) > 0.1, 'arrastrar no gira'); assert.ok(elev(g) > 3 && elev(g) < 90, `la cámara pasó por debajo de la lámina (${elev(g)})`);
  assert.equal(await page.evaluate(() => window.__pdia.state.m2.sel.x), p0, 'girar no debe mover la región');
  const v = await vista('reset'); assert.ok(Math.hypot(...v.dir.map((x, i) => x - ini.dir[i])) < 1e-6, 'restablecer no vuelve a la vista inicial'); assert.equal(v.vista, 'oblicua');
  // quieta: sin cambios no se dibujan más cuadros
  await settle(page, 600); assert.equal((await info(page)).cuadros, v.cuadros, 'la escena se dibuja sin que nada cambie');
  const choques = page => page.evaluate(() => { const L = [...document.querySelectorAll('.m2e-lbl')].map(e => e.getBoundingClientRect()), E = document.getElementById('m2-escena').getBoundingClientRect(); let n = 0; L.forEach((a, i) => { if (a.top < E.top || a.bottom > E.bottom + 1) n++; L.slice(i + 1).forEach(b => { if (a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) n++; }); }); return n; });
  for (let k = 0; k < 4; k++) await pulsar(page, '[data-action="m2-add-level"]'); assert.equal((await info(page)).niveles, 8);
  for (const x of ['oblicua', 'frontal', 'cenital']) { await vista(x); assert.equal(await choques(page), 0, `${x}: rótulos superpuestos o fuera de la escena con 8 niveles`); }
  await page.evaluate(() => { document.querySelectorAll('.m2e-lbl').forEach(e => { e.style.transform = 'none'; }); }); assert.ok(await choques(page) > 0, 'control negativo: los rótulos encimados no se señalaron');
  noErrors(log, 'vistas'); await page.close();
});

test('B8 · la predicción de la pirámide se responde con lo que muestra la escena', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang);
    await page.click('#m2-sec-pyramid .banco-predict button:nth-of-type(2)'); await settle(page, 250); assert.equal(await page.evaluate(() => window.__pdia.state.m2.predPir), 1);
    await setState(page, 'm2.grupo', 'reg'); await setState(page, 'm2.sel.mode', 'px'); await setState(page, 'm2.sel.px', 512); const ext = [];
    for (const k of [0, 2]) { await setState(page, 'm2.sel.level', k); await settle(page, 200); ext.push(num(await texto(page, '#m2e-k-ext'), lang)); }
    assert.equal(ext[1] / ext[0], 16, 'la huella debe crecer 16 veces por lado');
    noErrors(log, `predicción ${lang}`); await page.close();
  }
});
