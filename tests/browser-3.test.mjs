/* Pruebas de navegador (Puppeteer) sobre la compilación de dist/. Se ejecutan con `npm test` (después de `npm run build`). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, altoEstable, OUT } from './lib/harness.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const MODS = ['he', 'pap', 'ihc'];
/* Módulos del curso, en el orden de la navegación: 1 M0, 2 M1, 3 M2, 4 a 7 las etapas E2 a E5 de la v3.0 (sin cambios). */
const ALL = [1, 2, 3, 4, 5, 6, 7], TWO_D = [1, 2, 3];
const LEG = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 7 };           // número de etapa de la v3.0 → posición actual
const goLegacy = (page, n) => goStage(page, LEG[n]);
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); assert.deepEqual(log.failed, [], `${what}: peticiones fallidas`); };
const visibleText = (page, sel) => page.$eval(sel, el => el.textContent.replace(/\s+/g, ' ').trim());
/** Texto del lateral y de lo que lo acompaña: panel de la v2.0b o, en módulos con Apoyo, el Apoyo y el Taller (donde está la etiqueta "simulado") */
const lateralText = page => page.evaluate(() => {
  const ap = document.querySelector('#apoyo'), txt = e => e.textContent.replace(/\s+/g, ' ').trim();
  return ap && !ap.hidden ? txt(ap) + ' ' + txt(document.querySelector('#work2d')) : txt(document.querySelector('#editorial-sidebar'));
});
const sameOrigin = (log, origin) => log.requests.filter(u => !u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== origin);

/* =====================================================================
   v2.0b · M0, M1 y M2 (módulos 2D)
   ===================================================================== */
const sleepClick = async (page, sel, ms = 120) => { await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await settle(page, 200); await page.click(sel); await settle(page, ms); };
const num = s => parseFloat(String(s).replace(',', '.'));


const ABOUT_HEADS = {
  es: ['Autoría', 'Marco académico', 'Herramienta', 'Qué es y qué no es real', 'Financiación', 'Derechos y uso'],
  en: ['Authorship', 'Academic context', 'Tool', 'What is real and what is not', 'Funding', 'Rights and use']
};
/* Elementos de la tarjeta que se salen de ella por los lados, o desplazamiento horizontal de la tarjeta o de la página */
const desbordes = page => page.$eval('#about-modal .about-card', card => {
  const c = card.getBoundingClientRect(), out = [];
  if (card.scrollWidth > card.clientWidth + 1) out.push('tarjeta con desplazamiento horizontal');
  if (c.left < 0 || c.right > innerWidth + 1) out.push('tarjeta fuera de la ventana');
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('página con desplazamiento horizontal');
  for (const el of card.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.left < c.left - 1 || r.right > c.right + 1 || el.scrollWidth > el.clientWidth + 1 && el.clientWidth)) out.push(el.tagName + ' ' + el.textContent.slice(0, 30));
  }
  return out;
});

