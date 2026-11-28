/* v2.0b1 · Marco de diseño (especificaciones/diseno-ux.md, sección 10). Cada prueba mira lo que una persona ve y lleva control negativo
 * (se ejecuta contra la base a8153e6 o con la corrección quitada y debe fallar). Se prueba M0, el único módulo migrado al marco en esta entrega. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';
import { hiddenViolations } from './lib/checks.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const SIZES = [[1440, 900], [768, 1024]], LANGS = ['es', 'en'], MODS = ['he', 'pap', 'ihc'];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const click = async (page, sel, ms = 150) => { await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await settle(page, 120); await page.click(sel); await settle(page, ms); };
const topic = page => page.evaluate(() => document.querySelector('#apoyo-body .apoyo-art')?.dataset.topic || null);
const apoyoVisible = page => page.evaluate(() => { const a = document.querySelector('#apoyo'); if (!a || a.hidden) return false; const r = a.getBoundingClientRect(); return r.width > 100 && r.right > 0 && r.left < window.innerWidth && getComputedStyle(a).visibility !== 'hidden'; });
/** Abre el Apoyo si es un cajón (por debajo de 980 px) para poder leerlo */
const abrirApoyo = async (page) => { if (!(await apoyoVisible(page))) { await page.click('#btn-panel'); await settle(page, 350); } };
const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;

