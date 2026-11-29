/* v2.0b1 · Marco de diseño (especificaciones/diseno-ux.md, sección 10). Cada prueba mira lo que una persona ve y lleva control negativo
 * (se ejecuta contra la base a8153e6 o con la corrección quitada y debe fallar). Se prueba M0, el único módulo migrado al marco en esta entrega. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, clickLibre, OUT } from './lib/harness.mjs';
import { hiddenViolations } from './lib/checks.mjs';
import { icono, ICONOS, PALETA } from '../src/ui/iconos.js';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const SIZES = [[1440, 900], [768, 1024]], LANGS = ['es', 'en'], MODS = ['he', 'pap', 'ihc'];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const click = async (page, sel, ms = 150) => { await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await settle(page, 120); await page.click(sel); await settle(page, ms); };
const topic = page => page.evaluate(() => document.querySelector('#apoyo-body .apoyo-art')?.dataset.topic || null);
const apoyoVisible = page => page.evaluate(() => { const a = document.querySelector('#apoyo'); if (!a || a.hidden) return false; const b = document.querySelector('#apoyo-body'); return b.offsetHeight > 0 && getComputedStyle(a).visibility !== 'hidden'; });
/** En pantallas estrechas el Apoyo es un bloque plegable bajo el Taller: lo despliega con el botón del encabezado para poder leerlo */
const abrirApoyo = async (page) => { if (!(await apoyoVisible(page))) { await page.click('#btn-panel'); await settle(page, 350); } };
const plegarBloque = async page => { await page.evaluate(() => window.__pdia.ui.plegarBloque()); await settle(page, 150); };
const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;

/* ---------------------------------------------------------------- 4b. El Apoyo nunca tapa el Taller (D47) */
const rectsCross = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
const geom = page => page.evaluate(() => {
  const r = e => { const q = e.getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top + window.scrollY, bottom: q.bottom + window.scrollY, width: q.width }; };
  const ap = document.querySelector('#apoyo'), tl = document.querySelector('#viewport');
  const fixed = [ap, ...ap.querySelectorAll('*')].filter(e => getComputedStyle(e).position === 'fixed').map(e => e.id || e.className);
  const apRect = ap.getBoundingClientRect(), vp = tl.getBoundingClientRect();
  // el punto central de lo que se ve del Taller debe pertenecer al Taller, no al Apoyo
  const y = Math.min(vp.bottom, window.innerHeight) - 4, hit = document.elementFromPoint(vp.left + vp.width / 2, Math.max(0, y));
  return { ap: r(ap), tl: r(tl), fixed, backdrop: !!document.querySelector('#apoyo-backdrop'), hitInApoyo: !!(hit && hit.closest('#apoyo')), sh: document.documentElement.scrollHeight, apRight: apRect.right, vw: window.innerWidth, pos: getComputedStyle(ap).position };
});
/* ---------------------------------------------------------------- Migración mínima de M1 y M2 al marco (paso 4) */
const MIG = [{ stage: 2, id: 'scanner', code: 'M1', pred: 'scanner', banco: 'm1-sec-scan', codeSec: 'm1-sec-code', own: ['types'], ncorrect: 0 }, { stage: 3, id: 'wsi-pyramid', code: 'M2', pred: 'wsi-pyramid', banco: 'm2-sec-nucleus', codeSec: 'm2-sec-code', own: ['formats'], ncorrect: 1 }];
const mrect = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
/** Proximidad del banco (diseno-ux.md, sección 10, punto 3): con el banco al inicio de la vista, el simulador cabe entero, el primer control se ve y la distancia
 * entre controles y simulador es menor de 24 px (horizontal en dos columnas, vertical en una); al recorrer el último control, el simulador sigue visible. */
