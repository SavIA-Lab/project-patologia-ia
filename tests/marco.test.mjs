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
test('[hidden] oculta siempre también en el marco: ayuda abierta, Apoyo plegado y glosario (M0, 3 modalidades, ES y EN)', async () => {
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

/* ---------------------------------------------------------------- 4. Sin solapamiento */
test('sin solapamiento en M0: ningún bloque del Taller se tapa entre sí ni queda bajo la barra', async () => {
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
    noErrors(log, `solapamiento ${w} ${lang}`); await page.close();
  }
});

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
test('el Apoyo nunca tapa el Taller: bajo 980 px es un bloque en el flujo bajo el Taller, plegado y desplegado, a 768 y 1440, en ES y EN', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 250);
    const g0 = await geom(page);
    assert.deepEqual(g0.fixed, [], `${w}/${lang}: el Apoyo o algo dentro usa position fixed (${g0.fixed})`);
    assert.equal(g0.backdrop, false, 'no debe haber fondo oscurecido');
    assert.ok(!rectsCross(g0.ap, g0.tl), `${w}/${lang}: el Apoyo se cruza con el Taller ${JSON.stringify([g0.ap, g0.tl])}`);
    assert.equal(g0.hitInApoyo, false);
    if (w < 980) {
      assert.ok(g0.ap.top >= g0.tl.bottom - 0.5, `${w}/${lang}: el Apoyo no está debajo del Taller`);
      assert.equal(g0.pos, 'static', 'el Apoyo estrecho va en el flujo');
      assert.equal(await apoyoVisible(page), false, 'el bloque debe estar plegado al inicio');
      assert.equal(await page.$eval('#btn-panel', b => b.getAttribute('aria-expanded')), 'false');
      // el botón del encabezado lo despliega, lleva la vista hasta él y pone el foco en el tema
      await page.focus('#btn-panel'); await page.keyboard.press('Enter'); await settle(page, 700);
      assert.equal(await apoyoVisible(page), true, 'el botón no despliega el Apoyo');
      assert.equal(await page.$eval('#btn-panel', b => b.getAttribute('aria-expanded')), 'true');
      const v = await page.evaluate(() => { const q = document.querySelector('#apoyo').getBoundingClientRect(); return { top: q.top, vh: window.innerHeight, y: window.scrollY, fin: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2, focus: document.activeElement && document.activeElement.id }; });
      assert.ok(v.y > 0 && v.top >= -2 && v.top < v.vh - 120 && (v.top < v.vh * 0.5 || v.fin), `${w}/${lang}: la vista no llegó al Apoyo (${JSON.stringify(v)})`);
      assert.equal(v.focus, 'apoyo-h', 'el foco debe quedar en el título del tema');
      const g1 = await geom(page);
      assert.ok(g1.sh > g0.sh + 100, 'el Apoyo abierto debe ocupar sitio en la página (flujo), no flotar');
      assert.ok(!rectsCross(g1.ap, g1.tl) && g1.ap.top >= g1.tl.bottom - 0.5, `${w}/${lang}: Apoyo abierto cruza el Taller`);
      assert.deepEqual(g1.fixed, []); assert.equal(g1.hitInApoyo, false);
      assert.equal(g1.tl.bottom, g0.tl.bottom, 'abrir el Apoyo no debe mover ni achicar el Taller');
      // el mismo botón lo pliega cuando se está viendo
      await page.click('#btn-panel'); await settle(page, 300);
      assert.equal(await apoyoVisible(page), false, 'el botón no pliega el Apoyo visible');
      // un "?" con tema lo despliega y lleva la vista hasta él
      await page.evaluate(() => window.scrollTo(0, 0)); await settle(page, 150);
      await click(page, '#m0-sec-pipeline .help'); await click(page, '#help-pop .help-more'); await settle(page, 700);
      assert.equal(await apoyoVisible(page), true, 'el "?" no despliega el Apoyo');
      const v2 = await page.evaluate(() => ({ top: document.querySelector('#apoyo').getBoundingClientRect().top, vh: window.innerHeight, fin: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2, focus: document.activeElement && document.activeElement.id }));
      assert.ok((v2.top < v2.vh * 0.5 || v2.fin) && v2.top < v2.vh - 120 && v2.top > -2, `${w}/${lang}: el "?" no lleva la vista al Apoyo (${JSON.stringify(v2)})`);
      assert.equal(v2.focus, 'apoyo-h');
    } else {
      assert.ok(g0.ap.left >= g0.tl.right - 0.5, 'en escritorio el Apoyo va a la derecha del Taller');
      assert.equal(await apoyoVisible(page), true, 'en escritorio el Apoyo está abierto por defecto');
    }
    noErrors(log, `Apoyo bloque ${w} ${lang}`); await page.close();
  }
});

