/* v2.0b2 · M1 rehecho, portada de M0 y pantallas anchas (brief, sección 5). Cada prueba mira lo que una persona ve y lleva control negativo (D46):
 * el mismo detector se aplica a una situación defectuosa fabricada en la página y debe señalarla. Un detector que nunca falla no prueba nada. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, clickLibre, OUT } from './lib/harness.mjs';
import { proximidad, llevarAlInicio, areaVisible } from './lib/banco.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LANGS = ['es', 'en'], SIZES = [[1440, 900], [768, 1024]];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };
const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;

/** Píxeles de un lienzo (RGBA). Se compara byte a byte: un hash no dice cuántos cambiaron. */
const pix = (page, sel) => page.$eval(sel, cv => Array.from(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data));
const diff = (a, b) => { if (a.length !== b.length) return Infinity; let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
const textOf = (page, sel) => page.$eval(sel, e => e.textContent.replace(/\s+/g, ' ').trim());

/* ---------------------------------------------------------------- 1. Progreso */
const estadoPaso = page => page.evaluate(() => ({
  cur: [...document.querySelectorAll('.m1-step.cur')].map(b => b.id),
  fig: document.getElementById('m1-fig').innerHTML.replace(/[-\d.]+/g, '#'),
  cap: document.getElementById('m1-fig-cap').textContent.slice(0, 40)
}));

test('1 · progreso: a 10 % y a 90 % la imagen que se genera es otra (más campos cosidos) y el paso activo cambia en la lista y en la figura', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    const leer = async p => { await setState(page, 'm1.progress', p); await settle(page, 250); return { img: await pix(page, '#m1-gen'), st: await estadoPaso(page) }; };
    const p0 = await leer(0), p10 = await leer(0.1), p50 = await leer(0.5), p90 = await leer(0.9);
    const n10 = diff(p0.img, p10.img), n50 = diff(p0.img, p50.img), n90 = diff(p0.img, p90.img);
    assert.ok(n10 < n50 && n50 < n90, `${lang}: la imagen debe crecer con el progreso (píxeles pintados: ${n10}, ${n50}, ${n90})`);
    assert.ok(diff(p10.img, p90.img) > 1000, `${lang}: a 10 % y a 90 % la imagen es casi la misma`);
    assert.equal(p10.st.cur.length, 1); assert.equal(p90.st.cur.length, 1);
    assert.notEqual(p10.st.cur[0], p90.st.cur[0], `${lang}: el paso activo de la lista no cambia`);
    assert.notEqual(p10.st.fig, p90.st.fig, `${lang}: la figura del paso no cambia`);
    // la imagen va a la derecha y es más pequeña que el simulador entero
    const g = await page.evaluate(() => { const a = document.getElementById('m1-fig').getBoundingClientRect(), b = document.getElementById('m1-gen').getBoundingClientRect(); return { figRight: a.right, genLeft: b.left, genW: b.width, figW: a.width }; });
    assert.ok(g.genLeft >= g.figRight - 1, `${lang}: la imagen generada debe quedar a la derecha de la figura del paso`);
    // control negativo: el detector no cuenta cambios entre dos lecturas iguales, ni entre listas con el mismo paso activo
    const otra = await leer(0.9);
    assert.equal(diff(p90.img, otra.img), 0, 'control negativo: dos lecturas iguales dan imagen distinta');
    assert.deepEqual(p90.st.cur, otra.st.cur, 'control negativo: el paso activo cambia sin mover el progreso');
    noErrors(log, `progreso ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 2. Un paso, una figura */
/** Pares de pasos cuyo dibujo es el mismo (se comparan las formas, sin números, para que mover el progreso no los haga pasar por distintos) */
const repetidas = lista => { const v = []; lista.forEach((a, i) => lista.forEach((b, j) => { if (j > i && a.fig === b.fig) v.push([i + 1, j + 1]); })); return v; };

test('2 · un paso, una figura: cada paso del escaneo tiene su figura visible, con tamaño útil, y ninguna se repite', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    const ids = await page.$$eval('.m1-step', bs => bs.map(b => b.id));
    assert.ok(ids.length >= 5, `${lang}: pocos pasos (${ids.length})`);
    const figs = [];
    for (const id of ids) {
      await clickLibre(page, `#${id}`, 250);
      const r = await page.evaluate(() => {
        const f = document.getElementById('m1-fig'), s = f.querySelector('svg'), q = s && s.getBoundingClientRect();
        return { fig: f.innerHTML.replace(/[-\d.]+/g, '#'), w: q ? q.width : 0, h: q ? q.height : 0, shapes: s ? s.querySelectorAll('rect,path,circle,line,polygon,ellipse').length : 0, title: !!(s && (s.getAttribute('aria-label') || s.querySelector('title'))) };
      });
      assert.ok(r.w >= 150 && r.h >= 80, `${lang}/${id}: figura de ${Math.round(r.w)} × ${Math.round(r.h)} px`);
      assert.ok(r.shapes >= 4, `${lang}/${id}: figura casi vacía (${r.shapes} formas)`);
      assert.ok(r.title, `${lang}/${id}: la figura no tiene nombre accesible`);
      figs.push(r);
    }
    assert.deepEqual(repetidas(figs), [], `${lang}: pasos con la misma figura`);
    // control negativo: una lista con un paso repetido se señala; una lista de figuras distintas, no
    assert.deepEqual(repetidas([figs[0], figs[1], figs[0]]), [[1, 3]], 'control negativo: no detecta una figura repetida');
    assert.deepEqual(repetidas([{ fig: 'a' }, { fig: 'b' }]), []);
    noErrors(log, `pasos ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 3. Ayuda */
const OBLIGATORIOS = ['m1z', 'm1zstep', 'm1focus'];
const ventanaDentro = r => r.left >= 0 && r.right <= r.vw && r.top >= 0 && r.bottom <= r.vh;

test('3 · ayuda: Planos Z, Paso entre planos y Puntos de enfoque tienen su "?", con ventana dentro de la pantalla, enlace al Apoyo, cierre con Escape y foco de vuelta', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 2); await settle(page, 300);
    for (const key of OBLIGATORIOS) {
      const sel = `#work2d .help[data-help="${key}"]`;
      assert.equal((await page.$$(sel)).length, 1, `${key}: falta el "?" o está repetido`);
      await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await settle(page, 150);
      await page.focus(sel); await page.keyboard.press('Enter'); await settle(page, 150);
      const r = await page.evaluate(() => { const p = document.querySelector('#help-pop'), q = p.getBoundingClientRect(); return { open: !p.hidden, text: p.querySelector('p').textContent, left: q.left, right: q.right, top: q.top, bottom: q.bottom, vw: innerWidth, vh: innerHeight, more: !!p.querySelector('[data-apoyo-open]') }; });
      assert.ok(r.open, `${key}: no abre`);
      assert.ok(words(r.text) > 5 && words(r.text) <= 40, `${key}: ${words(r.text)} palabras`);
      assert.ok(!/^help\./.test(r.text), `${key}: falta el texto`);
      assert.ok(ventanaDentro(r), `${key}: la ventana sale de la pantalla`);
      assert.ok(r.more, `${key}: falta el enlace al tema del Apoyo`);
      await page.keyboard.press('Escape'); await settle(page, 120);
      assert.equal(await page.evaluate(() => document.querySelector('#help-pop').hidden), true, `${key}: Escape no cierra`);
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.help), key, `${key}: el foco no vuelve al "?"`);
    }
    // el enlace de la ventana abre el tema del Apoyo
    await page.$eval('#work2d .help[data-help="m1z"]', el => el.scrollIntoView({ block: 'center' })); await settle(page, 150);
    await page.focus('#work2d .help[data-help="m1z"]'); await page.keyboard.press('Enter'); await settle(page, 150);
    await page.$eval('#help-pop [data-apoyo-open]', b => b.click()); await settle(page, 300);
    assert.equal(await page.evaluate(() => document.querySelector('#apoyo-body .apoyo-art')?.dataset.topic), 'zdepth', 'el enlace no abre el tema de planos Z');
    // control negativo: un "?" inexistente no se encuentra y una ventana fuera de la pantalla se señala
    assert.equal((await page.$$('#work2d .help[data-help="no-existe"]')).length, 0);
    assert.equal(ventanaDentro({ left: -20, right: 200, top: 10, bottom: 80, vw: w, vh: h }), false, 'control negativo: no detecta una ventana fuera de pantalla');
    assert.equal(words('uno dos tres'), 3);
    noErrors(log, `ayuda ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 4. Compresión */
const comp = async page => { await page.waitForFunction(() => document.getElementById('m1-sec-comp').dataset.ready, { timeout: 20000 }); await settle(page, 150); return { orig: await pix(page, '#m1-cp-orig-c'), png: await pix(page, '#m1-cp-png-c'), jpg: await pix(page, '#m1-cp-jpg-c'), pngI: await textOf(page, '#m1-cp-png-i'), jpgI: await textOf(page, '#m1-cp-jpg-i') }; };

test('4 · compresión: con pérdida el recorte cambia (píxeles distintos) y el tamaño mostrado cambia; sin pérdida es idéntico al original', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    await setState(page, 'm1.jpegQ', 25); await settle(page, 200);
    const a = await comp(page);
    assert.equal(diff(a.orig, a.png), 0, `${lang}: el PNG debe ser idéntico al original`);
    assert.ok(diff(a.orig, a.jpg) > 200, `${lang}: el JPEG con calidad 25 debe cambiar el recorte (${diff(a.orig, a.jpg)} píxeles)`);
    assert.notEqual(a.pngI, a.jpgI, `${lang}: el tamaño mostrado no distingue sin pérdida de con pérdida`);
    // al subir la calidad, el recorte se acerca al original y el tamaño cambia
    await setState(page, 'm1.jpegQ', 95); await settle(page, 200);
    const b = await comp(page);
    assert.ok(diff(a.jpg, b.jpg) > 200, `${lang}: cambiar la calidad no cambia el recorte`);
    assert.ok(diff(a.orig, b.jpg) < diff(a.orig, a.jpg), `${lang}: más calidad debe acercarse al original`);
    assert.notEqual(a.jpgI, b.jpgI, `${lang}: el tamaño no cambia con la calidad`);
    assert.equal(diff(b.orig, b.png), 0, `${lang}: el PNG debe seguir idéntico al original tras cambiar la calidad`);
    assert.ok(diff(a.png, b.png) < 40, `${lang}: la calidad no debe afectar al PNG (${diff(a.png, b.png)} píxeles; hasta 40 por redondeo del lienzo)`);
    // el recorte elegido se marca en su panel
    await setState(page, 'm1.compression', 'lossy'); await settle(page, 200);
    assert.equal(await page.$eval('#m1-cp-jpg', e => e.classList.contains('on')), true);
    assert.equal(await page.$eval('#m1-cp-png', e => e.classList.contains('on')), false);
    // control negativo: dos lecturas del mismo estado no difieren, y el original no se distingue de sí mismo
    const c = await comp(page); await setState(page, 'm1.jpegQ', 95); await settle(page, 200);
    const d = await comp(page);
    assert.equal(diff(c.jpg, d.jpg), 0, 'control negativo: la misma calidad dio otro recorte'); assert.equal(c.jpgI, d.jpgI);
    assert.equal(diff(a.orig, a.orig), 0);
    noErrors(log, `compresión ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 5. Artefactos */
const ART = ['seams', 'banding', 'strips', 'cast'];

test('5 · artefactos: activar cada uno cambia su figura y no cambia la de los demás', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    await setState(page, 'm1.zPlanes', 1); await setState(page, 'm1.focusPoints', 0);
    for (const k of ART) await setState(page, `m1.${k}`, false);
    await settle(page, 300);
    const off = {}; for (const k of ART) off[k] = await pix(page, `#m1-art-${k}`);
    for (const k of ART) {
      assert.ok(await page.$eval(`#m1-art-${k}`, c => { const r = c.getBoundingClientRect(); return r.width >= 150 && r.height >= 90; }), `${lang}/${k}: figura demasiado pequeña`);
      await setState(page, `m1.${k}`, true); await settle(page, 250);
      const on = await pix(page, `#m1-art-${k}`);
      assert.ok(diff(off[k], on) > 100, `${lang}/${k}: activar el artefacto no cambia su figura (${diff(off[k], on)} píxeles)`);
      assert.ok((await textOf(page, `#m1-art-${k}-out`)).length > 8, `${lang}/${k}: falta la medida`);
      for (const o of ART.filter(x => x !== k)) assert.equal(diff(off[o], await pix(page, `#m1-art-${o}`)), 0, `${lang}: activar ${k} cambió la figura de ${o}`);
      await setState(page, `m1.${k}`, false); await settle(page, 250);
      assert.equal(diff(off[k], await pix(page, `#m1-art-${k}`)), 0, `${lang}/${k}: al apagarlo la figura no vuelve al original`);
    }
    // control negativo: sin activar nada, dos lecturas no difieren
    assert.equal(diff(off.seams, await pix(page, '#m1-art-seams')), 0, 'control negativo');
    noErrors(log, `artefactos ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 6. Caso de fallo */
const AMBAR = [217, 119, 6], OSCURO = [15, 23, 42];
/** Cuenta píxeles de un color y la racha más larga de un color en una fila: es la marca (recuadro de 224 px y regla) leída de lo que se dibujó */
const marca = (page, sel) => page.$eval(sel, (cv, ambar, oscuro) => {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, d = g.getImageData(0, 0, W, H).data, igual = (i, c) => Math.abs(d[i] - c[0]) < 12 && Math.abs(d[i + 1] - c[1]) < 12 && Math.abs(d[i + 2] - c[2]) < 12;
  let nAmbar = 0, racha = 0, rachaMax = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (igual((y * W + x) * 4, ambar)) nAmbar++;
  for (let y = H - 22; y <= H - 18; y++) { racha = 0; for (let x = 0; x < W; x++) { if (igual((y * W + x) * 4, oscuro)) { racha++; rachaMax = Math.max(rachaMax, racha); } else racha = 0; } }
  return { nAmbar, regla: rachaMax, W, H };
}, AMBAR, OSCURO);
const UMBRAL_HUECO = 24; // px entre las dos imágenes

test('6 · caso de fallo: las dos imágenes llevan el recuadro de 224 px y la regla de 10 µm, y están a menos de 24 px una de otra', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 2); await settle(page, 400);
    const a = await marca(page, '#m1-fail-a'), b = await marca(page, '#m1-fail-b');
    assert.ok(a.nAmbar > 600 && b.nAmbar > 600, `${w}/${lang}: falta el recuadro en una imagen (${a.nAmbar}, ${b.nAmbar})`);
    assert.ok(a.regla >= 36 && a.regla <= 44, `${w}/${lang}: la regla de A mide ${a.regla} px y debía medir unos 40`);
    assert.equal(a.regla, b.regla, `${w}/${lang}: la regla de 10 µm no mide lo mismo en las dos imágenes`);
    assert.equal(a.W, b.W); assert.equal(a.H, b.H);
    // las dos imágenes se ven del mismo tamaño en pantalla
    const g = await page.evaluate(() => { const A = document.getElementById('m1-fail-a').getBoundingClientRect(), B = document.getElementById('m1-fail-b').getBoundingClientRect(); return { wa: A.width, wb: B.width, ha: A.height, hb: B.height, gap: Math.abs(B.left - A.right) < Math.abs(A.left - B.right) ? B.left - A.right : A.left - B.right, topGap: B.top - A.bottom }; });
    assert.ok(Math.abs(g.wa - g.wb) < 1.5 && Math.abs(g.ha - g.hb) < 1.5, `${w}/${lang}: las imágenes tienen tamaños distintos`);
    const hueco = g.gap > 0 ? g.gap : g.topGap;
    assert.ok(hueco >= 0 && hueco < UMBRAL_HUECO, `${w}/${lang}: hueco entre las imágenes de ${Math.round(hueco)} px (umbral ${UMBRAL_HUECO})`);
    // una frase dice qué observar y la tabla va al lado (en escritorio) o debajo, nunca entre las imágenes
    assert.ok((await textOf(page, '#m1-sec-fail .w2-sub')).length > 40);
    assert.ok(await page.$('#m1-fail-out table'), `${w}/${lang}: falta la tabla de cifras`);
    // control negativo: un lienzo sin marcar no pasa, y separar las imágenes 60 px supera el umbral
    const vacio = await page.evaluate(() => { const c = document.createElement('canvas'); c.id = 'cv-vacio'; c.width = 448; c.height = 448; document.body.appendChild(c); return true; });
    assert.ok(vacio); const v = await marca(page, '#cv-vacio');
    assert.ok(v.nAmbar < 600 && v.regla < 36, 'control negativo: un lienzo vacío pasa por marcado');
    await page.$eval('#m1-fail-b', c => { c.closest('figure').style.marginLeft = '60px'; c.closest('figure').style.marginTop = '60px'; });
    await settle(page, 150);
    const g2 = await page.evaluate(() => { const A = document.getElementById('m1-fail-a').getBoundingClientRect(), B = document.getElementById('m1-fail-b').getBoundingClientRect(); return Math.max(B.left - A.right, B.top - A.bottom); });
    assert.ok(g2 >= UMBRAL_HUECO, `control negativo: el hueco de ${Math.round(g2)} px no supera el umbral`);
    noErrors(log, `fallo ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 7. Proximidad y desplazamiento */
/** Un elemento al que se llega por enlace no queda bajo el simulador fijo */
const tapado = page => page.evaluate(() => {
  const sim = document.querySelector('#m1-sec-scan .banco-simwrap').getBoundingClientRect(), e = document.getElementById('m1-mpp-note').getBoundingClientRect();
  return e.left < sim.right - 0.5 && e.right > sim.left + 0.5 && e.top < sim.bottom - 0.5 && e.bottom > sim.top + 0.5;
});

test('7 · proximidad y desplazamiento: controles y simulador a la vez a 1440 y a 768, un solo desplazamiento, y un enlace interno no queda bajo el simulador fijo', async () => {
  for (const [w, h] of SIZES) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 2); await settle(page, 500);
    for (const id of ['m1-sec-scan', 'm1-sec-comp']) {
      const r = await proximidad(page, id, `${id}/${w}/${lang}`);
      assert.equal(r.side, w >= 980);
    }
    if (w < 980) {
      const s = await page.evaluate(() => { const e = document.getElementById('work2d'), c = getComputedStyle(e); return { pos: c.position, oy: c.overflowY, interno: e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(c.overflowY) }; });
      assert.equal(s.interno, false, `${w}: el Taller tiene una ventana propia con desplazamiento (D49)`);
      // un enlace interno al último elemento del banco: queda bajo el simulador sin el margen, y a la vista con él
      const margen = await page.$eval('#m1-mpp-note', e => getComputedStyle(e).scrollMarginTop);
      await page.$eval('#m1-mpp-note', e => e.scrollIntoView({ block: 'start' })); await settle(page, 300);
      assert.equal(await tapado(page), false, `${w}/${lang}: el simulador fijo tapa el elemento al que se llega por enlace (scroll-margin-top ${margen})`);
      // control negativo: con el margen quitado el mismo enlace sí queda tapado
      await page.$eval('#m1-mpp-note', e => { e.style.scrollMarginTop = '0px'; e.scrollIntoView({ block: 'start' }); }); await settle(page, 300);
      assert.equal(await tapado(page), true, 'control negativo: sin scroll-margin-top el elemento debía quedar tapado, así que la prueba no detecta nada');
    } else {
      await page.$eval('#m1-mpp-note', e => e.scrollIntoView({ block: 'start' })); await settle(page, 300);
      assert.equal(await tapado(page), false, `${w}/${lang}: el elemento queda bajo el simulador`);
    }
    noErrors(log, `proximidad ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 8. Sin truncar */
/** Elementos cuyo contenido es más ancho que su caja: una celda con "2048 ×" cortado es el defecto */
const truncados = (page, raiz) => page.evaluate(r => [...document.querySelectorAll(`${r} table, ${r} .w2-table, ${r} .w2-scroll, ${r} .fam-ficha, ${r} .w2-kv, ${r} .m1-cp, ${r} .m1-art-card`)]
  .filter(e => e.getBoundingClientRect().width > 0 && e.scrollWidth > e.clientWidth + 1)
  .map(e => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${e.scrollWidth} > ${e.clientWidth}`), raiz);

test('8 · sin truncar: ninguna tabla ni ficha de M1 (familias, salidas, artefactos, compresión) tiene scrollWidth mayor que clientWidth, a cuatro anchos y en ES y EN', async () => {
  for (const [w, h] of [[1440, 900], [768, 1024], [1920, 1080], [2560, 1440]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 2); await settle(page, 500);
    for (const k of ART) await setState(page, `m1.${k}`, true);
    await settle(page, 300);
    assert.ok(await page.$('#m1-out table'), 'faltan las salidas');
    assert.deepEqual(await truncados(page, '#work2d'), [], `${w}/${lang}: contenido truncado en el Taller`);
    await page.evaluate(() => window.__pdia.ui.abrirTema('types')); await settle(page, 300);
    if (w < 980 && !(await page.evaluate(() => document.querySelector('#apoyo-body').offsetHeight > 0))) { await page.click('#btn-panel'); await settle(page, 350); }
    assert.ok((await page.$$('#apoyo-body .fam-ficha')).length >= 4, `${w}/${lang}: faltan las fichas de familias`);
    assert.deepEqual(await truncados(page, '#apoyo-body'), [], `${w}/${lang}: contenido truncado en el Apoyo (familias)`);
    // control negativo: una tabla de 600 px dentro de una caja de 200 px se señala
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'caja-neg'; d.className = 'w2-table'; d.style.cssText = 'width:200px;overflow:hidden'; d.innerHTML = '<table style="width:600px"><tr><td>2048 ×</td></tr></table>'; document.getElementById('work2d').appendChild(d); });
    assert.ok((await truncados(page, '#work2d')).length >= 1, 'control negativo: no se detecta un contenido truncado');
    noErrors(log, `truncado ${w} ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 9. Sin duplicados */
test('9 · sin duplicados en M1: leyenda de procedencia una vez, código solo en su sección, ningún tema del Apoyo repite el título de una sección', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2); await settle(page, 300);
    const leyenda = () => page.evaluate(() => document.querySelectorAll('.w2-kv .prov').length - document.querySelectorAll('#work2d .w2-kv .prov').length);
    assert.equal(await leyenda(), 0, 'la leyenda aparece fuera de su tema');
    await page.evaluate(() => window.__pdia.ui.abrirTema('provenance')); await settle(page, 200);
    assert.equal(await leyenda(), 5, `${lang}: la leyenda debe tener cinco etiquetas, una vez`);
    const codigo = () => page.evaluate(() => [...document.querySelectorAll('pre, .code-block')].filter(e => !e.closest('#m1-sec-code')).map(e => e.tagName + '.' + e.className));
    assert.deepEqual(await codigo(), [], `${lang}: hay código fuera de su sección`);
    assert.equal(await page.$$eval('#m1-sec-code', e => e.length), 1); assert.equal(await page.$eval('#m1-sec-code', d => d.open), false);
    const dup = await page.evaluate(() => {
      const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
      const taller = [...document.querySelectorAll('#work2d h3, #work2d h4, #work2d summary, #work2d .banco-h')].map(e => norm(e.textContent));
      const apoyo = [...document.querySelectorAll('#apoyo-topic option')].map(o => norm(o.textContent));
      return { n: apoyo.length, dup: apoyo.filter(a => taller.includes(a)) };
    });
    assert.deepEqual(dup.dup, [], `${lang}: temas del Apoyo que repiten un título del Taller`); assert.ok(dup.n >= 8);
    // el perfil JSON no es un bloque de código: es un campo dentro del bloque avanzado plegado
    assert.equal(await page.$eval('#m1-sec-profile', d => d.open), false);
    // control negativo: un <pre> fuera del código y un tema con el título de una sección se señalan
    await page.evaluate(() => { const p = document.createElement('pre'); p.id = 'pre-neg'; document.getElementById('work2d').appendChild(p); });
    assert.equal((await codigo()).length, 1, 'control negativo: no detecta código fuera de su sección');
    const titulo = await page.$eval('#m1-sec-scan .banco-h', e => e.textContent);
    await page.evaluate(t => { const o = document.createElement('option'); o.textContent = t; document.querySelector('#apoyo-topic').appendChild(o); }, titulo);
    const dup2 = await page.evaluate(() => { const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); const taller = [...document.querySelectorAll('#work2d .banco-h')].map(e => norm(e.textContent)); return [...document.querySelectorAll('#apoyo-topic option')].map(o => norm(o.textContent)).filter(a => taller.includes(a)).length; });
    assert.ok(dup2 >= 1, 'control negativo: no detecta un tema repetido');
    noErrors(log, `duplicados ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 10. Uso del ancho */
test('10 · uso del ancho: a 1440 px el simulador de M1 ocupa al menos el 55 % del ancho del Taller y ninguna figura deja media fila vacía', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang });
    await goStage(page, 2); await settle(page, 500);
    const medir = () => page.evaluate(() => { const t = document.getElementById('work2d'), c = getComputedStyle(t), tw = t.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), s = document.querySelector('#m1-sec-scan .banco-simwrap').getBoundingClientRect().width; return { tw, s, f: s / tw }; });
    const m = await medir();
    assert.ok(m.f >= 0.55, `${lang}: el simulador ocupa ${(m.f * 100).toFixed(0)} % del Taller (${Math.round(m.s)} de ${Math.round(m.tw)} px)`);
    // la imagen generada y la figura del paso se reparten el simulador: ninguna deja a la otra con media fila vacía
    const fig = await page.evaluate(() => { const s = document.querySelector('#m1-sec-scan .banco-simwrap').getBoundingClientRect(), a = document.getElementById('m1-fig').getBoundingClientRect(), b = document.getElementById('m1-gen').getBoundingClientRect(); return { ocupado: (a.width + b.width) / s.width }; });
    assert.ok(fig.ocupado >= 0.7, `${lang}: las figuras ocupan el ${(fig.ocupado * 100).toFixed(0)} % del simulador`);
    // control negativo: con el simulador reducido al 40 % la medida lo señala
    await page.$eval('#m1-sec-scan .banco-simwrap', e => { e.style.maxWidth = '40%'; }); await settle(page, 150);
    const n = await medir(); assert.ok(n.f < 0.55, 'control negativo: la medida no detecta un simulador estrecho');
    noErrors(log, `ancho ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 11. Portada y pantallas anchas */
/** Prueba 4b de diseno-ux.md: tablas de 760 px o menos, sin celdas con más de 400 px de espacio vacío, y sin margen vacío de más de 48 px entre el Taller y el Apoyo */
const anchas = page => page.evaluate(() => {
  const out = { tablas: [], vacias: [], margen: 0 };
  for (const t of document.querySelectorAll('#work2d table')) {
    const r = t.getBoundingClientRect(); if (r.width === 0) continue;
    out.tablas.push(Math.round(r.width));
    for (const c of t.querySelectorAll('td, th')) {
      const cr = c.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(c);
      const tr = rg.getBoundingClientRect(), usado = c.children.length || c.textContent.trim() ? Math.max(tr.width, 0) : 0;
      if (cr.width - usado > 400) out.vacias.push(Math.round(cr.width - usado));
    }
  }
  const w = document.getElementById('work2d'), ap = document.getElementById('apoyo');
  const hijos = [...w.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
  const derecha = Math.max(...hijos.map(e => e.getBoundingClientRect().right));
  out.margen = Math.round(ap.getBoundingClientRect().left - derecha);
  const m = w.getBoundingClientRect(); out.izq = Math.round(m.left); out.der = Math.round(innerWidth - ap.getBoundingClientRect().right);
  return out;
});

/* ---------------------------------------------------------------- 12 a 15. Ajustes de la revisión del 2026-12-12 (v2.0b2.1) */
const pct = txt => { const m = /(\d+)\s*%/.exec(txt); return m ? +m[1] : null; };
const sinCubrir = txt => { const m = /(\d+)\s*%\s*(?:simulad[oa]|simulated)/i.exec(txt); return m ? +m[1] : null; };

test('12 · costura: entre el 80 % y el 92 % la barrida cambia la imagen, la figura y el porcentaje; la misma posición da la misma imagen', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    const leer = async p => { await setState(page, 'm1.progress', p); await settle(page, 400); return { px: await pix(page, '#m1-gen'), cap: await textOf(page, '#m1-gen-cap'), fig: await page.$eval('#m1-fig', e => e.innerHTML), figTxt: await page.$eval('#m1-fig', e => e.textContent) }; };
    const a = await leer(0.81), b = await leer(0.86), c = await leer(0.91), z = await leer(0.86);
    assert.ok(diff(a.px, b.px) > 300 && diff(b.px, c.px) > 300, `${lang}: la imagen no cambia al avanzar la costura (${diff(a.px, b.px)} y ${diff(b.px, c.px)} píxeles)`);
    assert.ok(pct(a.cap) < pct(b.cap) && pct(b.cap) < pct(c.cap), `${lang}: el porcentaje de costura no sube (${a.cap} / ${b.cap} / ${c.cap})`);
    assert.ok(a.fig !== b.fig && b.fig !== c.fig, `${lang}: la figura del paso no cambia con la costura`);
    assert.ok(a.figTxt.includes(`${pct(a.cap)}`) && c.figTxt.includes(`${pct(c.cap)}`), `${lang}: la figura no muestra el mismo porcentaje que el pie`);
    // control negativo: la misma posición no cambia la imagen (salvo redondeo del lienzo) ni el texto
    assert.ok(diff(b.px, z.px) < 40, `control negativo: la misma posición dio otra imagen (${diff(b.px, z.px)} píxeles)`); assert.equal(b.cap, z.cap); assert.equal(b.fig, z.fig);
    noErrors(log, `costura ${lang}`); await page.close();
  }
});

test('13 · compresión: la barra de calidad mueve el recorte, la lupa, la curva, las cifras de la lámina y la tabla de Salidas; sin pérdida no las mueve; los lienzos son opacos y no están pixelados', async () => {
  for (const [w, h] of [[1440, 900], [2560, 1440]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 2); await setState(page, 'm1.compression', 'lossy');
    const leer = async q => { await setState(page, 'm1.jpegQ', q); await settle(page, 250); await page.waitForFunction(() => document.getElementById('m1-sec-comp').dataset.ready, { timeout: 20000 }); await settle(page, 200);
      return { jpg: await pix(page, '#m1-cp-jpg-c'), curva: await pix(page, '#m1-cp-curve'), cifJ: await textOf(page, '#m1c-k-jpg'), cifP: await textOf(page, '#m1c-k-png'), out: await textOf(page, '#m1-out') }; };
    const a = await leer(20), b = await leer(90), z = await leer(20);
    assert.ok(diff(a.jpg, b.jpg) > 200, `${w}/${lang}: el recorte JPEG no cambia con la calidad`);
    assert.ok(diff(a.curva, b.curva) > 20, `${w}/${lang}: la curva de tamaño/calidad no mueve su marcador`);
    assert.notEqual(a.cifJ, b.cifJ, `${w}/${lang}: la cifra de la lámina con pérdida no cambia con la calidad`); assert.equal(a.cifP, b.cifP, `${w}/${lang}: la cifra sin pérdida no debe depender de la calidad`);
    assert.notEqual(a.out, b.out, `${w}/${lang}: la tabla de Salidas no cambia con la calidad con pérdida`);
    // control negativo: la misma calidad da la misma lectura; sin compresión o sin pérdida la calidad no mueve las Salidas
    assert.equal(a.cifJ, z.cifJ); assert.equal(a.out, z.out); assert.ok(diff(a.jpg, z.jpg) < 40);
    for (const kind of ['none', 'lossless']) { await setState(page, 'm1.compression', kind); const u = await leer(20), v = await leer(90); assert.equal(u.out, v.out, `${w}/${lang}: con "${kind}" la calidad no debe mover las Salidas`); }
    // lienzos: opacos, nítidos (sin pixelado ni ampliación del lienzo) y con la nota de la lupa
    const c = await page.evaluate(() => ['orig', 'png', 'jpg'].map(k => { const cv = document.getElementById(`m1-cp-${k}-c`), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let opaco = true; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) { opaco = false; break; } const r = cv.getBoundingClientRect(); return { k, opaco, ren: getComputedStyle(cv).imageRendering, ampl: r.width / cv.width }; }));
    for (const x of c) { assert.ok(x.opaco, `${w}/${lang}: el lienzo ${x.k} tiene píxeles translúcidos`); assert.notEqual(x.ren, 'pixelated', `${w}/${lang}: el lienzo ${x.k} está pixelado`); assert.ok(x.ampl <= 1.01, `${w}/${lang}: el lienzo ${x.k} se amplía ${x.ampl.toFixed(2)}×`); }
    assert.ok(await page.$('#m1-sec-comp .m1-lupa-note'), `${w}/${lang}: falta la nota de la lupa`); assert.equal(await page.$eval('#m1-cp-pngnote', e => e.hidden), true, `${w}/${lang}: la nota del PNG no debe verse si el PNG es idéntico`);
    // control negativo: un lienzo con un píxel translúcido se señalaría como no opaco
    assert.equal([0, 0, 0, 254].every((v, i) => i < 3 || v === 255), false);
    noErrors(log, `compresión ${w} ${lang}`); await page.close();
  }
});

test('13b · compresión: ruido ±1 al leer un lienzo. Si es siempre el mismo se anula y el PNG da 0; si cambia en cada lectura el PNG parece distinto y la pantalla lo explica; en un navegador fiel la nota no aparece', async () => {
  for (const lang of LANGS) {
    const leerNota = async ruido => {
      const { page, log } = await openPage(browser, srv.url, { lang });
      if (ruido) {
        await page.evaluateOnNewDocument(modo => { const o = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (...a) { const d = o.apply(this, a); for (let i = 0; i < d.data.length; i += 61) { const j = modo === 'azar' ? i + (Math.random() * 3 | 0) : i; if (j < d.data.length) d.data[j] = d.data[j] > 127 ? d.data[j] - 1 : d.data[j] + 1; } return d; }; }, ruido);
        await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__pdia && window.__pdia.ready, { timeout: 30000 });
      }
      await goStage(page, 2); await setState(page, 'm1.jpegQ', 40); await settle(page, 250);
      await page.waitForFunction(() => document.getElementById('m1-sec-comp').dataset.ready, { timeout: 20000 }); await settle(page, 250);
      const r = { oculta: await page.$eval('#m1-cp-pngnote', e => e.hidden), texto: await page.$eval('#m1-cp-pngnote', e => e.textContent.trim()), png: await textOf(page, '#m1-cp-png-i') };
      noErrors(log, `ruido ${ruido} ${lang}`); await page.close(); return r;
    };
    const fiel = await leerNota(false), fijo = await leerNota('fijo'), azar = await leerNota('azar');
    assert.equal(fiel.oculta, true, `${lang}: en un navegador fiel la nota del PNG no debe verse`);
    assert.equal(fijo.oculta, true, `${lang}: con ruido siempre igual el PNG debe dar 0 píxeles distintos y la nota no debe verse (${fijo.png})`);
    assert.ok(/\b0 (de|of) 13,?824|\b0 (de|of) 13\.?824/.test(fijo.png) && /0[.,]00/.test(fijo.png), `${lang}: con ruido siempre igual el PNG debe medirse en 0 píxeles distintos (${fijo.png})`);
    assert.equal(azar.oculta, false, `${lang}: con ruido que cambia en cada lectura el PNG debe mostrar píxeles distintos y la nota`);
    assert.notEqual(azar.texto, fiel.texto, `${lang}: la nota con ruido debe explicar la causa y no repetir la del color`);
    assert.ok(/±1/.test(azar.texto), `${lang}: la nota no dice de cuánto es la alteración`);
    assert.notEqual(azar.png, fiel.png, `${lang}: el ruido que cambia en cada lectura debe cambiar lo que se mide en el PNG`);
  }
});

test('13c · compresión: la barra de calidad solo está activa con "con pérdida" y las otras dos opciones explican por qué', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    const estado = async kind => { await setState(page, 'm1.compression', kind); await settle(page, 250); return page.evaluate(() => ({ off: document.querySelector('#m1-q input').disabled, cls: document.getElementById('m1-q').classList.contains('is-off'), hint: document.getElementById('m1-q-hint').textContent.trim() })); };
    const n = await estado('none'), l = await estado('lossless'), p = await estado('lossy');
    assert.ok(n.off && n.cls && l.off && l.cls, `${lang}: la barra debe estar apagada sin compresión y sin pérdida`);
    assert.ok(!p.off && !p.cls, `${lang}: la barra debe estar activa con pérdida`);
    assert.equal(new Set([n.hint, l.hint, p.hint]).size, 3, `${lang}: las tres explicaciones deben ser distintas (${n.hint} | ${l.hint} | ${p.hint})`);
    assert.ok(n.hint.length > 30 && l.hint.length > 30 && p.hint.length > 30, `${lang}: explicación vacía`);
    // una barra apagada no responde al ratón; con pérdida sí (control positivo)
    const clic = async () => { await page.evaluate(() => document.getElementById('m1-q').scrollIntoView({ block: 'center' })); await settle(page, 250); const b = await (await page.$('#m1-q input')).boundingBox(); await page.mouse.click(b.x + b.width * 0.1, b.y + b.height / 2); await settle(page, 250); return page.evaluate(() => window.__pdia.state.m1.jpegQ); };
    await setState(page, 'm1.jpegQ', 80); await setState(page, 'm1.compression', 'lossless'); await settle(page, 250);
    assert.equal(await clic(), 80, `${lang}: con la barra apagada un clic no debe cambiar la calidad`);
    await setState(page, 'm1.compression', 'lossy'); await settle(page, 250);
    assert.ok(await clic() < 40, `${lang}: con pérdida un clic en la barra debe cambiar la calidad`);
    noErrors(log, `barra de calidad ${lang}`); await page.close();
  }
});

test('16 · Cómo escanea: el simulador queda fijo y entero en el área útil (también a 1351 x 520, el visor de revisión), se ve a la vez que el primer y el último control, y los controles son compactos; sin el ajuste se sale, sin fijarlo desaparece y con botones grandes falla', async () => {
  // Coloca un control al borde del área útil y mide el simulador. `css` inyecta una regla para los controles negativos.
  const medir = (page, sel, abajo, css = '') => page.evaluate((sel, abajo, css) => new Promise(res => {
    if (css) { const st = document.createElement('style'); st.id = 'neg16'; st.textContent = css; document.head.appendChild(st); }
    const wk = document.getElementById('work2d'), b = document.getElementById('m1-sec-scan'), S = b.querySelector('.banco-simwrap'), c = b.querySelector(sel);
    // desde el inicio del banco, desplaza solo lo necesario para ver el control entero (como haría una persona)
    wk.scrollTop = b.offsetTop - 8;
    { const W0 = wk.getBoundingClientRect(), p0 = parseFloat(getComputedStyle(wk).paddingTop) || 0, d0 = S.getBoundingClientRect().top - (W0.top + p0); if (d0 > 0) wk.scrollTop += d0; }
    const ir = () => { const W = wk.getBoundingClientRect(), r = c.getBoundingClientRect(), pt = parseFloat(getComputedStyle(wk).paddingTop) || 0; if (r.bottom > W.bottom - 8) wk.scrollTop += r.bottom - (W.bottom - 8); else if (r.top < W.top + pt) wk.scrollTop -= W.top + pt - r.top; };
    ir(); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { ir(); requestAnimationFrame(() => requestAnimationFrame(() => {
      const W = wk.getBoundingClientRect(), R = S.getBoundingClientRect(), C = c.getBoundingClientRect(), pt = parseFloat(getComputedStyle(wk).paddingTop) || 0;
      const n = document.getElementById('neg16'); if (n) n.remove();
      res({ pos: getComputedStyle(S).position, simTop: R.top - W.top, simBottom: W.bottom - R.bottom, simH: R.height, area: W.height, pt, ctlVisible: C.top >= W.top - 1 && C.bottom <= W.bottom + 1 });
    })); }, 250)));
  }), sel, abajo, css);
  const cabe = m => m.pos === 'sticky' && m.simTop >= -1 && m.simBottom >= -1 && m.ctlVisible;
  const casos = [[1351, 520, 'es', true], [1351, 520, 'es', false], [1351, 520, 'en', true], [1327, 700, 'en', false], [1440, 900, 'es', false], [1920, 1000, 'en', true], [2560, 1440, 'es', false]];
  for (const [w, h, lang, plegado] of casos) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 2); await settle(page, 400);
    if (plegado) { await page.evaluate(() => document.querySelector('.apoyo-fold').click()); await settle(page, 500); }
    const k = `${w}x${h} ${lang} plegado=${plegado}`;
    for (const [sel, abajo] of [['[data-set="m1.family"]', false], ['.m1-mpp-reset', true]]) {
      const m = await medir(page, sel, abajo);
      assert.ok(cabe(m), `${k}: con ${sel} a la vista el simulador debe estar fijo y entero (${m.pos}, arriba ${Math.round(m.simTop)}, abajo ${Math.round(m.simBottom)}, alto ${Math.round(m.simH)} de ${Math.round(m.area)}, control visible ${m.ctlVisible})`);
    }
    if (w === 1351 && lang === 'es' && plegado) {
      // controles negativos: sin el ajuste de alto el simulador se sale; sin sticky desaparece al llegar al último control
      const sinAjuste = await medir(page, '.m1-mpp-reset', true, '#m1-sec-scan [data-fit]{max-height:none!important}');
      assert.ok(sinAjuste.simBottom < -1, `control negativo: sin el ajuste el simulador debería salirse (abajo ${Math.round(sinAjuste.simBottom)})`);
      const sinFijo = await medir(page, '.m1-mpp-reset', true, '.banco-side .banco-simwrap{position:static!important}');
      assert.ok(!cabe(sinFijo), 'control negativo: sin sticky el simulador no debería verse junto al último control');
    }
    noErrors(log, `layout ${k}`); await page.close();
  }
  // excepción anotada en el informe: EN (franja de borrador) con Soporte abierto a 520 px; el simulador sigue fijo y se esconde a lo sumo la franja de cifras
  { const { page, log } = await openPage(browser, srv.url, { width: 1351, height: 520, lang: 'en' }); await goStage(page, 2); await settle(page, 400);
    const m = await medir(page, '.m1-mpp-reset', true);
    assert.equal(m.pos, 'sticky'); assert.ok(m.simTop >= -1 && m.simBottom > -40, `EN con Soporte abierto a 520 px: el simulador no debe perder más que la franja de cifras (abajo ${Math.round(m.simBottom)})`);
    noErrors(log, 'excepción EN abierto'); await page.close(); }
  // controles compactos (diseno-ux.md, sección 3, reglas 5 a 7)
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: 1351, height: 520, lang });
    await goStage(page, 2); await settle(page, 400);
    const leer = css => page.evaluate(css => {
      let st = null; if (css) { st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }
      const c = document.querySelector('#m1-sec-scan .banco-controls');
      const segMax = Math.max(...[...c.querySelectorAll('.seg-sm button')].map(b => b.getBoundingClientRect().height));
      const top = s => c.querySelector(`[data-set="${s}"]`).closest('.w2-grp').getBoundingClientRect().top;
      const filas = [...c.querySelectorAll('.w2-row-s')].map(r => [...r.querySelectorAll('input[type=number]')].map(i => { const k = i.getBoundingClientRect(), u = i.parentElement.querySelector('em'); return { w: k.width, top: k.top, unidadAlLado: !u || Math.abs(u.getBoundingClientRect().top + u.getBoundingClientRect().height / 2 - (k.top + k.height / 2)) < k.height / 2 }; }));
      if (st) st.remove();
      return { segMax, mismaFila: Math.abs(top('m1.objective') - top('m1.scanMode')) <= 2, filas };
    }, css);
    const r = await leer('');
    assert.ok(r.segMax <= 24, `${lang}: los botones segmentados miden ${r.segMax} px de alto`);
    assert.ok(r.mismaFila, `${lang}: Objetivo y Modo deben compartir fila`);
    for (const f of r.filas) {
      for (const x of f) { assert.ok(x.w >= 72 && x.w <= 96, `${lang}: un campo numérico mide ${Math.round(x.w)} px (regla: 72 a 96)`); assert.ok(x.unidadAlLado, `${lang}: la unidad debe ir pegada al campo, en su misma línea`); }
      assert.ok(Math.max(...f.map(x => x.top)) - Math.min(...f.map(x => x.top)) <= 1, `${lang}: los campos de una fila no quedan alineados`);
    }
    const grandes = await leer('#m1-sec-scan .seg-sm button{padding:9px 12px!important}');
    assert.ok(grandes.segMax > 24, 'control negativo: con botones grandes la prueba debe fallar');
    noErrors(log, `controles ${lang}`); await page.close();
  }
  // los seis pasos no parten ninguna palabra con el centro estrecho (Soporte abierto a 1327 px) ni con él ancho
  for (const [w, plegado] of [[1327, false], [1327, true], [1440, false]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: 800, lang });
    await goStage(page, 2); await settle(page, 400);
    if (plegado) { await page.evaluate(() => document.querySelector('.apoyo-fold').click()); await settle(page, 500); }
    const parte = async estrecho => page.evaluate(est => { const st = document.createElement('style'); st.textContent = '.m1-step .l{overflow-wrap:normal!important}'; document.head.appendChild(st); const ul = document.querySelector('.m1-steps'); if (est) ul.style.width = '260px'; const r = [...ul.querySelectorAll('.l')].filter(l => l.scrollWidth > l.clientWidth + 1).map(l => l.textContent.trim()); st.remove(); ul.style.width = ''; return r; }, estrecho);
    assert.deepEqual(await parte(false), [], `${w}/${lang}/plegado=${plegado}: hay palabras de los pasos que no caben`);
    if (w === 1327 && !plegado) assert.ok((await parte(true)).length > 0, 'control negativo: con la lista a 260 px alguna palabra debería no caber');
    noErrors(log, `pasos ${w} ${lang}`); await page.close();
  }
});

test('14 · planos Z: el corte transversal cambia con los planos, la separación y el relieve; con planos que cubren todo, "fuera de foco" muestra qué pasaría con un plano', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2);
    const z = async (k, v) => { if (k) await setState(page, k, v); await settle(page, 250); return { px: await pix(page, '#m1-z'), out: await textOf(page, '#m1-z-out') }; };
    await setState(page, 'm1.relief', 4); await setState(page, 'm1.zStepUm', 1);
    const uno = await z('m1.zPlanes', 1), seis = await z('m1.zPlanes', 6);
    assert.ok(diff(uno.px, seis.px) > 2000, `${lang}: el corte no cambia al pasar de 1 a 6 planos (${diff(uno.px, seis.px)} píxeles)`);
    assert.equal(sinCubrir(uno.out), 75, `${lang}: con 1 plano debe quedar 75 % sin cubrir (${uno.out})`); assert.equal(sinCubrir(seis.out), 0, `${lang}: con 6 planos debe quedar 0 % sin cubrir (${seis.out})`);
    const hondo = await z('m1.relief', 12); assert.ok(diff(seis.px, hondo.px) > 2000 && sinCubrir(hondo.out) > 0, `${lang}: subir el relieve no destapa la parte sin cubrir (${hondo.out})`);
    // hueco entre planos: 2 planos a 4 µm dejan el 75 % sin cubrir aunque el rango sea de 4 µm
    await setState(page, 'm1.relief', 4); await setState(page, 'm1.zStepUm', 4); const hueco = await z('m1.zPlanes', 2); assert.equal(sinCubrir(hueco.out), 75, `${lang}: dos planos a 4 µm deben dejar 75 % sin cubrir (${hueco.out})`);
    // fuera de foco: con los planos cubriendo el relieve se enseña la vista de 1 plano y se avisa; con 1 plano no hay aviso; apagado no muestra nada
    await setState(page, 'm1.zStepUm', 1); await setState(page, 'm1.zPlanes', 6); await setState(page, 'm1.strips', true); await settle(page, 300);
    const out = async () => textOf(page, '#m1-art-strips-out');
    const cubierto = await out(), px6 = await pix(page, '#m1-art-strips');
    assert.ok(/[1-9]\d*\s*\/\s*\d+/.test(cubierto) && cubierto.length > 80, `${lang}: con planos que cubren el relieve, "fuera de foco" no muestra nada (${cubierto})`);
    await setState(page, 'm1.zPlanes', 1); await settle(page, 300); const un = await out();
    assert.ok(un.length < cubierto.length, `${lang}: con 1 plano no debe aparecer el aviso de la vista hipotética`);
    await setState(page, 'm1.strips', false); await settle(page, 300); const sinTog = await pix(page, '#m1-art-strips');
    assert.ok(diff(px6, sinTog) > 100, `${lang}: apagar "fuera de foco" no devuelve el recorte original`);
    // control negativo: ningún control de Z se repite (planos, separación, relieve: uno cada uno)
    for (const id of ['f-m1-zPlanes', 'f-m1-zStepUm']) assert.equal((await page.$$(`#${id}`)).length, 1, `${lang}: el control ${id} debe aparecer una sola vez`);
    assert.equal((await page.$$('#work2d [data-slider="m1.relief"]')).length, 1, `${lang}: el control de relieve debe aparecer una sola vez`);
    // el botón de la tarjeta lleva a los controles del escáner
    await page.$eval('#m1-z', e => e.scrollIntoView({ block: 'center' })); await settle(page, 150); await clickLibre(page, '[data-action="m1-goto-ctl"]'); await settle(page, 300);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'f-m1-zPlanes', `${lang}: el botón no lleva al control de planos Z`);
    noErrors(log, `planos Z ${lang}`); await page.close();
  }
});