async function proximidad(page, id, tag) {
  await page.evaluate(i => { const e = document.getElementById(i), w = document.getElementById('work2d'); w.scrollTop = e.offsetTop - 8; }, id); await settle(page, 300);
  const g = await page.evaluate(i => {
    const q = s => { const e = document.querySelector(`#${i} ${s}`); const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
    const a = document.getElementById('work2d').getBoundingClientRect(), first = document.querySelector(`#${i} .banco-controls input, #${i} .banco-controls button`).getBoundingClientRect();
    return { area: { top: a.top, bottom: a.bottom }, ctl: q('.banco-controls'), sim: q('.banco-simwrap'), first: { top: first.top, bottom: first.bottom } };
  }, id);
  assert.ok(g.sim.top >= g.area.top - 0.5 && g.sim.bottom <= g.area.bottom + 0.5, `${tag}: el simulador no cabe entero en el área visible (${Math.round(g.sim.top)}-${Math.round(g.sim.bottom)} de ${Math.round(g.area.top)}-${Math.round(g.area.bottom)})`);
  assert.ok(g.first.top >= g.area.top && g.first.bottom <= g.area.bottom + 0.5, `${tag}: el primer control no se ve a la vez que el simulador`);
  const side = g.ctl.left >= g.sim.right - 0.5 || g.sim.left >= g.ctl.right - 0.5;
  const gap = side ? Math.max(g.ctl.left - g.sim.right, g.sim.left - g.ctl.right) : g.ctl.top - g.sim.bottom;
  assert.ok(gap >= -0.5 && gap < 24, `${tag}: distancia entre controles y simulador ${Math.round(gap)} px (${side ? 'columnas' : 'apilados'})`);
  // el simulador sigue fijo mientras se recorren los controles hasta el último
  await page.evaluate(i => { const c = [...document.querySelectorAll(`#${i} .banco-controls input, #${i} .banco-controls button`)].pop(); c.scrollIntoView({ block: 'end' }); }, id); await settle(page, 250);
  const g2 = await page.evaluate(i => { const a = document.getElementById('work2d').getBoundingClientRect(), s = document.querySelector(`#${i} .banco-simwrap`).getBoundingClientRect(); return { a: [a.top, a.bottom], s: [s.top, s.bottom] }; }, id);
  assert.ok(g2.s[0] >= g2.a[0] - 0.5 && g2.s[1] <= g2.a[1] + 0.5, `${tag}: el simulador no queda fijo al recorrer los controles ${JSON.stringify(g2)}`);
  return { side, gap };
}

/* ---------------------------------------------------------------- 6. Apoyo guiado */
test('Apoyo guiado: el título del banco y su "?" abren el tema; elegir un eslabón abre el suyo; el tema sobrevive al idioma y al cambio de módulo', async () => {
  for (const [w, h] of SIZES) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang: 'es' });
    await goStage(page, 1); await settle(page, 200);
    await abrirApoyo(page);
    // el selector lista los temas del módulo y los comunes, en ese orden
    const opts = await page.$$eval('#apoyo-topic option', o => o.map(x => x.value));
    assert.deepEqual(opts, ['map', 'scanner', 'wsi-pyramid', 'qc-tiling', 'encoder-shift', 'mil-attention', 'xai-threshold', 'real', 'intro', 'provenance', 'glossary', 'references', 'teacher']);
    assert.equal(await topic(page), 'map');
    await plegarBloque(page);
    // clic en un eslabón: en escritorio el Apoyo cambia a su tema; con el bloque estrecho, el botón "Más sobre este eslabón" lo abre
    await click(page, '.m0-node[data-value="mil-attention"]');
    assert.equal(await page.evaluate(() => window.__pdia.state.m0.sel), 'mil-attention');
    if (w >= 980) assert.equal(await topic(page), 'mil-attention', 'el eslabón no abre su tema');
    else { await click(page, '[data-apoyo-open="mil-attention"]'); await settle(page, 300); assert.equal(await topic(page), 'mil-attention'); await plegarBloque(page); }
    // título del banco y "?" con enlace
    await page.evaluate(() => window.__pdia.ui.abrirTema('teacher')); await settle(page, 100); if (w < 980) await plegarBloque(page);
    await click(page, '#m0-sec-pipeline .sec-link'); await settle(page, 300);
    assert.equal(await topic(page), 'map', 'el título del banco no abre su tema');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'apoyo-h', 'el foco debe pasar al título del tema');
    if (w < 980) await plegarBloque(page);
    await page.evaluate(() => window.__pdia.ui.abrirTema('real')); await settle(page, 100); if (w < 980) await plegarBloque(page);
    await click(page, '#m0-sec-pipeline .help'); await click(page, '#help-pop .help-more'); await settle(page, 300);
    assert.equal(await topic(page), 'map', 'el enlace "Ampliar en el apoyo" no abre el tema');
    // el tema sobrevive al cambio de idioma y al cambio de módulo
    await page.evaluate(() => window.__pdia.ui.abrirTema('qc-tiling')); await settle(page, 100);
    await page.evaluate(() => window.__pdia.setLang('en')); await settle(page, 300);
    assert.equal(await topic(page), 'qc-tiling', 'el idioma cambió el tema');
    assert.match(await page.$eval('#apoyo-h', h => h.textContent), /QC and tiling/);
    await goStage(page, 2); await settle(page, 200); await goStage(page, 1); await settle(page, 200);
    assert.equal(await topic(page), 'qc-tiling', 'el módulo no recuerda su tema');
    noErrors(log, `Apoyo guiado ${w}`); await page.close();
  }
});