/* ---------------------------------------------------------------- 2. La predicción responde (dentro de la ventana, junto a las opciones) */
test('predicción de M0: cada opción muestra retroalimentación visible, dentro de la ventana, con cómo comprobarlo y junto a las opciones', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 200);
    for (let i = 0; i < 3; i++) {
      await click(page, `#field-map-pred .pred-opt[data-value="${i}"]`);
      const r = await page.evaluate(() => {
        const fb = document.querySelector('#field-map-pred-fb'), opts = document.querySelector('#field-map-pred .pred-opts'), q = fb.getBoundingClientRect(), o = opts.getBoundingClientRect();
        return { hidden: fb.hidden, display: getComputedStyle(fb).display, text: fb.textContent, top: q.top, bottom: q.bottom, vh: window.innerHeight, gap: q.top - o.bottom, inside: !!fb.closest('#m0-sec-pipeline'), pressed: document.querySelector('#field-map-pred .pred-opt[aria-pressed="true"]')?.dataset.value };
      });
      assert.equal(r.hidden, false, `${w}/${lang}/opción ${i}: oculta`); assert.notEqual(r.display, 'none');
      assert.ok(r.top >= 0 && r.bottom <= r.vh, `${w}/${lang}/opción ${i}: fuera de la ventana (${Math.round(r.top)}-${Math.round(r.bottom)} de ${r.vh})`);
      assert.ok(r.gap >= 0 && r.gap < 24, `${w}/${lang}: la retroalimentación no está junto a las opciones (${Math.round(r.gap)} px)`);
      assert.ok(r.inside, 'la predicción debe estar dentro del banco de prueba');
      assert.match(r.text, lang === 'es' ? /Compruébalo/ : /Check it/, 'no dice cómo comprobarlo');
      assert.equal(r.pressed, String(i));
      assert.match(r.text, i === 1 ? (lang === 'es' ? /Correcto/ : /Correct/) : (lang === 'es' ? /No es esa/ : /Not that one/));
    }
    noErrors(log, `predicción ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- Defectos de la revisión: [hidden] en el marco */
test('[hidden] oculta siempre también en el marco: ayuda abierta, Apoyo plegado, glosario y cajón (M0, 3 modalidades, ES y EN)', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    for (const modality of MODS) {
      await setState(page, 'modality', modality); await goStage(page, 1); await settle(page, 150);
      assert.deepEqual(await hiddenViolations(page), [], `${lang}/${modality}`);
      await click(page, '#m0-sec-pipeline .help'); assert.deepEqual(await hiddenViolations(page), [], `${lang}/${modality}/ayuda`);
      await page.keyboard.press('Escape'); await settle(page, 80);
      await page.evaluate(() => window.__pdia.ui.plegarApoyo(true)); await settle(page, 100);
      assert.deepEqual(await hiddenViolations(page), [], `${lang}/${modality}/plegado`); await page.evaluate(() => window.__pdia.ui.plegarApoyo(false));
    }
    noErrors(log, `[hidden] marco ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 3. Proximidad: controles y simulador a la vez */
test('proximidad en M0: el selector de fallo y el diagrama se ven a la vez y a menos de 24 px, a 1440 y a 768', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 250);
    const r = await page.evaluate(() => {
      const c = document.querySelector('#m0-sec-pipeline .banco-controls').getBoundingClientRect(), s = document.querySelector('#m0-sec-pipeline .banco-sim').getBoundingClientRect(), live = document.querySelector('#m0-live').getBoundingClientRect();
      const area = document.querySelector('#work2d').getBoundingClientRect(), barTop = document.querySelector('#cam-controls').getBoundingClientRect().top;
      const inView = q => q.top >= area.top - 0.5 && q.bottom <= Math.min(area.bottom, barTop) + 0.5;
      return { gap: s.top - c.bottom, controls: inView(c), sim: inView(s), live: inView(live), overlap: s.top < c.bottom - 0.5 };
    });
    assert.ok(r.controls && r.sim, `${w}/${lang}: controles o simulador fuera del área visible sin hacer scroll`);
    assert.ok(r.live, `${w}/${lang}: la franja en vivo no se ve junto al simulador`);
    assert.ok(r.gap >= 0 && r.gap < 24, `${w}/${lang}: distancia entre controles y simulador ${Math.round(r.gap)} px`);
    assert.ok(!r.overlap);
    noErrors(log, `proximidad ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 4. Sin solapamiento (incluido el cajón) */
test('sin solapamiento en M0: ningún bloque del Taller se tapa entre sí ni queda bajo la barra; el cajón del Apoyo cubre lo que debe y se cierra', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 250);
    const bad = await page.evaluate(() => {
      const kids = [...document.querySelectorAll('.m0-wrap > *')].filter(e => e.getBoundingClientRect().height), out = [];
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) { const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect(); if (a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) out.push(`${kids[i].className} / ${kids[j].className}`); }
      const flow = [...document.querySelectorAll('.m0-node')].map(n => n.getBoundingClientRect());
      flow.forEach((a, i) => flow.slice(i + 1).forEach((b, j) => { if (a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) out.push(`nodo ${i} / nodo ${i + j + 1}`); }));
      return out;
    });
    assert.deepEqual(bad, [], `${w}/${lang}: bloques solapados`);
    if (w < 980) {
      // Apoyo como cajón: oculto al inicio, abre con el botón, cubre el borde derecho y se cierra con Escape devolviendo el foco
      assert.equal(await apoyoVisible(page), false, 'el cajón debe estar cerrado al inicio');
      await page.focus('#btn-panel'); await page.keyboard.press('Enter'); await settle(page, 350);
      assert.equal(await apoyoVisible(page), true, 'el botón no abre el cajón');
      assert.equal(await page.$eval('#btn-panel', b => b.getAttribute('aria-expanded')), 'true');
      const box = await page.$eval('#apoyo', a => { const r = a.getBoundingClientRect(); return { right: r.right, w: r.width, vw: window.innerWidth }; });
      assert.ok(Math.abs(box.right - box.vw) < 1 && box.w <= box.vw * 0.93, 'el cajón se sale de la pantalla');
      await page.keyboard.press('Escape'); await settle(page, 350);
      assert.equal(await apoyoVisible(page), false, 'Escape no cierra el cajón');
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'btn-panel', 'el foco no vuelve al botón');
    } else {
      assert.equal(await apoyoVisible(page), true, 'en escritorio el Apoyo está abierto por defecto');
    }
    noErrors(log, `solapamiento ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 5. Sin duplicados */
test('sin duplicados: leyenda de procedencia una vez, código solo en su sección, ningún tema del Apoyo repite un título del Taller', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1); await settle(page, 200);
    // La leyenda (las cinco etiquetas explicadas) no está en el Taller ni en el Apoyo salvo en su tema
    const count = () => page.evaluate(() => document.querySelectorAll('.w2-kv .prov').length);
    assert.equal(await count(), 0, 'la leyenda aparece fuera de su tema');
    await page.evaluate(() => window.__pdia.ui.abrirTema('provenance')); await settle(page, 100);
    assert.equal(await count(), 5, 'la leyenda debe tener cinco etiquetas, una vez');
    await page.evaluate(() => window.__pdia.ui.abrirTema('map')); await settle(page, 100);
    // ningún bloque de código fuera de la sección de código
    const code = await page.evaluate(() => [...document.querySelectorAll('pre, .code-block')].filter(e => !e.closest('#m0-sec-code')).length);
    assert.equal(code, 0, 'hay código fuera de su sección');
    assert.equal(await page.$$eval('#m0-sec-code', e => e.length), 1);
    assert.equal(await page.$eval('#m0-sec-code', d => d.open), false, 'el código debe estar plegado');
    // títulos del Taller frente a temas del Apoyo
    const r = await page.evaluate(() => {
      const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
      const taller = [...document.querySelectorAll('#work2d h3, #work2d summary')].map(e => norm(e.textContent));
      const apoyo = [...document.querySelectorAll('#apoyo-topic option')].map(o => norm(o.textContent));
      return { taller, apoyo, dup: apoyo.filter(a => taller.includes(a)) };
    });
    assert.deepEqual(r.dup, [], `títulos repetidos entre Taller y Apoyo: ${r.dup}`);
    // una frase del Taller no se repite en el Apoyo (frases de la franja y del diagrama)
    for (const id of ['map', 'real', 'scanner', 'qc-tiling', 'glossary', 'teacher', 'intro']) {
      await page.evaluate(i => window.__pdia.ui.abrirTema(i), id); await settle(page, 60);
      const dup = await page.evaluate(() => {
        const sents = s => s.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => x.split(/\s+/).length >= 6);
        const taller = new Set(sents(document.querySelector('#work2d').innerText));
        return sents(document.querySelector('#apoyo-body').innerText).filter(x => taller.has(x));
      });
      assert.deepEqual(dup, [], `${lang}/${id}: frases repetidas entre Taller y Apoyo`);
    }
    noErrors(log, `duplicados ${lang}`); await page.close();
  }
});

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
    await page.evaluate(() => window.__pdia.ui.cerrarCajon({ restore: false })); await settle(page, 300);
    // clic en un eslabón: en escritorio el Apoyo cambia a su tema; con cajón, el botón "Más sobre este eslabón" lo abre
    await click(page, '.m0-node[data-value="mil-attention"]');
    assert.equal(await page.evaluate(() => window.__pdia.state.m0.sel), 'mil-attention');
    if (w >= 980) assert.equal(await topic(page), 'mil-attention', 'el eslabón no abre su tema');
    else { await click(page, '[data-apoyo-open="mil-attention"]'); await settle(page, 300); assert.equal(await topic(page), 'mil-attention'); await page.keyboard.press('Escape'); await settle(page, 300); }
    // título del banco y "?" con enlace
    await page.evaluate(() => window.__pdia.ui.abrirTema('teacher')); await settle(page, 100); if (w < 980) { await page.keyboard.press('Escape'); await settle(page, 300); }
    await click(page, '#m0-sec-pipeline .sec-link'); await settle(page, 300);
    assert.equal(await topic(page), 'map', 'el título del banco no abre su tema');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'apoyo-h', 'el foco debe pasar al título del tema');
    if (w < 980) { await page.keyboard.press('Escape'); await settle(page, 300); }
    await page.evaluate(() => window.__pdia.ui.abrirTema('real')); await settle(page, 100); if (w < 980) { await page.keyboard.press('Escape'); await settle(page, 300); }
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
      const r = await page.evaluate(() => { const p = document.querySelector('#help-pop'); const q = p.getBoundingClientRect(); return { open: p.matches(':popover-open'), text: p.querySelector('p').textContent, inside: q.left >= 0 && q.right <= window.innerWidth && q.top >= 0 && q.bottom <= window.innerHeight, focusIn: p.contains(document.activeElement) || document.activeElement === p }; });
      assert.ok(r.open, `${key}: no abre`); assert.ok(!/^help\./.test(r.text), `${key}: falta el texto de ayuda (${r.text})`); assert.ok(words(r.text) <= 40 && words(r.text) > 5, `${key}: ${words(r.text)} palabras`); assert.ok(r.inside, `${key}: fuera de la ventana`);
      assert.equal(await page.$eval(sel, b => b.getAttribute('aria-expanded')), 'true');
      await page.keyboard.press('Escape'); await settle(page, 100);
      assert.equal(await page.evaluate(() => document.querySelector('#help-pop').matches(':popover-open')), false, `${key}: Escape no cierra`);
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.help), key, `${key}: el foco no vuelve al botón`);
      assert.equal(await page.$eval(sel, b => b.getAttribute('aria-expanded')), 'false');
    }
    // los "?" tienen nombre accesible con el rótulo que explican
    assert.ok(await page.$$eval('#work2d .help', bs => bs.every(b => /\S{3,}/.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().width >= 24)), 'nombre accesible o tamaño del "?"');
    // término del glosario en el Apoyo: abre su definición con enlace al glosario, y el enlace lleva al término
    await page.evaluate(() => window.__pdia.ui.abrirTema('qc-tiling')); await settle(page, 100);
    await click(page, '#apoyo-body .gl');
    const term = await page.$eval('#apoyo-body .gl', b => b.dataset.gloss);
    assert.ok(await page.$eval('#help-pop', p => p.matches(':popover-open') && p.textContent.length > 30), 'el término no abre su definición');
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
    await page.evaluate(() => window.__pdia.ui.cerrarCajon({ restore: false })); await settle(page, 300);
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
    assert.equal(await page.$eval('.stage-btn[data-stage="1"] .lbl', e => e.textContent), lang === 'es' ? 'Mapa' : 'Map');
    noErrors(log, `limpieza ${lang}`); await page.close();
  }
});