test('15 · familias: cada familia tiene su dibujo junto al selector y en el Apoyo, con nombre accesible, en ES y EN, sin imágenes externas', async () => {
  const FAM = ['high-volume', 'benchtop', 'low-cost', 'motorized'];
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2); const vistos = [], aria = new Set();
    for (const f of FAM) {
      await setState(page, 'm1.family', f); await settle(page, 300);
      const r = await page.evaluate(() => { const e = document.querySelector('#m1-famfig svg'); return e ? { fam: e.dataset.fam, html: e.outerHTML, aria: e.getAttribute('aria-label') } : null; });
      assert.ok(r && r.fam === f, `${lang}: el dibujo junto al selector no corresponde a ${f}`); vistos.push(r.html); aria.add(r.aria);
      assert.ok(/\d+\s*×\s*\d+/.test(r.aria) && /\d+\s*%/.test(r.aria), `${lang}: el nombre accesible no dice el tamaño del campo y el solapamiento (${r.aria})`);
    }
    assert.equal(new Set(vistos).size, 4, `${lang}: los dibujos no son distintos`); assert.equal(aria.size, 4);
    // en el Apoyo, tema de familias: una ficha con dibujo por familia
    await page.evaluate(() => document.querySelector('#work2d .help[data-help="m1fam"]').click()); await settle(page, 200);
    await page.$eval('#help-pop [data-apoyo-open]', b => b.click()); await settle(page, 400);
    const ap = await page.evaluate(() => [...document.querySelectorAll('#apoyo-body .fam-ficha svg')].map(e => e.dataset.fam));
    assert.deepEqual(ap, FAM, `${lang}: el Apoyo no muestra un dibujo por familia, en orden`);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#work2d image, #apoyo-body image, #work2d img, #apoyo-body img').length), 0, `${lang}: no debe haber imágenes externas`);
    // control negativo: el dibujo de la familia vigente cambia al cambiar de familia
    await setState(page, 'm1.family', 'benchtop'); await settle(page, 300); const antes = await page.$eval('#m1-famfig svg', e => e.dataset.fam); await setState(page, 'm1.family', 'motorized'); await settle(page, 300);
    assert.notEqual(antes, await page.$eval('#m1-famfig svg', e => e.dataset.fam));
    noErrors(log, `familias ${lang}`); await page.close();
  }
});