test('entre 980 y 1200 px el Taller conserva un ancho útil de 640 px o más, sin desbordar ni solapar eslabones, y el Apoyo no lo cruza', async () => {
  for (const w of [981, 1024, 1100, 1200]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: 800, lang });
    await goStage(page, 1); await settle(page, 250);
    for (const cause of ['none', 'center']) {
      await page.evaluate(c => window.__pdia.setState('m0.cause', c), cause); await settle(page, 100);
      const r = await page.evaluate(() => {
        const tl = document.querySelector('#viewport').getBoundingClientRect(), ap = document.querySelector('#apoyo').getBoundingClientRect(), wk = document.querySelector('#work2d');
        const nodes = [...document.querySelectorAll('.m0-node')].map(n => n.getBoundingClientRect());
        const cross = nodes.some((a, i) => nodes.slice(i + 1).some(b => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5));
        return { tw: tl.width, apLeft: ap.left, tlRight: tl.right, apRight: ap.right, vw: window.innerWidth, ovf: wk.scrollWidth - wk.clientWidth, cross, textOvf: [...document.querySelectorAll('.m0-node')].filter(b => b.scrollWidth > b.clientWidth + 1).length, hscroll: document.documentElement.scrollWidth - window.innerWidth };
      });
      assert.ok(r.tw >= 640, `${w}/${lang}: el Taller mide ${r.tw} px`);
      assert.ok(r.apLeft >= r.tlRight - 0.5 && r.apRight <= r.vw + 0.5, `${w}/${lang}: el Apoyo cruza el Taller o se sale de la pantalla ${JSON.stringify(r)}`);
      assert.ok(r.ovf <= 1 && !r.cross && r.textOvf === 0 && r.hscroll <= 0, `${w}/${lang}/${cause}: desbordamiento o solapamiento ${JSON.stringify(r)}`);
    }
    noErrors(log, `980-1200 ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- C1. Iconos del diagrama: planos, en color, de la paleta del proyecto (D48) */
test('iconos: cada eslabón de M0 tiene un icono SVG propio de 56 a 64 px con al menos dos colores de la paleta, sin trazo monocromo, legible en "Entra aquí" y "Lo hereda"', async () => {
  const PAL = Object.values(PALETA).map(c => c.toUpperCase());
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 250);
    for (const cause of ['none', 'blur', 'scanner']) {
      await page.evaluate(c => window.__pdia.setState('m0.cause', c), cause); await settle(page, 1300);
      const icons = await page.evaluate(() => [...document.querySelectorAll('.m0-node')].map(n => {
        const svg = n.querySelector('svg.m0-ico'), q = svg && svg.getBoundingClientRect(), nb = n.getBoundingClientRect();
        const cols = new Set(), mono = []; let hasLinks = false;
        if (svg) for (const e of svg.querySelectorAll('*')) { for (const a of ['fill', 'stroke']) { const v = e.getAttribute(a); if (v && v !== 'none') cols.add(v.toUpperCase()); if (v && /currentColor|url\(/i.test(v)) mono.push(v); } if (e.tagName === 'image' || e.getAttribute('href') || e.getAttribute('xlink:href')) hasLinks = true; }
        return { id: n.dataset.value, has: !!svg, w: svg && parseFloat(getComputedStyle(svg).width), h: svg && parseFloat(getComputedStyle(svg).height), hidden: svg && svg.getAttribute('aria-hidden'), cols: [...cols], mono, hasLinks, st: n.dataset.st, bg: getComputedStyle(n).backgroundColor, inside: !!q && q.left >= nb.left && q.right <= nb.right + 0.5 && q.top >= nb.top && q.bottom <= nb.bottom, shapes: svg ? svg.querySelectorAll('*').length : 0 };
      }));
      assert.equal(icons.length, 6);
      const lum = c => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const rgb = s2 => s2.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number), hexRgb = hx => [1, 3, 5].map(i => parseInt(hx.slice(i, i + 2), 16));
      const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      for (const ic of icons) {
        const tag = `${w}/${lang}/${cause}/${ic.id}`;
        assert.ok(ic.has, `${tag}: sin icono SVG`);
        assert.ok(ic.w >= 55.5 && ic.w <= 64.5 && Math.abs(ic.w - ic.h) < 0.5, `${tag}: tamaño ${ic.w}x${ic.h}`);
        assert.equal(ic.hidden, 'true', `${tag}: el icono decorativo debe llevar aria-hidden (el rótulo va al lado)`);
        const pal = ic.cols.filter(c => PAL.includes(c));
        assert.ok(pal.length >= 2, `${tag}: menos de dos colores de la paleta (${ic.cols})`);
        assert.deepEqual(ic.mono, [], `${tag}: usa currentColor o degradados: ${ic.mono}`);
        assert.equal(ic.hasLinks, false, `${tag}: referencia imágenes externas`);
        assert.ok(ic.shapes >= 6, `${tag}: icono sin detalle (${ic.shapes} formas)`);
        assert.ok(ic.inside, `${tag}: el icono se sale de su caja`);
        // legible sobre el fondo del estado: algún color de la paleta con contraste de 3 o más frente al fondo del nodo
        const bg = rgb(ic.bg), best = Math.max(...pal.map(c => contrast(hexRgb(c), bg)));
        assert.ok(best >= 3, `${tag} (${ic.st}): contraste ${best.toFixed(2)} frente al fondo`);
      }
      if (cause !== 'none') assert.ok(icons.some(i => i.st === 'entry') && icons.some(i => i.st === 'inherit'), `${cause}: faltan estados`);
    }
    noErrors(log, `iconos ${w} ${lang}`); await page.close();
  }
});

test('módulo de iconos reutilizable: seis iconos, con título accesible (role="img" y <title>) o aria-hidden, y error claro si el nombre no existe', () => {
  assert.deepEqual(Object.keys(ICONOS).sort(), ['encoder-shift', 'mil-attention', 'qc-tiling', 'scanner', 'wsi-pyramid', 'xai-threshold']);
  for (const k of Object.keys(ICONOS)) {
    const dec = icono(k), con = icono(k, { titulo: 'Escáner de láminas', size: 56 });
    assert.match(dec, /aria-hidden="true"/); assert.doesNotMatch(dec, /role="img"/);
    assert.match(con, /role="img"/); assert.match(con, /<title id="ico-t\d+">Escáner de láminas<\/title>/); assert.match(con, /aria-labelledby="ico-t\d+"/); assert.match(con, /width="56"/); assert.doesNotMatch(con, /aria-hidden/);
    assert.doesNotMatch(dec, /[—–]/); assert.doesNotMatch(dec, /https?:/);
  }
  assert.throws(() => icono('no-existe'), /icono desconocido/);
  assert.notEqual(icono('scanner', { titulo: 'a' }).match(/ico-t\d+/)[0], icono('scanner', { titulo: 'b' }).match(/ico-t\d+/)[0], 'los id de título deben ser únicos');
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
