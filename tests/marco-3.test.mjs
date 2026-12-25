/* v2.0b1 · Marco de diseño (especificaciones/diseno-ux.md, sección 10). Cada prueba mira lo que una persona ve y lleva control negativo
 * (se ejecuta contra la base a8153e6 o con la corrección quitada y debe fallar). Se prueba M0, el único módulo migrado al marco en esta entrega. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, clickLibre, OUT } from './lib/harness.mjs';
import { hiddenViolations } from './lib/checks.mjs';
import { proximidad } from './lib/banco.mjs';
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
const MIG = [{ stage: 2, id: 'scanner', code: 'M1', pred: 'scanner', banco: 'm1-sec-scan', codeSec: 'm1-sec-code', own: ['types', 'art', 'zdepth', 'compression', 'stain'], ncorrect: 0 }, { stage: 3, id: 'wsi-pyramid', code: 'M2', pred: 'wsi-pyramid', banco: 'm2-sec-nucleus', codeSec: 'm2-sec-code', own: ['pyr', 'mag', 'optics', 'alias', 'resample', 'patch', 'fail', 'formats'], ncorrect: 1 }];
const mrect = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });

test('M1 y M2 migrados: Apoyo con sus temas, sin métricas, código ni predicción en el Apoyo, leyenda de procedencia una vez y código solo en su sección', async () => {
  for (const lang of LANGS) for (const m of MIG) {
    const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang });
    await goStage(page, m.stage); await settle(page, 400);
    assert.equal(await page.$eval('#editorial-sidebar', e => e.innerHTML.trim()), '', `${m.code}: el panel antiguo no debe tener contenido`);
    assert.equal(await page.$eval('#apoyo', a => a.hidden), false);
    const opts = await page.$$eval('#apoyo-topic option', o => o.map(x => x.value));
    assert.deepEqual(opts, [...m.own, 'intro', 'provenance', 'glossary', 'references', 'teacher'], `${m.code}: temas del Apoyo`);
    const bad = /Métricas en vivo|Live metrics|Código equivalente|Equivalent code|Predicción previa|Prior prediction|Prediction\./;
    let provCount = 0;
    for (const id of opts) {
      await page.evaluate(i => window.__pdia.ui.abrirTema(i), id); await settle(page, 80);
      const r = await page.evaluate(() => ({ txt: document.querySelector('#apoyo-body').innerText, pre: document.querySelectorAll('#apoyo-body pre, #apoyo-body .code-block').length, prov: document.querySelectorAll('#apoyo-body .w2-kv .prov').length, pred: document.querySelectorAll('#apoyo-body .pred-opt').length, sw: document.querySelector('#apoyo-body').scrollWidth - document.querySelector('#apoyo-body').clientWidth }));
      assert.doesNotMatch(r.txt, bad, `${m.code}/${id}: bloque que debe ir en otro sitio`);
      assert.equal(r.pre, 0, `${m.code}/${id}: código en el Apoyo`); assert.equal(r.pred, 0, `${m.code}/${id}: predicción en el Apoyo`); assert.ok(r.sw <= 1, `${m.code}/${id}: desbordamiento ${r.sw}`);
      provCount += r.prov;
    }
    assert.equal(provCount, 5, `${m.code}: la leyenda de procedencia debe aparecer una vez (cinco etiquetas), no ${provCount}`);
    // el código vive solo en su sección, plegada
    const code = await page.evaluate(sec => ({ fuera: [...document.querySelectorAll('pre, .code-block')].filter(e => !e.closest(`#${sec}`)).length, n: document.querySelectorAll(`#${sec}`).length, open: document.getElementById(sec).open }), m.codeSec);
    assert.deepEqual(code, { fuera: 0, n: 1, open: false }, `${m.code}: código fuera de CodigoModulo`);
    // la tabla de familias y de formatos ya no está en el Taller
    assert.equal(await page.$$eval('#work2d table.fam, #work2d #m1-sec-types', e => e.length), 0, 'familias en el Taller');
    if (m.id === 'wsi-pyramid') assert.equal(await page.$$eval('#m2-sec-formats table', e => e.length), 0, 'la tabla de formatos sigue en el Taller');
    // referencias a 12 px o menos
    await page.evaluate(() => window.__pdia.ui.abrirTema('references')); await settle(page, 80);
    assert.ok(await page.$$eval('#apoyo-body .refs li', l => l.length > 2 && l.every(x => parseFloat(getComputedStyle(x).fontSize) <= 12)), `${m.code}: referencias de más de 12 px`);
    noErrors(log, `migración ${m.code} ${lang}`); await page.close();
  }
});


test('M1 y M2: la predicción responde con mensaje visible junto a las opciones, dentro de la ventana, y el Taller conserva el título que abre su tema', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) for (const m of MIG) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, m.stage); await settle(page, 400);
    for (let i = 0; i < 3; i++) {
      await clickLibre(page, `#${m.pred}-pred .pred-opt[data-value="${i}"]`);
      const r = await page.evaluate(id => { const fb = document.querySelector(`#${id}-pred-fb`), q = fb.getBoundingClientRect(), o = document.querySelector(`#${id}-pred .pred-opts`).getBoundingClientRect(); return { hidden: fb.hidden, display: getComputedStyle(fb).display, text: fb.textContent, top: q.top, bottom: q.bottom, vh: window.innerHeight, gap: q.top - o.bottom, inside: !!fb.closest('.banco') }; }, m.pred);
      assert.equal(r.hidden, false, `${m.code}/${w}/${lang}/${i}: sin mensaje`); assert.notEqual(r.display, 'none');
      assert.ok(r.top >= 0 && r.bottom <= r.vh, `${m.code}/${w}/${lang}/${i}: fuera de la ventana`);
      assert.ok(r.gap >= 0 && r.gap < 24 && r.inside, `${m.code}: el mensaje no está junto a las opciones dentro del banco`);
      assert.match(r.text, i === m.ncorrect ? (lang === 'es' ? /Correcto/ : /Correct/) : (lang === 'es' ? /No es esa|No es/ : /Not that|Not/), `${m.code}/${i}: veredicto`);
    }
    noErrors(log, `predicción ${m.code} ${w} ${lang}`); await page.close();
  }
});


test('M1 y M2 migrados: el título del banco abre su tema, la franja en vivo sigue a los controles, el código sigue a la configuración y los campos manuales de M2 no ocupan sitio con el perfil de M1', async () => {
  const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang: 'es' });
  await goStage(page, 2); await settle(page, 400);
  await click(page, '#m1-sec-scan .sec-link'); await settle(page, 200);
  assert.equal(await topic(page), 'types');
  const k0 = await page.$eval('#m1-k-size', e => e.textContent);
  await page.evaluate(() => window.__pdia.setState('m1.compression', 'lossy')); await page.evaluate(() => window.__pdia.setState('m1.zPlanes', 5)); await settle(page, 300);
  assert.notEqual(await page.$eval('#m1-k-size', e => e.textContent), k0, 'la franja no sigue a los controles');
  await page.evaluate(() => window.__pdia.setState('m1.family', 'low-cost')); await settle(page, 300);
  assert.match(await page.$eval('#apoyo-body .fam-ficha.hl h4', e => e.textContent), /Bajo costo/, 'la ficha de la familia vigente no se marca');
  await click(page, '#m1-sec-code summary'); assert.match(await page.$eval('#m1-sec-code pre', e => e.textContent), /z_planes = 5/, 'el código no refleja los planos Z');
  await goStage(page, 3); await settle(page, 400);
  const manual = await page.$eval('#m2-mpp-manual', e => ({ hidden: e.hidden, display: getComputedStyle(e).display, h: e.getBoundingClientRect().height }));
  assert.deepEqual([manual.display, manual.h], ['none', 0], 'campos manuales visibles con el perfil de M1 como origen');
  await page.evaluate(() => window.__pdia.setState('m2.mppSource', 'manual')); await settle(page, 200);
  assert.ok(await page.$eval('#m2-mpp-manual', e => e.getBoundingClientRect().height > 20), 'los campos manuales deben verse con origen manual');
  await click(page, '#m2-sec-formats .sec-link'); await settle(page, 200);
  assert.equal(await topic(page), 'formats'); assert.equal(await page.$$eval('#apoyo-body .fam-ficha', e => e.length), 6);
  // el código de M2 sigue a la región y tiene los cuatro fragmentos
  await page.evaluate(() => window.__pdia.setState('m2.sel.x', 1234)); await settle(page, 200);
  await click(page, '#m2-sec-code summary'); await click(page, '#m2-sec-code [data-set="m2.snippet"][data-value="read"]');
  assert.match(await page.$eval('#m2-sec-code .codigo-frag[data-frag="read"] pre', e => e.textContent), /1234/);
  assert.equal(await page.$$eval('#m2-sec-code .codigo-frag:not([hidden])', e => e.length), 1);
  assert.equal(await page.$$eval('#m2-sec-code [data-set="m2.snippet"]', e => e.length), 4);
  noErrors(log, 'migración vivo'); await page.close();
});


/* ---------------------------------------------------------------- 9. ES y EN: recorrido de M0 y Apoyo */
test('M0 y su Apoyo en ES, EN y pseudo: sin errores, sin desbordamiento horizontal y sin texto fijo en el código', async () => {
  for (const [w, h] of SIZES) for (const lang of ['es', 'en', 'pseudo']) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 200);
    await abrirApoyo(page);
    for (const id of ['map', 'scanner', 'wsi-pyramid', 'qc-tiling', 'encoder-shift', 'mil-attention', 'xai-threshold', 'real', 'intro', 'provenance', 'glossary', 'references', 'teacher']) {
      await page.evaluate(i => window.__pdia.ui.abrirTema(i), id); await settle(page, 60);
      const o = await page.evaluate(() => { const b = document.querySelector('#apoyo-body'), a = document.querySelector('#apoyo'); return { sw: b.scrollWidth, cw: b.clientWidth, aw: a.scrollWidth, acw: a.clientWidth }; });
      assert.ok(o.sw <= o.cw + 1 && o.aw <= o.acw + 1, `${w}/${lang}/${id}: desbordamiento horizontal ${JSON.stringify(o)}`);
    }
    await plegarBloque(page);
    for (const cause of ['scanner', 'blur', 'stain', 'center']) {
      await page.evaluate(c => window.__pdia.setState('m0.cause', c), cause); await settle(page, 80);
      const o = await page.evaluate(() => { const a = document.querySelector('#work2d'); return { sw: a.scrollWidth, cw: a.clientWidth }; });
      assert.ok(o.sw <= o.cw + 1, `${w}/${lang}/${cause}: desbordamiento horizontal del Taller ${JSON.stringify(o)}`);
      const overflowNode = await page.$$eval('.m0-node', n => n.filter(b => b.scrollWidth > b.clientWidth + 1).length);
      assert.equal(overflowNode, 0, `${w}/${lang}/${cause}: el texto de un eslabón se sale de su caja`);
    }
    noErrors(log, `M0 ${w} ${lang}`); await page.close();
  }
});