test('pantalla "Acerca de": autoría, herramienta, etiqueta simulado y qué es real', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await page.click('#btn-about'); await settle(page, 100);
    const text = await visibleText(page, '#about-modal');
    for (const must of ['Andrés Felipe Cardona-Mendoza', 'SavIA Lab-INMUBO', 'Universidad El Bosque', 'Claude Sonnet', 'Claude Opus', '© 2026']) assert.ok(text.includes(must), `${lang}: falta "${must}"`);
    assert.ok(/simulad|simulated/i.test(text));
    assert.ok(await page.$('#about-modal .logo-slot'), 'falta el espacio del logo de SavIA');
    assert.ok(await page.$eval('#about-modal .about-card', el => el.querySelectorAll('img').length === 0), 'no debe haber logos de universidades');
    /* Marco académico (D62): orden de las secciones y de las afiliaciones, Cátedra, financiación y titular de los derechos */
    const heads = await page.$$eval('#about-modal .about-card h3', hs => hs.map(h => h.textContent.trim()));
    assert.deepEqual(heads, ABOUT_HEADS[lang], `${lang}: orden de las secciones`);
    const parrafos = await page.$$eval('#about-modal .about-card p', ps => ps.map(p => p.textContent.trim()));
    const aff = parrafos.find(p => /^(Afiliaciones|Affiliations):/.test(p)), derechos = parrafos.find(p => p.startsWith('©'));
    assert.ok(aff && aff.includes('BISITE') && aff.includes('SavIA Lab-INMUBO'), `${lang}: afiliaciones incompletas`);
    assert.ok(aff.indexOf('BISITE') < aff.indexOf('SavIA Lab-INMUBO'), `${lang}: BISITE debe ir antes que SavIA Lab-INMUBO`);
    for (const must of ['DemIA', 'TSI-100933-2023-0001']) assert.ok(text.includes(must), `${lang}: falta "${must}"`);
    assert.ok(derechos && !derechos.includes('El Bosque'), `${lang}: la línea de derechos no debe nombrar "El Bosque"`);
    for (const [w, h] of [[768, 1024], [1440, 900]]) {
      await page.setViewport({ width: w, height: h }); await settle(page, 150);
      assert.deepEqual(await desbordes(page), [], `${lang} ${w}px: desbordes en "Acerca de"`);
      /* control del detector: un bloque más ancho que la tarjeta tiene que aparecer */
      await page.$eval('#about-modal .about-card', c => { const d = document.createElement('div'); d.id = 'ancho-de-prueba'; d.style.cssText = 'width:2000px;height:2px'; c.appendChild(d); });
      assert.notDeepEqual(await desbordes(page), [], `${lang} ${w}px: el detector de desbordes no detecta nada`);
      await page.$eval('#ancho-de-prueba', d => d.remove());
    }
    await page.keyboard.press('Escape'); await settle(page, 100);
    assert.ok(!(await page.$eval('#about-modal', el => el.classList.contains('show'))));
    noErrors(log, `about ${lang}`); await page.close();
  }
});


test('etiqueta "Traducción en borrador" visible solo en inglés, con su equivalente en español', async () => {
  const { page } = await openPage(browser, srv.url, { lang: 'es' });
  assert.equal(await page.$eval('#draft-label', el => el.hidden || getComputedStyle(el).display === 'none'), true, 'visible en ES');
  await page.click('#lang-seg [data-lang="en"]'); await settle(page, 150);
  const txt = await visibleText(page, '#draft-label');
  assert.match(txt, /Draft translation, pending review/); assert.match(txt, /Traducción en borrador, pendiente de revisión/);
  await page.close();
});