test('Apoyo plegable en escritorio: deja un riel estrecho con el botón y el Taller usa el ancho liberado', async () => {
  const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang: 'es' });
  await goStage(page, 1); await settle(page, 200);
  const w0 = await page.$eval('#work2d', e => e.getBoundingClientRect().width), a0 = await page.$eval('#apoyo', e => e.getBoundingClientRect().width);
  await page.click('#apoyo-fold'); await settle(page, 300);
  const w1 = await page.$eval('#work2d', e => e.getBoundingClientRect().width), a1 = await page.$eval('#apoyo', e => e.getBoundingClientRect().width);
  assert.ok(a0 > 300 && a1 <= 48 && a1 >= 40, `riel ${a1}`); assert.ok(w1 > w0 + 250, 'el Taller no crece');
  assert.equal(await page.$eval('#apoyo-fold', b => b.getAttribute('aria-expanded')), 'false');
  assert.equal(await page.$eval('#apoyo-body', b => getComputedStyle(b).display), 'none');
  // elegir un eslabón con el Apoyo plegado no lo despliega, pero deja listo su tema; "Más sobre este eslabón" sí lo despliega
  await click(page, '.m0-node[data-value="scanner"]');
  assert.equal(await page.$eval('#apoyo-fold', b => b.getAttribute('aria-expanded')), 'false', 'elegir un eslabón no debe desplegar el Apoyo');
  await click(page, '[data-apoyo-open="scanner"]');
  assert.equal(await page.$eval('#apoyo-fold', b => b.getAttribute('aria-expanded')), 'true', 'un tema pedido debe desplegar el Apoyo');
  assert.equal(await topic(page), 'scanner');
  noErrors(log, 'plegado'); await page.close();
});


