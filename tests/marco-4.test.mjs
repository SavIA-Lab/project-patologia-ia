/* v2.0b3, entrega A · piezas del marco: índice de secciones fijo (M1 y M2), controles compactos (M0 y M2), abrir un módulo desde la franja del mapa
 * y banco de M0 entero en ventanas bajas. Cada prueba mira lo que una persona ve y lleva control negativo (D46). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';
import { areaVisible } from './lib/banco.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LANGS = ['es', 'en'], VISOR = [1351, 520];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const plegarApoyo = page => page.evaluate(() => window.__pdia.ui.plegarApoyo(true)).then(() => settle(page, 400));
const conCSS = async (page, css, f) => { await page.evaluate(c => { const s = document.createElement('style'); s.id = 'neg-css'; s.textContent = c; document.head.appendChild(s); }, css); await settle(page, 200); const r = await f(); await page.evaluate(() => document.getElementById('neg-css').remove()); await settle(page, 200); return r; };

/* ---------------------------------------------------------------- 7. Índice de secciones */
const indice = page => page.evaluate(() => {
  const nav = document.getElementById('indice'), n = nav.getBoundingClientRect(), tabs = document.getElementById('stage-nav').getBoundingClientRect(), w = document.getElementById('work2d').getBoundingClientRect();
  return { oculto: nav.hidden || n.height === 0, bajoPestanas: n.top - tabs.bottom, alto: n.height, taller: w.top - n.bottom, links: [...nav.querySelectorAll('a')].map(a => ({ id: a.dataset.indice, text: a.textContent.trim(), title: a.title })),
    vigentes: [...nav.querySelectorAll('a[aria-current]')].map(a => a.dataset.indice),
    secciones: [...document.querySelectorAll('#work2d section[id*="-sec-"], #work2d details[id*="-sec-"]')].map(e => e.id).filter(id => !id.endsWith('-code')),
    titulos: Object.fromEntries([...document.querySelectorAll('#work2d section[id*="-sec-"], #work2d details[id*="-sec-"]')].map(e => [e.id, e.querySelector('h3, summary').textContent.trim()])) };
});
/** El título de la sección se ve: dentro de la zona visible y sin nada encima (simulador fijo, pestañas, índice o barra) */
const tituloALaVista = async (page, id) => { const ar = await areaVisible(page); return page.evaluate((i, a) => {
  const s = document.getElementById(i), h = s.querySelector('h3, summary').getBoundingClientRect(), e = document.elementFromPoint(h.left + Math.min(20, h.width / 2), h.top + h.height / 2);
  return { ok: h.top >= a.top - 0.5 && h.bottom <= a.bottom + 0.5 && !!e && s.contains(e), distancia: s.getBoundingClientRect().top - a.top };
}, id, ar); };
const irA = async (page, id) => { await page.evaluate(i => { const a = document.querySelector(`#indice a[data-indice="${i}"]`); document.getElementById('indice').scrollLeft = a.offsetLeft - 20; }, id); await settle(page, 60); await page.click(`#indice a[data-indice="${id}"]`); await settle(page, 200); };
const desplazar = (page, f) => page.evaluate(k => { const w = document.getElementById('work2d'); if (innerWidth <= 980) { const r = w.getBoundingClientRect(); window.scrollTo(0, (r.bottom + scrollY - innerHeight) * k); } else w.scrollTop = (w.scrollHeight - w.clientHeight) * k; }, f).then(() => settle(page, 90));