test('idioma inicial: ?lang= → guardado → navegador', async () => {
  let r = await openPage(browser, srv.url, { lang: 'en', storedLang: 'es' });
  assert.equal(await r.page.evaluate(() => window.__pdia.getLang()), 'en'); await r.page.close();
  r = await openPage(browser, srv.url, { lang: null, storedLang: 'en' });
  assert.equal(await r.page.evaluate(() => window.__pdia.getLang()), 'en'); await r.page.close();
  r = await openPage(browser, srv.url, { lang: null });
  const nav = await r.page.evaluate(() => (navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en');
  assert.equal(await r.page.evaluate(() => window.__pdia.getLang()), nav); await r.page.close();
  // la elección se guarda y la siguiente visita sin parámetro la respeta
  r = await openPage(browser, srv.url, { lang: 'es' });
  await r.page.click('#lang-seg [data-lang="en"]');
  assert.equal(await r.page.evaluate(() => localStorage.getItem('pdia.lang')), 'en'); await r.page.close();
});


test('Pap: los marcadores 1 y 2 del top-3 no se solapan (deuda de la v3.0)', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await setState(page, 'modality', 'pap'); await goLegacy(page, 5); await settle(page, 400);
  const d = await page.evaluate(() => {
    const m = window.__pdia.loaded.get('xai-threshold').scene.markers, D = window.__pdia.diag();
    const ring = m.map(k => { const w = k.grp.position.clone(); return D.toPixels(w); });
    const lab = m.map(k => { const w = k.grp.children[2].getWorldPosition(k.grp.position.clone()); return D.toPixels(w); });
    return { ring, lab };
  });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(dist(d.lab[0], d.lab[1]) > 24, `rótulos 1 y 2 demasiado cerca: ${dist(d.lab[0], d.lab[1]).toFixed(1)} px`);
  noErrors(log, 'pap'); await page.close();
});


for (const [width, height] of [[1440, 900], [768, 1024]]) {
  test(`sin desbordamiento a ${width} px (todas las etapas, modalidades e idiomas)`, async () => {
    for (const lang of ['es', 'en']) {
      const { page, log } = await openPage(browser, srv.url, { width, height, lang });
      for (const modality of MODS) {
        await setState(page, 'modality', modality);
        for (const n of ALL) {
          await goStage(page, n);
          const o = await page.evaluate(() => {
            const de = document.documentElement, bad = [];
            if (de.scrollWidth > de.clientWidth) bad.push(`documento ${de.scrollWidth}>${de.clientWidth}`);
            for (const sel of ['#topbar', '#main', '#viewport', '#editorial-sidebar', '#apoyo', '#stage-nav', '#work2d']) {
              const e = document.querySelector(sel); if (e && e.scrollWidth > e.clientWidth + 1) bad.push(`${sel} ${e.scrollWidth}>${e.clientWidth}`);
            }
            const sb = document.querySelector('#editorial-sidebar'), r = sb.getBoundingClientRect();
            sb.querySelectorAll('*').forEach(e => { if (e.closest('pre')) return; const q = e.getBoundingClientRect(); if (q.width && q.right > r.right + 1 && getComputedStyle(e).position !== 'fixed') bad.push(`panel: <${e.tagName.toLowerCase()} ${e.className}> sobresale ${Math.round(q.right - r.right)} px`); });
            return bad.slice(0, 5);
          });
          assert.deepEqual(o, [], `${width}px ${lang}/${modality}/etapa ${n}`);
        }
      }
      for (const modality of MODS) { await setState(page, 'modality', modality); for (const n of ALL) { await goStage(page, n); await settle(page, 300); if (TWO_D.includes(n) || modality === 'he') await page.screenshot({ path: `${OUT}/ancho-${width}-${lang}-${modality}-modulo-${n}.png` }); } }
      noErrors(log, `desbordamiento ${width}`); await page.close();
    }
  });
}


/* La barra "Anterior / Centrar cámara / Siguiente" flota sobre el visor: en los módulos 2D no debe tapar ningún bloque del espacio de trabajo,
   ni al inicio ni al final del desplazamiento, y "Centrar cámara" solo existe donde hay escena 3D. */
for (const [width, height] of [[1440, 900], [768, 1024]]) {
  test(`la barra de navegación no tapa contenido en M0, M1 y M2 a ${width} px (ES y EN, 3 modalidades, inicio y final)`, async () => {
    for (const lang of ['es', 'en']) {
      const { page, log } = await openPage(browser, srv.url, { width, height, lang });
      for (const modality of MODS) {
        await setState(page, 'modality', modality);
        for (const n of TWO_D) {
          // la compresión de M1 llega tarde y puede cambiar el alto: con la página aún moviéndose, el final al que se desplaza la prueba deja de serlo
          await goStage(page, n); await settle(page, 200); await altoEstable(page);
          for (const pos of ['inicio', 'final']) {
            if (width < 980) {
              /* D49: bajo 980 px el Taller fluye en la página y la barra es `sticky` abajo de la ventana: siempre a la vista mientras el Taller se recorre y,
                 al llegar a su final, ocupa su propia franja sin tapar ningún bloque (el Apoyo sigue debajo). */
              const rn = await page.evaluate(async (atEnd) => {
                const vp = document.querySelector('#viewport'), w = document.querySelector('#work2d'), bar = document.querySelector('#cam-controls'), bad = [];
                window.scrollTo(0, atEnd ? vp.getBoundingClientRect().bottom + scrollY - innerHeight : 0);
                await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
                const b = bar.getBoundingClientRect(), v = vp.getBoundingClientRect();
                if (b.bottom > innerHeight + 0.5 || b.top < 0 || !b.width) bad.push(`la barra no está a la vista (${Math.round(b.top)}-${Math.round(b.bottom)} de ${innerHeight})`);
                if (b.left < v.left - 0.5 || b.right > v.right + 0.5) bad.push('la barra se sale del visor');
                if (atEnd) {
                  w.querySelectorAll('*').forEach(e => { if (!e.checkVisibility()) return; const q = e.getBoundingClientRect(); if (q.width && q.height && q.left < b.right - 0.5 && q.right > b.left + 0.5 && q.top < b.bottom - 0.5 && q.bottom > b.top + 0.5) bad.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`); });
                  if (b.top < w.getBoundingClientRect().bottom - 0.5) bad.push('la barra invade el final del Taller');
                }
                const c = document.querySelector('#cam-center'); if (getComputedStyle(c).display !== 'none' || c.getBoundingClientRect().width) bad.push('"Centrar cámara" visible sin escena 3D');
                return bad.slice(0, 5);
              }, pos === 'final');
              assert.deepEqual(rn, [], `${width}px ${lang}/${modality}/M${n - 1}/${pos}`);
              continue;
            }
            const r = await page.evaluate(async (atEnd) => {
              const w = document.querySelector('#work2d'); w.scrollTop = atEnd ? w.scrollHeight : 0;
              await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
              const bar = document.querySelector('#cam-controls'), b = bar.getBoundingClientRect(), wr = w.getBoundingClientRect(), bad = [];
              const hit = (a, c) => a.left < c.right - 0.5 && a.right > c.left + 0.5 && a.top < c.bottom - 0.5 && a.bottom > c.top + 0.5;
              if (hit(b, wr)) bad.push(`la barra invade el área de trabajo (${Math.round(b.top)} < ${Math.round(wr.bottom)})`);
              w.querySelectorAll('*').forEach(e => {
                const q = e.getBoundingClientRect(); if (!q.width || !q.height) return;
                const vis = { left: Math.max(q.left, wr.left), right: Math.min(q.right, wr.right), top: Math.max(q.top, wr.top), bottom: Math.min(q.bottom, wr.bottom) };
                if (vis.right > vis.left && vis.bottom > vis.top && hit(vis, b)) bad.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`);
              });
              // el último bloque de contenido llega a verse completo por encima de la barra al final del desplazamiento
              if (atEnd) {
                const cards = [...w.querySelectorAll('.w2-card')].filter(c => c.getBoundingClientRect().height), last = cards[cards.length - 1];
                if (last && last.getBoundingClientRect().bottom > b.top + 0.5) bad.push('el último bloque queda bajo la barra');
              }
              const bb = bar.getBoundingClientRect(), vp = document.querySelector('#viewport').getBoundingClientRect();
              if (bb.bottom > vp.bottom + 0.5 || bb.left < vp.left - 0.5 || bb.right > vp.right + 0.5) bad.push('la barra se sale del visor');
              const c = document.querySelector('#cam-center'), cs = getComputedStyle(c);
              if (cs.display !== 'none' || c.getBoundingClientRect().width) bad.push('"Centrar cámara" visible sin escena 3D');
              return bad.slice(0, 5);
            }, pos === 'final');
            assert.deepEqual(r, [], `${width}px ${lang}/${modality}/M${n - 1}/${pos}`);
          }
        }
      }
      // con escena 3D el botón sigue disponible
      await goStage(page, 5);
      const c3 = await page.$eval('#cam-center', e => { const q = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && q.width > 0 && !e.disabled; });
      assert.ok(c3, `${width}px ${lang}: "Centrar cámara" debe verse en un módulo 3D`);
      noErrors(log, `barra de navegación ${width} ${lang}`); await page.close();
    }
  });
}


test('a 768 px el panel lateral se apila debajo del visor; a 1440 px va a su lado', async () => {
  const pos = async (w, h) => {
    const { page } = await openPage(browser, srv.url, { width: w, height: h, lang: 'es' });
    await goStage(page, 4);   // E2 conserva el panel lateral de la v3.0; el Apoyo de M0, M1 y M2 se prueba en tests/marco.test.mjs
    const r = await page.evaluate(() => { const v = document.querySelector('#viewport').getBoundingClientRect(), s = document.querySelector('#editorial-sidebar').getBoundingClientRect(); return { vb: v.bottom, st: s.top, sl: s.left, vr: v.right, vh: v.height, sw: s.width }; });
    await page.close(); return r;
  };
  const wide = await pos(1440, 900), narrow = await pos(768, 1024);
  assert.ok(wide.sl >= wide.vr - 1, 'a 1440 px el panel debe ir a la derecha del visor');
  assert.ok(narrow.st >= narrow.vb - 1, 'a 768 px el panel debe ir debajo del visor');
  assert.ok(narrow.vh >= 300, 'el visor conserva altura útil a 768 px');
  assert.ok(narrow.sw >= 700, 'el panel apilado usa todo el ancho');
});


test('M0: los eslabones llevan a su módulo y los términos subrayados abren su definición', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 1);
    // cada eslabón abre su tema en el Apoyo; en la franja bajo el mapa, los que tienen taller propio (M1 y M2) llevan el botón al módulo y los demás, "En camino" (v2.0b3)
    for (const id of ['scanner', 'wsi-pyramid', 'qc-tiling', 'encoder-shift', 'mil-attention', 'xai-threshold']) {
      await sleepClick(page, `.m0-node[data-value="${id}"]`);
      const conModulo = id === 'scanner' || id === 'wsi-pyramid';
      assert.equal(!!(await page.$(`#m0-live [data-jump="${id}"]`)), conModulo, `${lang}: enlace al módulo ${id}`);
      if (!conModulo) assert.ok(await page.$('#m0-live .m0-soon-pill'), `${lang}: falta "En camino" en ${id}`);
    }
    await sleepClick(page, '.m0-node[data-value="wsi-pyramid"]');
    await sleepClick(page, '#m0-live [data-jump="wsi-pyramid"]');
    assert.equal(await page.evaluate(() => window.__pdia.state.stage), 3, 'el enlace no lleva a M2');
    await goStage(page, 1);
    // término subrayado: se abre, muestra la definición y se cierra con Escape
    await page.evaluate(() => window.__pdia.ui.abrirTema('wsi-pyramid')); await settle(page, 100);
    await sleepClick(page, '#apoyo-body .gl', 60);
    assert.ok((await page.$eval('#help-pop', el => !el.hidden && el.textContent.trim().length > 20)), 'la ventana del glosario no se abrió');
    await page.keyboard.press('Escape'); await settle(page, 100);
    assert.ok(await page.$eval('#help-pop', el => !!el.hidden), 'Escape no cierra la definición');
    noErrors(log, `M0 ${lang}`); await page.close();
  }
});