/* ---------------------------------------------------------------- 7. Ayuda en contexto */
test('ayuda en contexto: cada "?" abre su ventana (40 palabras o menos), Escape la cierra y devuelve el foco, y los términos abren su definición', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 200);
    const helps = await page.$$eval('#work2d .help', bs => bs.map(b => b.dataset.help));
    assert.ok(helps.length >= 2, 'faltan botones de ayuda');
    for (const key of helps) {
      const sel = `#work2d .help[data-help="${key}"]`;
      await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await settle(page, 100);
      await page.focus(sel); await page.keyboard.press('Enter'); await settle(page, 120);
      const r = await page.evaluate(() => { const p = document.querySelector('#help-pop'); const q = p.getBoundingClientRect(); return { open: !p.hidden, text: p.querySelector('p').textContent, inside: q.left >= 0 && q.right <= window.innerWidth && q.top >= 0 && q.bottom <= window.innerHeight, focusIn: p.contains(document.activeElement) || document.activeElement === p }; });
      assert.ok(r.open, `${key}: no abre`); assert.ok(!/^help\./.test(r.text), `${key}: falta el texto de ayuda (${r.text})`); assert.ok(words(r.text) <= 40 && words(r.text) > 5, `${key}: ${words(r.text)} palabras`); assert.ok(r.inside, `${key}: fuera de la ventana`);
      assert.equal(await page.$eval(sel, b => b.getAttribute('aria-expanded')), 'true');
      await page.keyboard.press('Escape'); await settle(page, 100);
      assert.equal(await page.evaluate(() => !document.querySelector('#help-pop').hidden), false, `${key}: Escape no cierra`);
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.help), key, `${key}: el foco no vuelve al botón`);
      assert.equal(await page.$eval(sel, b => b.getAttribute('aria-expanded')), 'false');
    }
    // los "?" tienen nombre accesible con el rótulo que explican
    assert.ok(await page.$$eval('#work2d .help', bs => bs.every(b => /\S{3,}/.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().width >= 24)), 'nombre accesible o tamaño del "?"');
    // término del glosario en el Apoyo: abre su definición con enlace al glosario, y el enlace lleva al término
    await page.evaluate(() => window.__pdia.ui.abrirTema('qc-tiling')); await settle(page, 100);
    await click(page, '#apoyo-body .gl');
    const term = await page.$eval('#apoyo-body .gl', b => b.dataset.gloss);
    assert.ok(await page.$eval('#help-pop', p => !p.hidden && p.textContent.length > 30), 'el término no abre su definición');
    await click(page, '#help-pop [data-apoyo-open="glossary"]'); await settle(page, 200);
    assert.equal(await topic(page), 'glossary');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), `glo-${term}`, 'el enlace no lleva al término');
    noErrors(log, `ayuda ${lang}`); await page.close();
  }
});


test('glosario: el buscador mira español e inglés a la vez, ordena alfabéticamente y muestra la equivalencia', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 200);
    await page.evaluate(() => window.__pdia.ui.abrirTema('glossary')); await settle(page, 150);
    const all = await page.$$eval('#glo-results .glo-item', n => n.length);
    assert.ok(all >= 25, `faltan términos (${all})`);
    const terms = await page.$$eval('#glo-results .glo-term', n => n.map(x => x.textContent));
    const sorted = [...terms].sort((a, b) => a.localeCompare(b, lang === 'es' ? 'es' : 'en', { sensitivity: 'base' }));
    assert.deepEqual(terms, sorted, 'no está en orden alfabético');
    const search = async q => { await page.$eval('#glo-q', i => { i.value = ''; }); await page.type('#glo-q', q); await settle(page, 80); return page.$$eval('#glo-results .glo-item', n => n.map(x => x.id)); };
    // "pyramid" (inglés) y "pirámide" (español) encuentran el mismo término sea cual sea el idioma de la interfaz; también sin tildes
    for (const q of ['pyramid', 'piramide', 'pirámide']) assert.ok((await search(q)).includes('glo-pyramid'), `${lang}: "${q}" no encuentra pirámide`);
    assert.ok((await search('whole-slide')).includes('glo-wsi'), `${lang}: búsqueda en inglés por descripción`);
    assert.ok((await search('lámina completa')).includes('glo-wsi'), `${lang}: búsqueda en español`);
    assert.deepEqual(await search('zzzzqq'), []); assert.ok(await page.$eval('.glo-empty', e => e.textContent.length > 5));
    // la equivalencia está en el otro idioma y marcada con su lang
    await search('pyramid');
    const eq = await page.$eval('#glo-pyramid .glo-eq span[lang]', e => ({ lang: e.getAttribute('lang'), text: e.textContent }));
    assert.equal(eq.lang, lang === 'es' ? 'en' : 'es'); assert.match(eq.text, lang === 'es' ? /pyramid/ : /pirámide/);
    // la búsqueda se conserva al cambiar de idioma
    await page.evaluate(l => window.__pdia.setLang(l), lang === 'es' ? 'en' : 'es'); await settle(page, 300);
    assert.equal(await page.$eval('#glo-q', i => i.value), 'pyramid');
    noErrors(log, `glosario ${lang}`); await page.close();
  }
});