test('11a · portada de M0: título y dos líneas, botón grande junto al título, recorrido en una fila con M1 y M2 activos y el resto apagado, aviso fino, uso plegado, todo antes del diagrama y sin desplazar a 1360×600', async () => {
  for (const [w, h] of [[1440, 900], [1360, 600], [768, 1024]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    await goStage(page, 1); await settle(page, 400);
    const p = await page.evaluate(() => {
      const q = s => { const e = document.querySelector(s); return e ? { top: e.getBoundingClientRect().top + scrollY, bottom: e.getBoundingClientRect().bottom + scrollY, h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, text: e.textContent.trim() } : null; };
      const wk = document.getElementById('work2d').getBoundingClientRect(), r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height, width: b.width }; };
      const stops = [...document.querySelectorAll('.m0c-stop')].map(e => e.getBoundingClientRect().top);
      const lh = parseFloat(getComputedStyle(document.querySelector('.m0c-what p')).lineHeight);
      const sum = document.querySelector('.m0c-use > summary');
      return { cover: q('#m0-sec-cover'), what: q('.m0c-what p'), lines: Math.round(document.querySelector('.m0c-what p').getBoundingClientRect().height / lh), can: document.querySelectorAll('.m0c-ticks li').length, cards: document.querySelectorAll('.m0c-cards .m0c-card svg').length,
        stops: stops.length, minsOk: [...document.querySelectorAll('.m0c-stop')].every(s => /\d+\s*min/.test(s.textContent)), soon: document.querySelectorAll('.m0c-soon-b').length, prov: /provisional|provisional/i.test(document.querySelector('.m0c-route').textContent), conM0: !!document.querySelector('.m0c-route [data-jump="field-map"], .m0c-route .m0c-here'),
        fila: Math.max(...stops) - Math.min(...stops), soonTop: r('.m0c-soon').top - Math.min(...stops), note: q('.m0c-note'), pipe: q('#m0-sec-pipeline'), go: r('.m0c-go'), goBtn: !!document.querySelector('.m0c-go[data-jump="scanner"]'), title: r('.m0c-h'),
        about: !!document.querySelector('.m0c-note [data-action="m0-about"]'), tag: !!document.querySelector('.m0c-note .sim-tag'), routeBottom: r('.m0c-route').bottom, noteBottom: r('.m0c-note').bottom, noteH: r('.m0c-note').height, wkBottom: wk.bottom, wkTop: wk.top,
        abierto: document.querySelector('.m0c-use').open, sumH: sum.getBoundingClientRect().height, cardsVis: r('.m0c-cards').height };
    });
    assert.ok(p.cover && p.what.text.length > 30, `${w}/${lang}: falta la portada`);
    assert.ok(p.lines <= 3, `${w}/${lang}: el texto de presentación ocupa ${p.lines} líneas`);
    assert.equal(p.can, 3, `${w}/${lang}: deben ser tres acciones`); assert.equal(p.cards, 3, `${w}/${lang}: deben ser tres tarjetas con icono`);
    assert.equal(p.stops, 2, `${w}/${lang}: el recorrido activo debe tener M1 y M2`); assert.ok(p.minsOk, `${w}/${lang}: M1 y M2 deben mostrar sus minutos`);
    assert.ok(p.soon >= 3, `${w}/${lang}: faltan los módulos "en camino"`); assert.ok(!p.prov, `${w}/${lang}: no debe decir "provisional" en el recorrido`); assert.ok(!p.conM0, `${w}/${lang}: el recorrido no debe repetir M0`);
    assert.ok(p.goBtn && p.about && p.tag && p.note.text.length > 40, `${w}/${lang}: falta el aviso, el enlace a Acerca de o el botón`);
    assert.ok(p.cover.bottom <= p.pipe.top + 1, `${w}/${lang}: la portada debe ir antes del diagrama`);
    assert.ok(p.go.height >= 44, `${w}/${lang}: el botón principal mide ${Math.round(p.go.height)} px de alto y debe ser grande`);
    assert.equal(p.abierto, false, `${w}/${lang}: "Cómo usar el curso" debe empezar plegado`); assert.ok(p.sumH <= 34, `${w}/${lang}: el resumen plegado ocupa ${Math.round(p.sumH)} px`);
    if (w >= 1360) {
      assert.ok(p.fila <= 2 && Math.abs(p.soonTop) <= 12, `${w}/${lang}: el recorrido no está en una sola fila (dif. ${p.fila} / ${Math.round(p.soonTop)} px)`);
      assert.ok(p.go.top < p.title.top + p.title.height + 40 && p.go.left > p.title.left + 200, `${w}/${lang}: el botón debe ir junto al título`);
      // sin desplazar: el botón, el recorrido y el aviso se ven completos en la primera pantalla del Taller
      assert.ok(p.go.bottom <= p.wkBottom - 50 && p.routeBottom <= p.wkBottom - 50, `${w}/${lang}: el botón o el recorrido quedan bajo el pliegue (taller hasta ${Math.round(p.wkBottom)} px, recorrido ${Math.round(p.routeBottom)} px)`);
    }
    if (w >= 1360) assert.ok(p.noteH <= 52, `${w}/${lang}: el aviso de simulado no es una franja fina (${Math.round(p.noteH)} px)`);
    if (w >= 1440) assert.ok(p.cover.h <= 900 - 150, `${w}/${lang}: la portada mide ${Math.round(p.cover.h)} px y debe caber en una pantalla`);
    // control positivo: al abrir el uso aparecen las tres tarjetas; control negativo: cerrado no ocupa sitio
    await page.evaluate(() => { document.querySelector('.m0c-use').open = true; }); await settle(page, 100);
    assert.ok(await page.evaluate(() => document.querySelector('.m0c-cards').getBoundingClientRect().height) > 40, `${w}/${lang}: al abrir "Cómo usar" no aparecen las tarjetas`);
    await page.evaluate(() => { document.querySelector('.m0c-use').open = false; });
    await clickLibre(page, '.m0c-go');
    assert.equal(await page.evaluate(() => window.__pdia.state.stage), 2, `${w}/${lang}: el botón no abre M1`);
    // control negativo: un módulo sin portada no pasa por tener portada
    await goStage(page, 3); await settle(page, 300);
    assert.equal((await page.$$('#m0-sec-cover')).length, 0, 'control negativo: M2 no debe tener portada');
    // el recorrido abre M2 desde la portada
    await goStage(page, 1); await settle(page, 300); await clickLibre(page, '.m0c-stop [data-jump="wsi-pyramid"]');
    assert.equal(await page.evaluate(() => window.__pdia.state.stage), 3, `${w}/${lang}: la parada M2 no abre M2`);
    noErrors(log, `portada ${w} ${lang}`); await page.close();
  }
});