test('7 · índice de secciones: en M1 y M2 lista las secciones del Taller, marca la vigente al desplazarse y un clic deja la sección a la vista, sin taparla', async () => {
  for (const [w, h] of [[1440, 900], VISOR, [768, 1024]]) for (const lang of LANGS) for (const [n, cod] of [[2, 'M1'], [3, 'M2']]) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang }), k = `${cod}/${w}/${lang}`;
    await goStage(page, n); await settle(page, 400);
    const a = await indice(page), meta = await page.evaluate(m => window.__pdia.MODULES[m - 1].sections, n);
    assert.ok(!a.oculto && Math.abs(a.bajoPestanas) <= 1.5 && a.alto <= 32, `${k}: el índice debe ir pegado bajo las pestañas, en una línea (${JSON.stringify([a.oculto, a.bajoPestanas, a.alto])})`);
    assert.ok(w <= 980 || a.taller >= -0.5, `${k}: el índice tapa el Taller`);
    assert.deepEqual(a.links.map(l => l.id), a.secciones, `${k}: el índice no lista las secciones del Taller en su orden`);
    assert.deepEqual(a.links.map(l => l.id), meta, `${k}: el índice no sale de la lista del módulo`);
    assert.equal(new Set(a.links.map(l => l.text)).size, a.links.length, `${k}: rótulos repetidos`);
    for (const l of a.links) { assert.ok(l.text && !l.text.startsWith('indice.'), `${k}: rótulo vacío en ${l.id}`); assert.equal(l.title, a.titulos[l.id], `${k}: el nombre largo debe ser el título de la sección`); }
    assert.deepEqual(a.vigentes, [a.links[0].id], `${k}: al entrar, la vigente debe ser la primera`);
    // un clic por enlace: queda marcada, a la vista y sin tapar
    for (const l of a.links) {
      await irA(page, l.id);
      const v = await tituloALaVista(page, l.id), b = await indice(page);
      assert.ok(v.ok, `${k}: ${l.id} no queda a la vista tras el clic (a ${Math.round(v.distancia)} px del borde)`);
      assert.deepEqual(b.vigentes, [l.id], `${k}: tras el clic en ${l.id} la marcada es ${b.vigentes}`);
      assert.ok(Math.abs(b.bajoPestanas) <= 1.5, `${k}: el índice no queda fijo`);
      assert.equal(await page.evaluate(() => document.activeElement.id), l.id, `${k}: el foco debe pasar a la sección`);
    }
    // al recorrer el módulo de arriba abajo se marcan todas, en orden, de una en una, y siempre una que se está viendo
    // (en inglés solo en el visor de revisión: cambia el alto de los textos, no la regla)
    const vistas = [], pasos = lang === 'es' || w === VISOR[0] ? 44 : -1;
    for (let i = 0; i <= pasos; i++) {
      await desplazar(page, i / pasos);
      const v = (await indice(page)).vigentes; assert.equal(v.length, 1, `${k}: debe haber una sola vigente (${v})`);
      if (vistas[vistas.length - 1] !== v[0]) vistas.push(v[0]);
      const ar = await areaVisible(page); assert.ok(await page.evaluate((id, z) => { const r = (document.getElementById(`${id}-wrap`) || document.getElementById(id)).getBoundingClientRect(); /* el núcleo de M2 lleva su tabla en una tarjeta aparte, dentro de `-wrap` */ return r.bottom > z.top && r.top < z.bottom; }, v[0], ar), `${k}: la vigente ${v[0]} no está a la vista`);
    }
    // la última puede no llegar arriba si la página termina antes (v2.0b5): entonces no le quita la marca a la que está encima, y se marca con un clic, como se probó antes
    if (pasos > 0) { const todas = a.links.map(l => l.id); assert.deepEqual(vistas, todas.slice(0, Math.max(vistas.length, todas.length - 1)), `${k}: al recorrer el módulo no se marcan todas en orden`); }
    // control negativo: con scroll-margin-top en cero, en estrecho la sección queda bajo las barras fijas y el detector lo señala
    if (w <= 980) {
      const id = a.links[2].id;
      const neg = await conCSS(page, '#work2d [id*="-sec-"]{scroll-margin-top:0!important}', async () => { await desplazar(page, 0); await irA(page, id); return tituloALaVista(page, id); });
      assert.equal(neg.ok, false, `${k}: control negativo: sin scroll-margin-top la sección debía quedar tapada`);
      await desplazar(page, 0); await irA(page, id); assert.ok((await tituloALaVista(page, id)).ok);
    }
    // control negativo: una sección que el índice no lista se señala
    await page.evaluate(() => { const s = document.createElement('section'); s.id = 'neg-sec-x'; s.innerHTML = '<h3>x</h3>'; document.getElementById('work2d').appendChild(s); });
    const c = await indice(page); assert.notDeepEqual(c.links.map(l => l.id), c.secciones, 'control negativo: la sección sin enlace no se señaló');
    noErrors(log, `índice ${k}`); await page.close();
  }
});