test('M1: salidas exactas, perfil compartido con M2, modo por línea, valores inválidos y perfil JSON', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    await setState(page, 'm1.area.w', 10); await setState(page, 'm1.area.h', 10); await settle(page);
    let out = await visibleText(page, '#m1-out');
    assert.match(out, /4[.,]80 GB/, 'bytes sin comprimir de 10 × 10 mm a 0.25 µm/px'); assert.match(out, /40[.,]?000 × 40[.,]?000 px/);
    // cada fila de salidas lleva su etiqueta de procedencia
    assert.equal(await page.$$eval('#m1-out tbody tr', rows => [rows.length, rows.filter(r => r.querySelector('.prov')).length].join()), '8,8', 'falta una etiqueta de procedencia en las salidas (sin compresión son ocho filas, v2.0b5)');
    await setState(page, 'm1.objective', 20); await settle(page);
    out = await visibleText(page, '#m1-out'); assert.match(out, /1[.,]20 GB/, 'al duplicar el MPP los bytes bajan a la cuarta parte');
    assert.equal(await page.evaluate(() => window.__pdia.state.scannerProfile.mpp.x), 0.5);
    assert.equal(await page.evaluate(() => window.__pdia.state.scannerProfile.mppSource), 'illustrative-default');
    // M2 lee el MPP del perfil
    await goStage(page, 3); assert.match(await visibleText(page, '#m2-mpp-scanner'), /0[.,]5/, 'M2 no lee el perfil de M1');
    await goStage(page, 2);
    // un MPP escrito se conserva al cambiar de objetivo y se puede volver al ilustrativo
    await setState(page, 'scannerProfile.mpp.x', 0.48); await setState(page, 'm1.objective', 40); await settle(page);
    assert.equal(await page.evaluate(() => window.__pdia.state.scannerProfile.mpp.x), 0.48); assert.equal(await page.evaluate(() => window.__pdia.state.scannerProfile.mppSource), 'user');
    await sleepClick(page, '[data-action="m1-reset-mpp"]');
    assert.equal(await page.evaluate(() => window.__pdia.state.scannerProfile.mpp.x), 0.25);
    // modo por línea y artefactos
    await setState(page, 'm1.scanMode', 'line'); await settle(page);
    assert.match(await visibleText(page, '#m1-out'), lang === 'es' ? /franjas/ : /strips/);
    for (const k of ['seams', 'banding', 'strips', 'cast']) await setState(page, `m1.${k}`, true);
    await setState(page, 'm1.zPlanes', 1); await setState(page, 'm1.focusPoints', 0); await settle(page);
    assert.match(await visibleText(page, '#m1a-k-lap'), /\d → \d/);
    // valor inválido: se explica y no rompe nada
    await setState(page, 'm1.zPlanes', 2.5); await settle(page);
    assert.ok((await visibleText(page, '#m1-err-ctl')).length > 5, 'no se explicó el valor inválido'); await setState(page, 'm1.zPlanes', 1); await settle(page);
    assert.equal((await visibleText(page, '#m1-err-ctl')).length, 0);
    // perfil JSON: plegado por defecto; se abre con su resumen, se exporta, se cambia la familia en el texto y se carga
    assert.equal(await page.$eval('#m1-profile-json', el => el.checkVisibility() && el.getBoundingClientRect().height > 0), false, 'el texto crudo del perfil se ve por defecto');
    await sleepClick(page, '#m1-sec-profile > summary');
    assert.equal(await page.$eval('#m1-profile-json', el => el.checkVisibility() && el.getBoundingClientRect().height > 0), true, 'al abrir el bloque el texto del perfil no se ve');
    assert.ok(/\S{4}/.test(await page.$eval('#m1-sec-profile .w2-sub', e => e.textContent)), 'falta la línea que dice para qué sirve el perfil');
    await sleepClick(page, '[data-action="m1-profile-copy"]', 400);
    assert.ok((await visibleText(page, '#m1-profile-msg')).length > 5, 'el botón Copiar no avisa de nada (ni de que copió ni de que no pudo)');
    await sleepClick(page, '[data-action="m1-profile-export"]');
    const json = await page.$eval('#m1-profile-json', el => el.value); assert.match(json, /"schema": "generic-scanner-profile"/);
    await page.$eval('#m1-profile-json', (el, v) => { el.value = v; el.dispatchEvent(new Event('input')); }, json.replace('"family": "high-volume"', '"family": "benchtop"'));
    await sleepClick(page, '[data-action="m1-profile-import"]');
    assert.equal(await page.evaluate(() => window.__pdia.state.m1.family), 'benchtop');
    await page.$eval('#m1-profile-json', el => { el.value = '{"schema":"otro"}'; });
    await sleepClick(page, '[data-action="m1-profile-import"]'); assert.ok((await visibleText(page, '#m1-err-json')).length > 5, 'no se avisó del esquema inválido');
    noErrors(log, `M1 ${lang}`); await page.close();
  }
});