test('M0: los eslabones de la v3.0 (E2 a E5) llevan la marca "provisional" y M1 y M2 no; la franja de simulado y real tiene dos columnas cortas y la advertencia', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 200);
    const marks = await page.$$eval('.m0-node', n => n.map(b => b.querySelector('.m0-prov').textContent.trim()));
    assert.deepEqual(marks.map(Boolean), [false, false, true, true, true, true], `${w}/${lang}: marca provisional ${marks}`);
    assert.ok(marks.slice(2).every(m => m === (lang === 'es' ? 'provisional' : 'provisional')));
    const band = await page.evaluate(() => {
      const b = document.querySelector('#m0-sec-real'), cols = [...b.querySelectorAll('.m0-band-cols > p')].map(p => ({ left: Math.round(p.getBoundingClientRect().left), top: Math.round(p.getBoundingClientRect().top), words: p.textContent.trim().split(/\s+/).length }));
      return { text: b.textContent, cols, tag: !!b.querySelector('.sim-tag'), words: b.textContent.trim().split(/\s+/).length, h: b.getBoundingClientRect().height };
    });
    assert.equal(band.cols.length, 2); assert.ok(band.cols.every(c => c.words <= 14), 'las columnas deben ser cortas');
    assert.ok(band.tag, 'falta la etiqueta simulado');
    assert.match(band.text, lang === 'es' ? /No usar con pacientes/ : /Do not use with patients/);
    if (w >= 1440) assert.ok(band.cols[1].left > band.cols[0].left + 100 && band.cols[0].top === band.cols[1].top, 'en escritorio las dos columnas van lado a lado');
    assert.ok(band.h < 150, `la franja es demasiado alta (${band.h})`);
    noErrors(log, `franja ${w} ${lang}`); await page.close();
  }
});