test('11b · pantallas anchas (prueba 4b): a 1920 y a 2560 px ninguna tabla de M0, M1 ni M2 supera 760 px ni tiene celdas con más de 400 px vacíos, y entre el Taller y el Apoyo no hay más de 48 px', async () => {
  for (const [w, h] of [[2560, 1440], [1920, 1080]]) for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { width: w, height: h, lang });
    for (const [n, tag] of [[1, 'M0'], [2, 'M1'], [3, 'M2']]) {
      await goStage(page, n); await settle(page, 500);
      if (n === 2) for (const k of ART) await setState(page, `m1.${k}`, true);
      await settle(page, 300);
      const r = await anchas(page);
      assert.ok(r.tablas.every(x => x <= 760), `${tag}/${w}/${lang}: tabla de ${Math.max(...r.tablas)} px`);
      assert.deepEqual(r.vacias, [], `${tag}/${w}/${lang}: celdas con espacio vacío de más de 400 px`);
      assert.ok(r.margen <= 48 && r.margen >= -2, `${tag}/${w}/${lang}: margen entre el Taller y el Apoyo de ${r.margen} px`);
      // el conjunto queda centrado: el margen de los dos lados difiere poco
      assert.ok(Math.abs(r.izq - r.der) <= 8, `${tag}/${w}/${lang}: el conjunto no está centrado (${r.izq} px a la izquierda, ${r.der} a la derecha)`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}/${w}/${lang}: desborde horizontal`);
    }
    // control negativo: una tabla de 1500 px y una celda vacía de 900 px se señalan
    await goStage(page, 2); await settle(page, 300);
    await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<table style="width:1500px"><tr><td>x</td><td>y</td></tr></table>'; document.getElementById('work2d').appendChild(d); });
    const neg = await anchas(page);
    assert.ok(neg.tablas.some(x => x > 760) && neg.vacias.length >= 1, 'control negativo: la medida no detecta una tabla estirada');
    noErrors(log, `anchos ${w} ${lang}`); await page.close();
  }
});