test('M2: una sola imagen fuente para todos los MPP y la misma semilla da los mismos píxeles', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await goStage(page, 3); await settle(page, 300);
  const r = await page.evaluate(() => {
    const m = window.__pdia.loaded.get('wsi-pyramid').api, sum = d => d.reduce((a, b) => a + b, 0);
    const h0 = m.huellaFuente(), a = m.pixelesA(0.25), b = m.pixelesA(0.5), h1 = m.huellaFuente(), a2 = m.pixelesA(0.25);
    return { h0, h1, na: a.n, nb: b.n, sa: sum(a.datos), sa2: sum(a2.datos), sb: sum(b.datos) };
  });
  assert.deepEqual(r.h0, r.h1, 'la fuente cambió al muestrear a otro MPP');
  assert.ok(r.na > r.nb, 'a 0.25 µm/px debe haber más píxeles que a 0.5 µm/px'); assert.equal(r.sa, r.sa2, 'misma semilla y mismo MPP, distintos píxeles'); assert.notEqual(r.sa, r.sb);
  await setState(page, 'm2.nuc.seed', 8); const h8 = await page.evaluate(() => window.__pdia.loaded.get('wsi-pyramid').api.huellaFuente());
  assert.notEqual(h8.huella, r.h0.huella, 'otra semilla debe dar otra imagen');
  await setState(page, 'm2.nuc.seed', 7); assert.deepEqual(await page.evaluate(() => window.__pdia.loaded.get('wsi-pyramid').api.huellaFuente()), r.h0, 'volver a la semilla 7 no reproduce la imagen');
  noErrors(log, 'M2 fuente'); await page.close();
});