/* ---------------------------------------------------------------- 8. Tamaños */
test('tamaños: referencias de 12 px o menos, campos y "?" con medidas fijas, objetivos como "Al terminar podrás"', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 200);
    await page.evaluate(() => window.__pdia.ui.abrirTema('references')); await settle(page, 100);
    const sizes = await page.$$eval('#apoyo-body .refs, #apoyo-body .refs li, #apoyo-body .refs a', n => n.map(e => parseFloat(getComputedStyle(e).fontSize)));
    assert.ok(sizes.length >= 4 && sizes.every(s => s <= 12), `referencias: ${sizes}`);
    await page.evaluate(() => window.__pdia.ui.abrirTema('intro')); await settle(page, 100);
    assert.match(await page.$eval('#apoyo-body .apoyo-h3', e => e.textContent), lang === 'es' ? /Al terminar podrás/ : /By the end you will be able to/);
    assert.equal(await page.$$eval('#apoyo-body ol li', n => n.length), 3);
    // sin controles numéricos en M0, pero el "?" y los botones segmentados no pasan de su tamaño compacto
    const big = await page.$$eval('#work2d .help, #work2d .m0-causes button', n => n.filter(b => b.getBoundingClientRect().height > 44).length);
    assert.equal(big, 0);
    noErrors(log, `tamaños ${lang}`); await page.close();
  }
});


/* ---------------------------------------------------------------- M0: diagrama y fallo */
test('M0: cada fallo marca "Entra aquí" en su eslabón y "Lo hereda" en los siguientes; sin fallo no hay marcas; el estado sobrevive al idioma', async () => {
  const ENTRY = { scanner: 0, blur: 2, stain: 3, center: 4 };
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 200);
    const read = () => page.$$eval('.m0-node', n => n.map(b => ({ st: b.dataset.st, text: b.querySelector('.m0-state').textContent, name: b.textContent })));
    assert.ok((await read()).every(n => n.st === 'none' && n.text === ''), 'sin fallo no debe haber marcas');
    for (const [cause, at] of Object.entries(ENTRY)) {
      await click(page, `[data-set="m0.cause"][data-value="${cause}"]`, 250);
      const nodes = await read();
      nodes.forEach((n, i) => {
        const want = i < at ? 'ok' : i === at ? 'entry' : 'inherit';
        assert.equal(n.st, want, `${lang}/${cause}/nodo ${i}`);
        assert.ok(n.text.length > 3, 'el estado debe ir en texto, no solo en color');
      });
      assert.match(nodes[at].text, lang === 'es' ? /Entra aquí/ : /Enters here/);
      assert.equal(await page.$$eval('.m0-state', n => n.filter(x => /Entra aquí|Enters here/.test(x.textContent)).length), 1, 'solo un eslabón debe marcar la entrada');
      const live = await page.$eval('#m0-live', e => e.textContent); assert.ok(live.length > 60, 'la franja no explica el fallo');
      assert.equal(await page.evaluate(() => window.__pdia.state.m0.cause), cause);
    }
    await page.evaluate(l => window.__pdia.setLang(l), lang === 'es' ? 'en' : 'es'); await settle(page, 300);
    assert.equal(await page.evaluate(() => window.__pdia.state.m0.cause), 'center', 'el idioma cambió el fallo');
    assert.equal((await read())[4].st, 'entry');
    await click(page, '[data-set="m0.cause"][data-value="none"]', 250);
    assert.ok((await read()).every(n => n.st === 'none' && n.text === ''), 'quitar el fallo debe limpiar el diagrama');
    noErrors(log, `fallos ${lang}`); await page.close();
  }
});