test('M0: no queda ninguna referencia a la ruta P, al filtro de nivel ni al bloque de glosario del Taller', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 200);
    const text = await page.evaluate(() => document.querySelector('#work2d').innerText + ' ' + document.querySelector('#stage-nav').innerText);
    assert.doesNotMatch(text, /Ruta P|P route|próximamente|coming soon|Fundamentos|Foundations|v2\.0c/i);
    assert.equal(await page.$$eval('#work2d .m0-chip, #work2d [data-track], #work2d #m0-sec-glossary, #work2d #m0-sec-route', n => n.length), 0);
    assert.equal(await page.$eval('.stage-btn[data-stage="1"] .lbl', e => e.textContent), lang === 'es' ? 'Inicio' : 'Home');
    noErrors(log, `limpieza ${lang}`); await page.close();
  }
});


test('M0: los eslabones sin taller propio (E2 a E5) llevan "En camino" y M1 y M2 no; ninguna caja dice "provisional"; la franja de real y simulado tiene dos columnas cortas y ya no repite el aviso de simulado (v2.0b2.2)', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 200);
    const marks = await page.$$eval('.m0-node', n => n.map(b => { const s = b.querySelector('.m0-soon'); return s ? s.textContent.trim() : ''; }));
    assert.deepEqual(marks.map(Boolean), [false, false, true, true, true, true], `${w}/${lang}: marca "En camino" ${marks}`);
    assert.ok(marks.slice(2).every(m => m === (lang === 'es' ? 'En camino' : 'Coming next')), `${w}/${lang}: texto de la marca ${marks}`);
    assert.doesNotMatch(await page.$eval('.m0-flow', e => e.textContent), /provisional/i, `${w}/${lang}: el mapa dice "provisional"`);
    const band = await page.evaluate(() => {
      const b = document.querySelector('#m0-sec-real'), cols = [...b.querySelectorAll('.m0-band-cols > p')].map(p => ({ left: Math.round(p.getBoundingClientRect().left), top: Math.round(p.getBoundingClientRect().top), words: p.textContent.trim().split(/\s+/).length }));
      return { text: b.textContent, cols, tag: !!b.querySelector('.sim-tag'), h: b.getBoundingClientRect().height };
    });
    assert.equal(band.cols.length, 2); assert.ok(band.cols.every(c => c.words <= 14), 'las columnas deben ser cortas');
    assert.equal(band.tag, false, 'la franja no repite la etiqueta simulado (el aviso está en la portada)');
    if (w >= 1440) assert.ok(band.cols[1].left > band.cols[0].left + 100 && band.cols[0].top === band.cols[1].top, 'en escritorio las dos columnas van lado a lado');
    assert.ok(band.h < 150, `la franja es demasiado alta (${band.h})`);
    noErrors(log, `franja ${w} ${lang}`); await page.close();
  }
});