test('7b · índice: teclado, cambio de idioma y módulos sin índice (M0 y E2 a E5)', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es', width: 1440, height: 900 });
  await goStage(page, 2); await settle(page, 300);
  await page.focus('#indice a[data-indice="m1-sec-out"]'); await page.keyboard.press('Enter'); await settle(page, 250);
  assert.deepEqual((await indice(page)).vigentes, ['m1-sec-out']); assert.ok((await tituloALaVista(page, 'm1-sec-out')).ok, 'Intro no lleva a la sección');
  // el Perfil va plegado: el enlace lo abre
  await irA(page, 'm1-sec-profile'); assert.equal(await page.$eval('#m1-sec-profile', d => d.open), true, 'el enlace debe abrir la sección plegada');
  await page.evaluate(() => window.__pdia.setLang('en')); await settle(page, 300);
  assert.deepEqual((await indice(page)).links.map(l => l.text), ['Sample', 'Scanning', 'Compression', 'Outputs', 'Artifacts', 'Failure', 'Profile']);
  for (const n of [1, 4, 5]) { await goStage(page, n); await settle(page, 300); const r = await page.evaluate(() => ({ hidden: document.getElementById('indice').hidden, n: document.querySelectorAll('#indice a').length, top: document.getElementById('viewport').getBoundingClientRect().top - document.getElementById('work2d').getBoundingClientRect().top })); assert.ok(r.hidden && r.n === 0, `el módulo ${n} no tiene índice`); if (n === 1) assert.ok(Math.abs(r.top) < 1, 'M0 no debe reservar sitio para el índice'); }
  noErrors(log, 'índice, teclado'); await page.close();
  // a 768 px, al pasar de M1 a M2 con la página desplazada, la marcada es una sección que se está viendo (las secciones crecen después de dibujarse)
  const e = await openPage(browser, srv.url, { lang: 'es', width: 768, height: 1024 });
  await goStage(e.page, 2); await settle(e.page, 300); await irA(e.page, 'm1-sec-art'); await goStage(e.page, 3); await settle(e.page, 500);
  const v = (await indice(e.page)).vigentes, ar = await areaVisible(e.page);
  assert.equal(v.length, 1); assert.ok(await e.page.evaluate((id, z) => { const r = (document.getElementById(`${id}-wrap`) || document.getElementById(id)).getBoundingClientRect(); return r.bottom > z.top && r.top < z.bottom; }, v[0], ar), `al cambiar de módulo la marcada es ${v[0]} y no está a la vista`);
  noErrors(e.log, 'índice, cambio de módulo'); await e.page.close();
});