test('M0: sin movimiento reducido el fallo se propaga con retardo escalonado; con movimiento reducido no hay transiciones ni animaciones', async () => {
  const check = async (reduce) => {
    const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }]);
    await goStage(page, 1); await settle(page, 200);
    await page.evaluate(() => window.__pdia.setState('m0.cause', 'scanner')); await settle(page, 60);
    const r = await page.$$eval('.m0-node', n => n.map(b => { const s = getComputedStyle(b), i = getComputedStyle(b.querySelector('.m0-ico')); return { dur: s.transitionDuration, delay: s.transitionDelay, anim: i.animationName }; }));
    noErrors(log, 'movimiento'); await page.close(); return r;
  };
  const withMotion = await check(false), reduced = await check(true);
  assert.ok(withMotion[5].delay !== '0s' && parseFloat(withMotion[5].delay) > parseFloat(withMotion[1].delay), 'sin movimiento reducido el último eslabón debe esperar más que el segundo');
  assert.notEqual(withMotion[5].anim, 'none');
  assert.ok(reduced.every(n => n.anim === 'none' && parseFloat(n.dur) === 0 && parseFloat(n.delay) === 0), `con movimiento reducido: ${JSON.stringify(reduced[5])}`);
});


test('M0: teclado y lector de pantalla: eslabones como botones con nombre completo, selección marcada y enlace al módulo', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await goStage(page, 1); await settle(page, 200);
  await page.focus('.m0-node[data-value="wsi-pyramid"]'); await page.keyboard.press('Enter'); await settle(page, 150);
  assert.equal(await page.$eval('.m0-node[data-value="wsi-pyramid"]', b => b.getAttribute('aria-pressed')), 'true');
  assert.equal(await page.$$eval('.m0-node[aria-pressed="true"]', n => n.length), 1);
  assert.match(await page.$eval('.m0-node[data-value="wsi-pyramid"]', b => b.textContent), /M2.*WSI/);
  assert.equal(await page.$eval('.m0-flow', o => o.tagName === 'OL' && o.getAttribute('aria-label').length > 10), true);
  assert.deepEqual(await page.$$eval('.m0-flow svg', s => [s.length, s.every(x => x.closest('[aria-hidden="true"]'))]), [11, true], 'los iconos y flechas deben ocultarse al lector de pantalla');
  await click(page, '#apoyo-body [data-jump="wsi-pyramid"]'); await settle(page, 300);
  assert.equal(await page.evaluate(() => window.__pdia.state.stage), 3, 'el botón del Apoyo no abre M2');
  noErrors(log, 'teclado'); await page.close();
});


/* ---------------------------------------------------------------- Ajustes A1, A2 y A4 de la revisión */
test('A1: "Inyectar un fallo" tiene su propio "?" (40 palabras o menos) con enlace al tema "Cómo leer el mapa y el fallo"', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 250);
    const sel = '.m0-causes .help[data-help="m0cause"]';
    assert.equal((await page.$$(sel)).length, 1, `${w}/${lang}: falta el "?" junto a "Inyectar un fallo"`);
    const near = await page.evaluate(sel2 => { const b = document.querySelector(sel2).getBoundingClientRect(), l = document.querySelector('#m0-causes-l').getBoundingClientRect(); return { dx: b.left - l.right, dy: Math.abs((b.top + b.bottom) / 2 - (l.top + l.bottom) / 2) }; }, sel);
    assert.ok(near.dx >= 0 && near.dx < 16 && near.dy < 14, `${w}/${lang}: el "?" no está pegado al rótulo ${JSON.stringify(near)}`);
    await click(page, sel);
    const r = await page.evaluate(() => { const p = document.querySelector('#help-pop'); return { open: !p.hidden, text: p.querySelector('p').textContent, topic: p.querySelector('[data-apoyo-open]')?.dataset.apoyoOpen }; });
    assert.ok(r.open && words(r.text) <= 40 && words(r.text) > 8 && !/^help\./.test(r.text), `${w}/${lang}: ayuda de "Inyectar un fallo" (${words(r.text)} palabras)`);
    assert.equal(r.topic, 'map', 'el enlace debe llevar al tema "Cómo leer el mapa y el fallo"');
    await click(page, '#help-pop .help-more'); await settle(page, 500);
    assert.equal(await topic(page), 'map');
    assert.match(await page.$eval('#apoyo-h', e => e.textContent), lang === 'es' ? /Cómo leer el mapa y el fallo/ : /How to read the map and the fault/);
    noErrors(log, `A1 ${w} ${lang}`); await page.close();
  }
});


