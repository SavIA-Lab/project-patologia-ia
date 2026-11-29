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