test('M2: pirámide con factores 1, 4, 16, 32 y uno no entero numera los niveles como OpenSlide; la tabla de MPP y aumento (Apoyo) es una aproximación', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 3);
    const cells = async k => page.$$eval(`[id^="m2-pr-${k}-"]`, els => els.map(e => e.textContent.trim()));
    await sleepClick(page, '[data-action="m2-preset"][data-v="course"]');
    const l = await cells('l');
    assert.deepEqual(l.map(x => parseInt(x, 10)), [0, 1, 2, 3], 'nivel OpenSlide por fila'); assert.match(l[0], lang === 'es' ? /mayor resolución/ : /highest resolution/);
    await sleepClick(page, '[data-action="m2-preset"][data-v="frac"]');
    const mx = await cells('mx'); assert.ok(Math.abs(num(mx[3]) - 8.093) < 0.0011, `MPP del nivel de factor 32.37: ${mx[3]}`); assert.ok(Math.abs(num(mx[1]) - 1.0) < 0.01);
    assert.equal((await visibleText(page, '#m2-err-pyr')).length, 0);
    await page.evaluate(() => window.__pdia.ui.abrirTema('mag')); await settle(page, 200);
    const text = `${await visibleText(page, '#work2d')} ${await visibleText(page, '#apoyo')}`;
    assert.equal(await page.$eval('#apoyo .w2-table.ill th', e => getComputedStyle(e).textTransform), 'none', '"µm" en mayúsculas se lee "MM"');
    assert.match(text, lang === 'es' ? /Aproximación ilustrativa/ : /Illustrative approximation/);
    assert.match(text, lang === 'es' ? /no equivale a 40× en todos los equipos/ : /does not equal 40× on every device/);
    assert.ok(!/0[.,]25 ?µm\/px (es|equivale a|=|is|equals) (un )?(el )?40×/i.test(text), 'texto que presenta 0.25 µm/px como un 40× universal');
    noErrors(log, `M2 pirámide ${lang}`); await page.close();
  }
});