test('A2: la franja "simulado y real" tiene un solo acceso al detalle (el enlace), sin un "?" que haga lo mismo', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 250);
    const r = await page.evaluate(() => { const b = document.querySelector('#m0-sec-real'); return { links: b.querySelectorAll('.m0-band-more').length, helps: b.querySelectorAll('.help').length, opens: [...b.querySelectorAll('[data-apoyo-open],[data-topic]')].map(e => e.dataset.apoyoOpen || e.dataset.topic) }; });
    assert.deepEqual(r, { links: 1, helps: 0, opens: ['real'] }, `${lang}: accesos duplicados en la franja`);
    noErrors(log, `A2 ${lang}`); await page.close();
  }
});


test('A4: a 768 px las pestañas de módulo que quedan como círculos con el código tienen nombre accesible y title con código y nombre, en ES y EN', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: 768, height: 1024, lang });
    await goStage(page, 1); await settle(page, 250);
    const tabs = await page.$$eval('#stage-nav .stage-btn', bs => bs.map(b => ({ code: b.querySelector('.num').textContent, lbl: b.querySelector('.lbl').textContent, lblShown: getComputedStyle(b.querySelector('.lbl')).display !== 'none', aria: b.getAttribute('aria-label'), title: b.getAttribute('title'), w: b.getBoundingClientRect().width, active: b.classList.contains('active') })));
    assert.ok(tabs.length >= 5);
    assert.ok(tabs.some(x => !x.lblShown), 'a 768 px debe haber pestañas reducidas al código');
    for (const x of tabs) {
      assert.equal(x.aria, `${x.code} ${x.lbl}`, `${lang}/${x.code}: nombre accesible`);
      assert.equal(x.title, x.aria, `${lang}/${x.code}: el title debe repetir el nombre`);
      assert.ok(x.lbl.trim().length > 2 && x.w >= 24, `${lang}/${x.code}: pestaña sin nombre o demasiado pequeña (${x.w})`);
    }
    assert.equal(new Set(tabs.map(x => x.aria)).size, tabs.length, 'los nombres deben ser distintos');
    // el árbol de accesibilidad entrega ese nombre
    const snap = await page.accessibility.snapshot({ root: await page.$('#stage-nav') });
    const names = (snap.children || []).filter(n => n.role === 'button').map(n => n.name);
    assert.deepEqual(names, tabs.map(x => x.aria), `${lang}: el árbol de accesibilidad no coincide`);
    noErrors(log, `A4 ${lang}`); await page.close();
  }
});


test('M1 y M2 usan el Banco con controles junto al simulador: proximidad menor de 24 px, simulador entero a la vista y fijo, a 1440 y a 768, en ES y EN', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) for (const m of MIG) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, m.stage); await settle(page, 500);
    assert.equal((await page.$$(`#${m.banco}.banco.banco-side`)).length, 1, `${m.code}: el banco debe usar la disposición side`);
    const r = await proximidad(page, m.banco, `${m.code}/${w}/${lang}`);
    assert.equal(r.side, w >= 980, `${m.code}/${w}: disposición ${r.side ? 'en columnas' : 'apilada'}`);
    noErrors(log, `banco ${m.code} ${w} ${lang}`); await page.close();
  }
});