/* ---------------------------------------------------------------- 8. Controles compactos */
/** Defectos de los controles de un módulo: ancho de los campos numéricos (72 a 96 px), unidad pegada al campo, rótulo siempre encima y botones segmentados bajos */
const defectosControles = page => page.evaluate(() => {
  const out = [], ve = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, box = e => e.getBoundingClientRect(), W = document.getElementById('work2d');
  const enCodigo = e => !!e.closest('.codigo-mod');
  for (const i of [...W.querySelectorAll('input[type=number]')].filter(ve)) {
    const r = box(i), id = i.dataset.field; if (r.width < 72 || r.width > 96) out.push(`${id}: campo de ${Math.round(r.width)} px`);
    const f = i.closest('.w2-field'); if (!f) { if (!i.closest('td')) out.push(`${id}: campo suelto, sin rótulo`); continue; }
    const l = box(f.firstElementChild), u = f.querySelector('em');
    if (l.bottom > r.top + 1) out.push(`${id}: el rótulo no va encima`);
    if (u) { const q = box(u); if (Math.abs(q.top + q.height / 2 - (r.top + r.height / 2)) > r.height / 2 || q.left - r.right > 8 || q.left < r.right) out.push(`${id}: la unidad no va pegada al campo`); }
  }
  for (const s of [...W.querySelectorAll('.seg-sm')].filter(e => ve(e) && !enCodigo(e))) {
    const id = s.querySelector('button').dataset.set, g = s.closest('.w2-grp, .m0-causes'), l = g && g.querySelector('.w2-gl, .m0-causes-l');
    if (!l) { out.push(`${id}: botones sin rótulo de grupo`); continue; }
    if (box(l).bottom > box(s).top + 1) out.push(`${id}: el rótulo del grupo no va encima`);
    const m = Math.max(...[...s.querySelectorAll('button')].map(b => box(b).height)); if (m > 24) out.push(`${id}: botones de ${Math.round(m)} px de alto`);
  }
  for (const r of [...W.querySelectorAll('.banco-controls input[type=range]')].filter(ve)) if (box(r.closest('.w2-field').firstElementChild).bottom > box(r).top + 1) out.push(`${r.dataset.slider}: el rótulo no va encima`);
  return out;
});