/* ---------------------------------------------------------------- D49: un solo desplazamiento en pantallas estrechas */
test('D49: a 768 x 1024 el Taller de M0, M1 y M2 fluye en la página (sin ventana propia con desplazamiento), las pestañas quedan fijas y la página llega al Apoyo, en ES y EN', async () => {
  for (const lang of LANGS) for (const st of [1, 2, 3]) {
    const { page, log } = await openPage(browser, srv.url, { width: 768, height: 1024, lang });
    await goStage(page, st); await settle(page, 500);
    const r = await page.evaluate(() => {
      const w = document.getElementById('work2d'), cs = getComputedStyle(w), vp = document.getElementById('viewport');
      // contenedores con desplazamiento vertical propio y contenido que se desborda dentro del Taller o del Apoyo
      const propios = [...document.querySelectorAll('#viewport, #viewport *, #apoyo, #apoyo *')].filter(e => { const o = getComputedStyle(e).overflowY; return (o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1; }).map(e => e.id || e.className);
      return { pos: cs.position, oy: cs.overflowY, sh: w.scrollHeight, ch: w.clientHeight, vh: vp.getBoundingClientRect().height, doc: document.documentElement.scrollHeight, inner: innerHeight, propios, tabsVar: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tabs-h')), tabsH: document.getElementById('stage-nav').offsetHeight };
    });
    const tag = `${lang}/M${st - 1}`;
    assert.notEqual(r.pos, 'absolute', `${tag}: #work2d sigue siendo una ventana absoluta`);
    assert.ok(!['auto', 'scroll'].includes(r.oy) || r.sh <= r.ch + 1, `${tag}: #work2d tiene desplazamiento interno (${r.sh} > ${r.ch})`);
    assert.ok(r.sh <= r.ch + 1, `${tag}: #work2d desborda su caja (${r.sh} > ${r.ch})`);
    assert.deepEqual(r.propios, [], `${tag}: hay contenedores con desplazamiento vertical propio`);
    assert.ok(r.vh >= r.sh - 1, `${tag}: el visor no contiene el Taller entero`);
    assert.ok(Math.abs(r.tabsVar - r.tabsH) <= 1, `${tag}: --tabs-h (${r.tabsVar}) no coincide con la barra de pestañas (${r.tabsH})`);
    // la página se desplaza hasta el Apoyo: el botón lo despliega y la página (no el Taller) baja hasta él
    await page.click('#btn-panel'); await settle(page, 400);
    for (let k = 0, y0 = -1; k < 40; k++) { const y = await page.evaluate(() => scrollY); if (y === y0) break; y0 = y; await settle(page, 150); }   // el desplazamiento suave termina
    const v = await page.evaluate(() => { const a = document.getElementById('apoyo').getBoundingClientRect(), w = document.getElementById('work2d'), t = document.getElementById('stage-nav').getBoundingClientRect(); return { top: a.top, vh: innerHeight, y: scrollY, doc: document.documentElement.scrollHeight, fin: scrollY + innerHeight >= document.documentElement.scrollHeight - 2, wst: w.scrollTop, tabsTop: t.top }; });
    assert.equal(v.wst, 0, `${tag}: el Taller se desplazó por dentro`);
    if (v.doc > v.vh + 50) assert.ok(v.y > 0, `${tag}: la página no se desplazó hasta el Apoyo`);
    assert.ok(v.top < v.vh - 120 && (v.top < v.vh * 0.6 || v.fin), `${tag}: el Apoyo no queda a la vista (${JSON.stringify(v)})`);
    assert.ok(Math.abs(v.tabsTop) <= 1, `${tag}: las pestañas no quedan fijas arriba (${v.tabsTop})`);
    // el aviso al cambiar de modalidad aparece dentro de la ventana, no al final de un Taller de miles de píxeles
    await page.evaluate(() => window.scrollTo(0, 0)); await settle(page, 200);
    await page.click('#modality-seg [data-value="pap"]'); await settle(page, 300);
    const toast = await page.evaluate(() => { const e = document.getElementById('toast'), q = e.getBoundingClientRect(); return { show: e.classList.contains('show'), top: q.top, bottom: q.bottom, vh: innerHeight }; });
    assert.ok(toast.show && toast.top >= 0 && toast.bottom <= toast.vh, `${tag}: el aviso de modalidad queda fuera de la ventana ${JSON.stringify(toast)}`);
    noErrors(log, `D49 ${tag}`); await page.close();
  }
});

test('D49: a 1440 x 900 el Taller conserva su ventana con desplazamiento propio y el Apoyo a su lado (sin cambios)', async () => {
  for (const st of [1, 2, 3]) {
    const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang: 'es' });
    await goStage(page, st); await settle(page, 400);
    const r = await page.evaluate(() => { const w = document.getElementById('work2d'), cs = getComputedStyle(w), a = document.getElementById('apoyo').getBoundingClientRect(), t = w.getBoundingClientRect(); return { pos: cs.position, oy: cs.overflowY, docOk: document.documentElement.scrollHeight <= innerHeight + 1, lado: a.left >= t.right - 0.5 }; });
    assert.deepEqual([r.pos, r.oy, r.docOk, r.lado], ['absolute', 'auto', true, true], `M${st - 1}: el escritorio cambió ${JSON.stringify(r)}`);
    noErrors(log, `D49 1440 M${st - 1}`); await page.close();
  }
});