test('el cambio de idioma conserva modalidad, módulo, parche fijado, MPP, pirámide, modo de región, controles de M1 y avance del cuestionario', async () => {
  const { page, log } = await openPage(browser, srv.url, { lang: 'es' });
  await setState(page, 'modality', 'ihc');
  await goLegacy(page, 2); await page.click('[data-action="pin-atypical"]'); await settle(page, 150);
  await goStage(page, 2);
  await setState(page, 'm1.family', 'low-cost'); await setState(page, 'm1.objective', 20); await setState(page, 'm1.scanMode', 'line'); await setState(page, 'm1.zPlanes', 3); await setState(page, 'm1.cast', true);
  await setState(page, 'scannerProfile.mpp.x', 0.47); await settle(page);
  await goStage(page, 3);
  await sleepClick(page, '[data-action="m2-preset"][data-v="frac"]');
  await setState(page, 'm2.sel.mode', 'px'); await setState(page, 'm2.mppSource', 'manual'); await setState(page, 'm2.mpp', { x: 0.3, y: 0.31 }); await setState(page, 'm2.nuc.zoom', 4); await settle(page);
  await page.click('#btn-quiz'); await settle(page, 100);
  const correct = await page.evaluate(() => window.__pdia.MODULES.flatMap(m => m.questions.map(q => q.correct)));
  for (let i = 0; i < 2; i++) { await page.click(`[data-qopt="${correct[i]}"]`); await settle(page, 50); await page.click('[data-q="next"]'); await settle(page, 50); }
  await page.keyboard.press('Escape'); await settle(page, 100);
  const snap = () => page.evaluate(() => { const s = window.__pdia.state; return JSON.stringify({ m: s.modality, st: s.stage, pin: s.pinned, m1: s.m1, m2: s.m2, sp: s.scannerProfile, q: window.__pdia.quizState().i }); });
  const before = await snap();
  await page.click('#lang-seg [data-lang="en"]'); await settle(page, 300);
  assert.equal(await snap(), before, 'el estado cambió al pasar a inglés');
  assert.ok(await page.$eval('[data-field="m2.mpp.x"]', el => el.value === '0.3'), 'el campo MPP no conserva el valor');
  await goStage(page, 2); assert.ok(await page.$eval('[data-set="m1.family"][data-value="low-cost"]', b => b.classList.contains('active')), 'la familia de M1 no se conserva');
  await page.click('#lang-seg [data-lang="es"]'); await settle(page, 300);
  assert.equal(await snap(), before.replace(/"st":\d/, '"st":2'), 'el estado cambió al volver a español');
  noErrors(log, 'idioma M0-M2'); await page.close();
});