test('8 · controles compactos en M0 y M2: campos de 72 a 96 px con la unidad al lado, el rótulo siempre encima y botones segmentados de 24 px o menos', async () => {
  for (const [w, h] of [[1440, 900], VISOR, [768, 1024], [2560, 1440]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 300);
    assert.deepEqual(await defectosControles(page), [], `M0/${w}/${lang}`);
    await goStage(page, 3); await settle(page, 300); let n = 0;
    for (const [src, modo] of [['scanner', 'fov'], ['manual', 'px']]) {
      await setState(page, 'm2.mppSource', src); await setState(page, 'm2.sel.mode', modo); n = 0;
      // el banco de la pirámide enseña un grupo de controles a la vez
      for (const g of ['calib', 'pyr', 'reg']) {
        await setState(page, 'm2.grupo', g); await settle(page, 200);
        assert.deepEqual(await defectosControles(page), [], `M2/${w}/${lang}/${src}/${modo}/${g}`);
        n += await page.$$eval(g === 'calib' ? '#work2d input[type=number]' : '#m2-sec-pyramid input[type=number]', e => e.filter(i => i.getBoundingClientRect().width > 0).length);
      }
    }
    assert.ok(n >= 15, `M2: solo se midieron ${n} campos`);
    if (w === 1440 && lang === 'es') {
      // controles negativos (con el grupo de la región a la vista): un campo de 160 px, un rótulo a la izquierda y botones altos se señalan
      const neg = css => conCSS(page, css, () => defectosControles(page));
      assert.ok((await neg('#work2d input[data-field="m2.sel.x"]{width:160px!important;flex:none!important;max-width:none!important}')).some(x => /m2\.sel\.x: campo de 160/.test(x)), 'control negativo: el campo de 160 px no se señaló');
      assert.ok((await neg('#work2d .w2-grp-col{flex-direction:row!important}')).some(x => /rótulo del grupo/.test(x)), 'control negativo: el rótulo a la izquierda no se señaló');
      assert.ok((await neg('#work2d .seg-sm button{padding:8px 10px!important}')).some(x => /px de alto/.test(x)), 'control negativo: los botones altos no se señalaron');
    }
    noErrors(log, `compactos ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 9. Abrir el módulo con el Apoyo plegado */
const franja = page => page.evaluate(() => { const l = document.getElementById('m0-live'), b = l.querySelector('[data-jump]'), s = l.querySelector('.m0-soon-pill'), r = b && b.getBoundingClientRect(), e = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { text: b ? b.textContent.replace(/\s+/g, ' ').trim() : null, jump: b ? b.dataset.jump : null, soon: s ? s.textContent.trim() : null, tapado: !!b && !(e && b.contains(e)), rect: r ? { top: r.top, bottom: r.bottom, h: r.height } : null, enApoyo: document.querySelectorAll('#apoyo [data-jump], #apoyo .m0-soon-pill').length, total: document.querySelectorAll('[data-jump="scanner"]').length }; });

test('9 · abrir módulo en M0: con el Apoyo plegado, elegir M1 o M2 deja a la vista "Abrir M1" o "Abrir M2" con su tiempo; no hay otro botón igual en el Apoyo', async () => {
  for (const [w, h] of [[1440, 900], VISOR, [768, 1024]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang }), k = `${w}/${lang}`;
    await goStage(page, 1); await plegarApoyo(page);
    const reg = await page.evaluate(() => Object.fromEntries(window.__pdia.MODULES.map(m => [m.id, { code: m.code, min: m.minutes }])));
    for (const id of ['scanner', 'wsi-pyramid']) {
      await page.click(`.m0-node[data-value="${id}"]`); await settle(page, 250);
      const f = await franja(page), ar = await areaVisible(page);
      assert.equal(f.text, `${lang === 'es' ? 'Abrir' : 'Open'} ${reg[id].code} · ${reg[id].min} min`, `${k}: ${id}`); assert.equal(f.jump, id);
      assert.ok(!f.tapado && f.rect.top >= ar.top - 0.5 && f.rect.bottom <= ar.bottom + 0.5, `${k}: el botón de ${id} no queda a la vista sin desplazar (${JSON.stringify(f.rect)} en ${JSON.stringify(ar)})`);
      assert.ok(f.rect.h >= 24, `${k}: botón demasiado bajo`); assert.equal(f.soon, null); assert.equal(f.enApoyo, 0, `${k}: el botón se repite en el Apoyo`);
    }
    for (const id of ['qc-tiling', 'xai-threshold']) { await page.click(`.m0-node[data-value="${id}"]`); await settle(page, 200); const f = await franja(page); assert.equal(f.text, null, `${k}: ${id} no debe ofrecer abrir el módulo`); assert.equal(f.soon, lang === 'es' ? 'En camino' : 'Coming next'); }
    // con el Apoyo abierto tampoco se repite, en ningún eslabón
    await page.evaluate(() => window.__pdia.ui.plegarApoyo(false)); await settle(page, 250);
    for (const id of ['scanner', 'wsi-pyramid', 'qc-tiling', 'encoder-shift', 'mil-attention', 'xai-threshold']) { await page.evaluate(i => window.__pdia.ui.abrirTema(i), id); await settle(page, 80); assert.equal((await franja(page)).enApoyo, 0, `${k}: el tema ${id} del Apoyo repite el botón o la etiqueta`); }
    // control negativo: un botón igual en el Apoyo se señala
    await page.evaluate(() => { const b = document.createElement('button'); b.dataset.jump = 'scanner'; document.getElementById('apoyo-body').appendChild(b); });
    assert.equal((await franja(page)).enApoyo, 1, 'control negativo: el botón repetido no se señaló');
    await page.evaluate(() => window.__pdia.ui.plegarBloque()); await page.click('.m0-node[data-value="scanner"]'); await settle(page, 200);
    await page.click('#m0-live [data-jump="scanner"]'); await settle(page, 400); assert.equal(await page.evaluate(() => window.__pdia.state.stage), 2, `${k}: el botón no abre M1`);
    noErrors(log, `abrir ${k}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 6 (parte de M0). El banco entero en el visor de revisión */
/** Lleva el cuerpo del banco al inicio de la vista y dice cuánto se sale por abajo cada pieza (0 o menos: cabe) */
const sobra = async page => {
  await page.evaluate(() => { const w = document.getElementById('work2d'), b = document.querySelector('#m0-sec-pipeline .banco-body'); w.scrollTop += b.getBoundingClientRect().top - w.getBoundingClientRect().top + 6; }); await settle(page, 250);
  return page.evaluate(() => { const w = document.getElementById('work2d').getBoundingClientRect(), q = s => document.querySelector(`#m0-sec-pipeline ${s}`).getBoundingClientRect(); const d = s => Math.round(Math.max(q(s).bottom - w.bottom, w.top - q(s).top)); return { diagrama: d('.banco-sim'), franja: d('.banco-live'), selector: d('.banco-controls'), prediccion: d('.banco-predict'), icono: Math.round(q('.m0-ico').height), hueco: Math.round(q('.banco-controls').top - q('.banco-simwrap').bottom), antes: q('.banco-predict').right <= q('.banco-controls').left }; });
};
test('6 (M0) · a 1351 x 520 el diagrama, la predicción y el selector de fallo caben enteros a la vez; con un fallo activo, el diagrama y el selector', async () => {
  for (const lang of LANGS) for (const plegado of [false, true]) {
    const { page, log } = await openPage(browser, srv.url, { width: VISOR[0], height: VISOR[1], lang }), k = `${lang}/plegado=${plegado}`;
    await goStage(page, 1); if (plegado) await plegarApoyo(page); await settle(page, 300);
    const s = await sobra(page);
    assert.ok([s.diagrama, s.franja, s.selector, s.prediccion].every(v => v <= 0), `${k}: el banco no cabe entero ${JSON.stringify(s)}`);
    assert.ok(s.hueco >= 0 && s.hueco < 24 && s.antes, `${k}: el selector debe ir pegado al diagrama y la predicción antes que él ${JSON.stringify(s)}`);
    assert.ok(s.icono >= 36, `${k}: iconos de ${s.icono} px`);
    for (const c of ['scanner', 'blur', 'stain', 'center']) {
      await setState(page, 'm0.cause', c); await setState(page, 'm0.sel', 'scanner'); await settle(page, 300); const f = await sobra(page);
      assert.ok([f.diagrama, f.franja, f.selector].every(v => v <= 0), `${k}/${c}: diagrama y selector no caben a la vez ${JSON.stringify(f)}`);
    }
    if (lang === 'en' && !plegado) {
      // control negativo: sin el ajuste de alto el banco no cabe
      await setState(page, 'm0.cause', 'none'); await setState(page, 'm0.sel', null); await settle(page, 200);
      const neg = await conCSS(page, '.m0-ico{width:56px!important;height:56px!important}', () => sobra(page));
      assert.ok(Math.max(neg.selector, neg.prediccion) > 0, `control negativo: sin data-fit el banco debería salirse ${JSON.stringify(neg)}`);
    }
    noErrors(log, `banco M0 ${k}`); await page.close();
  }
});

/* ---------------------------------------------------------------- D59: volver arriba al cambiar de módulo, bajo 980 px */
test('10 · bajo 980 px, al cambiar de módulo la página vuelve arriba (pestañas, Siguiente y "Abrir M2"); un enlace a una sección sigue llegando a ella', async () => {
  for (const [w, h] of [[768, 1024], [390, 844]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang }), k = `${w}/${lang}`, y = () => page.evaluate(() => Math.round(scrollY));
    const bajar = async () => { await desplazar(page, 0.6); assert.ok(await y() > 300, `${k}: la página no se desplazó, la prueba no mediría nada`); };
    await goStage(page, 2); await settle(page, 300); await bajar();
    await page.click('.stage-btn[data-stage="3"]'); await settle(page, 400); assert.equal(await y(), 0, `${k}: de M1 a M2 por la pestaña`);
    await bajar(); await page.click('#cam-next'); await settle(page, 500); assert.equal(await y(), 0, `${k}: de M2 a E2 con Siguiente`);
    await page.click('.stage-btn[data-stage="1"]'); await settle(page, 300); await page.click('.m0-node[data-value="wsi-pyramid"]'); await settle(page, 200);
    await page.evaluate(() => window.scrollTo(0, 260)); await settle(page, 100); await page.click('#m0-live [data-jump="wsi-pyramid"]'); await settle(page, 400); assert.equal(await y(), 0, `${k}: de M0 a M2 desde la franja`);
    // control: con una sección de destino (así lo hace el quiz) no se queda arriba
    await page.evaluate(() => window.__pdia.gotoModule(2, 'm1-sec-art')); await settle(page, 400); assert.ok(await y() > 300, `${k}: el enlace a una sección se quedó arriba`); assert.ok((await tituloALaVista(page, 'm1-sec-art')).ok, `${k}: el enlace no llega a la sección`);
    noErrors(log, `volver arriba ${k}`); await page.close();
  }
});

/* ---------------------------------------------------------------- D59: en M0 nada tapa la pregunta de predicción */
/** Recorre el Taller de arriba abajo y anota en qué posiciones algo tapa la predicción (pregunta y opciones) dentro de la zona visible, y si en alguna se ven enteros a la vez el diagrama y la pregunta */
const recorrerPrediccion = page => page.evaluate(async () => {
  const w = document.getElementById('work2d'), max = w.scrollHeight - w.clientHeight, tapadas = []; let juntas = false, entera = false;
  const piezas = [document.querySelector('#m0-sec-pipeline .predice-q'), ...document.querySelectorAll('#m0-sec-pipeline .pred-opt'), ...[document.getElementById('field-map-pred-fb')].filter(e => !e.hidden)], predice = document.getElementById('field-map-pred');
  for (let y = 0; y <= max; y += 6) {
    w.scrollTop = y; await new Promise(r => requestAnimationFrame(r));
    const a = w.getBoundingClientRect(), dentro = r => r.top >= a.top - 0.5 && r.bottom <= a.bottom + 0.5; let limpia = true;
    for (const e of piezas) { const r = e.getBoundingClientRect(); for (const f of [0.15, 0.5, 0.85]) { const py = r.top + r.height * f; if (py <= a.top + 1 || py >= a.bottom - 1) continue; const q = document.elementFromPoint(r.left + r.width * 0.3, py); if (!q || !predice.contains(q)) { limpia = false; tapadas.push(`${y}: ${e.className}`); } } }
    if (limpia && piezas.every(e => dentro(e.getBoundingClientRect()))) entera = true;
    if (limpia && dentro(piezas[0].getBoundingClientRect()) && dentro(document.querySelector('.m0-flow').getBoundingClientRect())) juntas = true;
  }
  return { tapadas: tapadas.length, ej: tapadas[0], juntas, entera };
});
test('11 · M0 a 1351 x 520 con un fallo activo: nada tapa la pregunta de predicción en ninguna posición, y se ve entera a la vez que el diagrama (ES y EN, Apoyo abierto y plegado)', async () => {
  for (const lang of LANGS) for (const plegado of [false, true]) {
    const { page, log } = await openPage(browser, srv.url, { width: VISOR[0], height: VISOR[1], lang }), k = `${lang}/plegado=${plegado}`;
    await goStage(page, 1); if (plegado) await plegarApoyo(page);
    for (const c of ['scanner', 'blur', 'stain', 'center']) {
      await setState(page, 'm0.cause', c); await setState(page, 'm0.sel', 'scanner'); await setState(page, 'm0.pred', -1); await settle(page, 300);
      const r = await recorrerPrediccion(page); assert.equal(r.tapadas, 0, `${k}/${c}: algo tapa la predicción (${r.tapadas} veces, ${r.ej})`); assert.ok(r.juntas && r.entera, `${k}/${c}: el diagrama y la pregunta no se ven a la vez ${JSON.stringify(r)}`);
    }
    await setState(page, 'm0.pred', 0); await settle(page, 250); const f = await recorrerPrediccion(page); assert.ok(f.tapadas === 0 && f.entera, `${k}: con la respuesta a la vista, algo tapa la predicción ${JSON.stringify(f)}`);
    if (lang === 'es' && !plegado) { const neg = await conCSS(page, '.banco-top .banco-simwrap{position:sticky!important}', () => recorrerPrediccion(page)); assert.ok(neg.tapadas > 0, 'control negativo: con la franja fija la prueba debía señalar la pregunta tapada'); }
    noErrors(log, `predicción M0 ${k}`); await page.close();
  }
});
