/* v2.0b4, entrega A · bancos de M2 sobre el límite óptico, el aliasing y el núcleo a distintos MPP.
 * Las cifras se comparan con el motor, llamado aquí con los mismos datos. Cada prueba mira lo que una persona ve y lleva control negativo (D46). */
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
const texto = (page, sel) => page.$eval(sel, e => e.innerText.trim());
const visible = (page, sel) => page.$eval(sel, e => e.checkVisibility() && e.getBoundingClientRect().height > 0 && e.innerText.trim().length > 0);
const pulsar = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel).then(() => settle(page, 200));
const num = (s, lang) => { const m = String(s).match(/-?[\d.,]*\d/)[0]; return +(lang === 'es' ? m.replace(/\./g, '').replace(',', '.') : m.replace(/,/g, '')); };

/** Lo que se ve en la figura de las ondas: píxeles de cada color y veces que cada curva cruza su línea media. `css` quita algo (control negativo). */
async function ondas(page, css = '') {
  const h = await page.addStyleTag({ content: `#m2-alias-onda path{opacity:1}${css}` });
  await page.evaluate(() => document.getElementById('m2-alias-onda').scrollIntoView({ block: 'center' })); await settle(page, 200);
  const r = await page.$eval('#m2-alias-onda', e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; }), b64 = await page.screenshot({ clip: r, encoding: 'base64' });
  const v = await page.evaluate(async d => {
    const im = new Image(); im.src = `data:image/png;base64,${d}`; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const p = g.getImageData(0, 0, c.width, c.height).data; let aparente = 0, real = 0, tinta = 0; const cerca = (i, q, t) => Math.abs(p[i] - q[0]) + Math.abs(p[i + 1] - q[1]) + Math.abs(p[i + 2] - q[2]) < t;
    for (let i = 0; i < p.length; i += 4) { if (cerca(i, [190, 18, 60], 60)) aparente++; else if (cerca(i, [76, 58, 122], 60)) real++; else if (cerca(i, [15, 23, 42], 40)) tinta++; }
    const cruces = s => { const e = document.querySelector(`#m2-alias-onda ${s}`); if (!e) return 0; const y = [...e.getAttribute('d').matchAll(/[ML][\d.]+ ([\d.]+)/g)].map(m => +m[1] - 50.3); let n = 0; for (let i = 1; i < y.length; i++) if (y[i - 1] * y[i] < 0) n++; return n; };
    const trazo = s => getComputedStyle(document.querySelector(`#m2-alias-onda ${s}`)).strokeDasharray;
    return { aparente, real, tinta, cruces: [cruces('.real'), cruces('.aparente')], muestras: (document.querySelector('#m2-alias-onda .muestras path').getAttribute('d').match(/M/g) || []).length, trazos: [trazo('.real'), trazo('.aparente')] };
  }, b64);
  await h.evaluate(e => e.remove()); return v;
}

test('O1 · el aliasing se ve al entrar: aviso activo, periodo aparente de 0,67 µm con 0,25 µm/px y las tres cosas dibujadas (patrón, muestras y onda aparente), distintas también sin color', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), k = id => texto(page, `#${id}`);
    assert.equal(num(await k('m2a-k-ap'), lang), 0.67); assert.equal(num(await k('m2a-k-real'), lang), 0.4); assert.equal(num(await k('m2a-k-min'), lang), 0.5); assert.match(await k('m2a-mpp'), /^0[.,]25 µm\/px$/);
    const aviso = () => page.$eval('#m2a-aviso', e => ({ alerta: e.classList.contains('w2-warn') && e.checkVisibility(), t: e.innerText })), a = await aviso(); assert.ok(a.alerta && a.t.includes(lang === 'es' ? '0,67 µm' : '0.67 µm'), JSON.stringify(a));
    const v = await ondas(page); assert.ok(v.aparente > 400 && v.real > 200 && v.tinta > 100, `${lang}: falta algo en la figura: ${JSON.stringify(v)}`);
    // la real es más rápida que la aparente en la razón 0,667 / 0,4, y se distinguen por el trazo (continuo frente a discontinuo) y no solo por el color
    assert.ok(Math.abs(v.cruces[0] / v.cruces[1] - 5 / 3) < 0.35, `ondas: ${v.cruces}`); assert.equal(v.trazos[0], 'none'); assert.notEqual(v.trazos[1], 'none'); assert.equal(v.muestras, 8);
    assert.equal((await ondas(page, '#m2-alias-onda .aparente{display:none}')).aparente, 0, 'control negativo: sin la onda aparente la medida debe dar cero');
    assert.match(await page.$eval('#m2-alias-fig', e => e.getAttribute('aria-label')), lang === 'es' ? /0,67/ : /0\.67/);
    // los dos botones cumplen lo que dicen, también con otro MPP
    for (const mpp of [0.25, 0.5, 1.3]) {
      await setState(page, 'm2.mppSource', 'manual'); await setState(page, 'm2.mpp', { x: mpp, y: mpp }); await settle(page, 150);
      for (const [b, alerta] of [['con', true], ['sin', false]]) {
        await pulsar(page, `#m2a-ej [data-v="${b}"]`); assert.equal((await aviso()).alerta, alerta, `${mpp} ${b}`); assert.equal(await page.$eval(`#m2a-ej [data-v="${b}"]`, e => e.getAttribute('aria-pressed')), 'true');
        const T = await page.evaluate(() => window.__pdia.state.m2.alias.periodUm), q = P.aliasingDe(T, mpp); assert.equal(q.hayAliasing, alerta); assert.ok(Math.abs(num(await k('m2a-k-ap'), lang) - q.periodoAparente) < 0.0051, `${mpp} ${b}: ${await k('m2a-k-ap')} y ${q.periodoAparente}`);
      }
    }
    const s = await ondas(page); assert.ok(Math.abs(s.cruces[0] - s.cruces[1]) <= 1, `sin aliasing las dos ondas coinciden: ${s.cruces}`);
    noErrors(log, `aliasing ${lang}`); await page.close();
  }
});

test('O2 · aviso de NA: ausente con 0,75; inmersión con 1,0; aceite con 1,52; nunca bloquea el cálculo; las cifras son las del motor', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), aviso = '#m2-na-aviso';
    for (const [na, re] of [[0.75, null], [0.95, null], [1, lang === 'es' ? /seco.*0,95.*inmersión/ : /dry.*0\.95.*immersion/], [1.52, lang === 'es' ? /aceite.*1,515/ : /oil.*1\.515/]]) {
      await setState(page, 'm2.optics.na', na); await settle(page, 150);
      assert.equal(await visible(page, aviso), !!re, `${lang} NA ${na}`); if (re) assert.match(await texto(page, aviso), re);
      const d = P.limiteAbbe(550, na); assert.ok(Math.abs(num(await texto(page, '#m2o-k-abbe'), lang) - d) < 6e-4); assert.ok(Math.abs(num(await texto(page, '#m2o-k-max'), lang) - d / 2) < 6e-4); assert.ok(Math.abs(num(await texto(page, '#m2o-k-razon'), lang) - d / 0.25) < 6e-3);
      assert.ok(Math.abs(num(await texto(page, '#m2o-k-ray'), lang) - P.limiteRayleigh(550, na)) < 6e-4);
    }
    await page.addStyleTag({ content: `${aviso}{display:none!important}` }); assert.equal(await visible(page, aviso), false, 'control negativo: un aviso que no se ve debe señalarse');
    noErrors(log, `NA ${lang}`); await page.close();
  }
});

test('O3 · la fila de píxeles registra el patrón: con el MPP máximo alterna claro y oscuro, y con el de la lámina pierde contraste; el veredicto cambia con el MPP', async () => {
  const { page, log } = await abrir();
  const contraste = id => page.$$eval(`#${id} rect`, e => { const v = e.map(r => +r.getAttribute('fill').match(/\d+/)[0]); return Math.max(...v) - Math.min(...v); });
  const lam = await contraste('m2o-px'), ref = await contraste('m2o-ref'); assert.ok(ref > 80 && lam < ref * 0.8, `contraste: lámina ${lam}, referencia ${ref}`);
  assert.match(await texto(page, '#m2o-veredicto'), /submuestreado/i);
  await setState(page, 'm2.mppSource', 'manual'); await setState(page, 'm2.mpp', { x: 0.1, y: 0.1 }); await settle(page, 200); assert.match(await texto(page, '#m2o-veredicto'), /muestreo suficiente/i); assert.ok(await contraste('m2o-px') > ref, 'con píxeles pequeños el patrón se ve mejor que en el límite');
  // píxel no cuadrado: las cifras van por eje y la figura dice cuál usa
  await setState(page, 'm2.mpp', { x: 0.1, y: 0.5 }); await settle(page, 200); assert.match(await texto(page, '#m2o-veredicto'), /submuestreado[\s\S]*MPP en x/i); assert.match(await texto(page, '#m2o-k-razon'), /×/);
  noErrors(log, 'óptica'); await page.close();
});

test('O4 · valores no válidos: mensaje junto a los controles, figura atenuada y ninguna cifra inventada; al corregirlos todo vuelve', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang);
    const mal = async (sec, err, kpi) => { await settle(page, 200); assert.ok(await visible(page, `#${err}`), `${sec}: sin mensaje`); assert.equal(await texto(page, `#${kpi}`), '-'); assert.equal(await texto(page, `#${sec} .m2-veredicto`), '', `${sec}: sin datos no hay veredicto`); assert.equal(await page.$eval(`#${sec}`, e => e.classList.contains('inval')), true); assert.ok(!/NaN|Infinity|undefined/.test(await texto(page, `#${sec}`))); assert.equal(await page.$$eval(`#${sec} .banco-live .prov`, e => e.filter(x => x.offsetParent).length), 0, 'sin cifra no va etiqueta'); };
    await setState(page, 'm2.alias.periodUm', 0); await mal('m2-sec-alias', 'm2-err-alias', 'm2a-k-ap'); await setState(page, 'm2.alias.periodUm', 0.4);
    await setState(page, 'm2.optics.na', null); await mal('m2-sec-optics', 'm2-err-optics', 'm2o-k-abbe'); assert.equal(await visible(page, '#m2-na-aviso'), false); await setState(page, 'm2.optics.na', 0.75);
    await setState(page, 'm2.mppSource', 'manual'); await setState(page, 'm2.mpp', { x: null, y: 0.25 }); await mal('m2-sec-alias', 'm2-err-alias', 'm2a-k-ap'); await mal('m2-sec-optics', 'm2-err-optics', 'm2o-k-abbe');
    // casos extremos: un patrón que cae siempre en el mismo punto y uno con cientos de periodos
    await setState(page, 'm2.mpp', { x: 0.25, y: 0.25 }); for (const T of [0.25, 0.001, 900]) { await setState(page, 'm2.alias.periodUm', T); await settle(page, 200); assert.ok(!/NaN|Infinity/.test(await page.$eval('#m2-sec-alias', e => e.outerHTML)), `periodo ${T}`); }
    await setState(page, 'm2.alias.periodUm', 0.4); await settle(page, 200); assert.equal(num(await texto(page, '#m2a-k-ap'), lang), 0.67); assert.equal(await page.$eval('#m2-sec-alias', e => e.classList.contains('inval')), false);
    noErrors(log, `no válidos ${lang}`); await page.close();
  }
});

test('O5 · predicción del aliasing, enlace al MPP de la pirámide y explicación en el Apoyo', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), fb = '#m2-alias-pred-fb';
    assert.equal(await page.$eval(fb, e => e.hidden), true, 'control negativo: sin responder no hay mensaje');
    for (const [k, clase] of [[1, 'w2-warn'], [2, 'w2-info'], [3, 'w2-warn']]) { await pulsar(page, `#m2-alias-pred .pred-opt:nth-of-type(${k})`); assert.ok(await visible(page, fb)); assert.ok(await page.$eval(fb, (e, c) => e.classList.contains(c), clase), `opción ${k}`); assert.match(await texto(page, fb), lang === 'es' ? /0,67 µm/ : /0\.67 µm/); }
    for (const [sec, tema] of [['m2-sec-optics', 'optics'], ['m2-sec-alias', 'alias']]) { await pulsar(page, `#${sec} .sec-link`); assert.equal(await page.$eval('.apoyo-art', e => e.dataset.topic), tema); assert.ok((await texto(page, '.apoyo-art')).length > 600, `${tema}: sin explicación`); }
    await page.evaluate(() => window.__pdia.ui.abrirTema('references')); assert.match(await texto(page, '.apoyo-art'), /Abramowitz M, Davidson MW/);
    await pulsar(page, '#m2-sec-alias [data-action="m2-ir-mpp"]'); assert.equal(await page.evaluate(() => window.__pdia.state.m2.grupo), 'calib');
    const y = await page.evaluate(() => document.getElementById('m2-sec-pyramid').getBoundingClientRect().top - document.getElementById('work2d').getBoundingClientRect().top); assert.ok(y >= 0 && y < 30, `no lleva a la pirámide (${y})`);
    noErrors(log, `apoyo ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- El mismo núcleo a distintos MPP */
test('N1 · las cifras pegadas a las imágenes siguen al MPP elegido; la predicción se comprueba en el banco; la comparación tiene nombre propio y ayuda; la tira y la tabla van debajo, la tabla plegada', async () => {
  for (const lang of LANGS) {
    const { page, log } = await abrir(1440, 900, lang), k = id => texto(page, `#m2n-k-${id}`);
    const cifras = async mpp => { const n = P.pixelesNucleo(9, mpp); assert.ok(Math.abs(num(await k('diam'), lang) - n.x) < 0.051, `${mpp}: ${await k('diam')}`); assert.ok(Math.abs(num(await k('area'), lang) - n.areaPx) < 0.51); assert.ok(Math.abs(num(await k('min'), lang) - 2 * mpp) < 1e-3); return num(await k('dif'), lang); };
    // al entrar se ve el dato de la pregunta (36 px a 0,25 µm/px), no la respuesta
    const d0 = await cifras(0.25); assert.equal(num(await k('diam'), lang), 36);
    await pulsar(page, '#wsi-pyramid-pred .pred-opt:nth-of-type(2)'); assert.ok(await visible(page, '#wsi-pyramid-pred-fb .pred-check'));
    await pulsar(page, '#m2-sec-nucleus [data-set="m2.nuc.mpp"][data-value="0.5"]'); const d1 = await cifras(0.5); assert.equal(num(await k('diam'), lang), 18); assert.ok(d1 > d0, 'con más MPP la imagen debe alejarse más de la fuente');
    // la tercera imagen: rótulo que se entiende solo y "?"
    const g = await page.$eval('#m2-sec-nucleus [data-help="m2tercera"]', e => e.closest('.w2-grp').innerText); assert.match(g, lang === 'es' ? /^Comparación con la fuente/ : /^Comparison with the source/); assert.ok(!/tercera imagen|third image/i.test(await texto(page, '#work2d')));
    const huella = () => page.$eval('#m2-nuc-third', c => { const p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < p.length; i += 61) h = (h * 31 + p[i]) >>> 0; return h; });
    const vistas = []; for (const v of ['resampled', 'upsampled', 'difference']) { await pulsar(page, `#m2-sec-nucleus [data-set="m2.nuc.view"][data-value="${v}"]`); vistas.push(await huella()); } assert.equal(new Set(vistas).size, 3, 'los tres modos deben dar imágenes distintas');
    // orden: banco, tira y tabla; la tabla está plegada y al abrirla están todas las cifras
    const y = await page.evaluate(() => ['m2-sec-nucleus', 'm2-strip', 'm2-nuc-tabla'].map(i => document.getElementById(i).getBoundingClientRect()).map(r => [r.top, r.bottom])); assert.ok(y[0][1] <= y[1][0] && y[1][1] <= y[2][0], JSON.stringify(y));
    assert.equal(await page.$$eval('#m2-strip figure', e => e.length), 5); assert.equal(await page.$eval('#m2-strip figure.on', e => [...e.parentElement.children].indexOf(e)), 2);
    assert.equal(await page.$eval('#m2-nuc-tabla', e => e.open), false); await pulsar(page, '#m2-nuc-tabla summary'); assert.equal(await page.$$eval('#m2-nuc-out dt', e => e.filter(x => x.checkVisibility()).length), 7);
    // barra de escala: su largo es el que dice, sobre el campo de la vista (38,4 µm entre el zoom), y se distingue del fondo
    for (const zoom of [1, 2, 8]) { await setState(page, 'm2.nuc.zoom', zoom); await settle(page, 150);
      for (const b of await page.$$eval('#m2-sec-nucleus .m2-barra', e => e.map(x => ({ w: x.getBoundingClientRect().width / x.parentElement.getBoundingClientRect().width, t: x.innerText })))) assert.ok(Math.abs(b.w * 38.4 / zoom - num(b.t, lang)) < 0.06, `zoom ${zoom}: ${JSON.stringify(b)}`); }
    // un valor no válido no deja cifras viejas
    await setState(page, 'm2.nuc.mpp', 0.01); await settle(page, 150); assert.ok(await visible(page, '#m2-err-nuc')); assert.equal(await k('diam'), '-'); assert.equal(await page.$$eval('#m2-sec-nucleus .banco-live .prov', e => e.filter(x => x.offsetParent).length), 0);
    noErrors(log, `núcleo ${lang}`); await page.close();
  }
});
test('N2 · las tres imágenes salen de la misma fuente en las tres modalidades y crecen con la ventana hasta 320 px', async () => {
  const lados = {};
  for (const [w, h] of [[1351, 520], [1440, 900], [1920, 1080], [2560, 1440]]) {
    const { page, log } = await abrir(w, h); lados[w] = await page.$$eval('.m2-nucs canvas', e => e.map(c => Math.round(c.getBoundingClientRect().width))); assert.equal(new Set(lados[w]).size, 1, `tamaños distintos: ${lados[w]}`);
    if (w === 1440) { const ids = []; for (const m of ['he', 'pap', 'ihc']) { await setState(page, 'modality', m); await settle(page, 300); ids.push(await page.evaluate(() => window.__pdia.loaded.get('wsi-pyramid').api.huellaFuente().huella)); assert.equal(await page.$$eval('.m2-nucs canvas', e => e.length), 3); } assert.equal(new Set(ids).size, 3); }
    noErrors(log, `tamaño ${w}`); await page.close();
  }
  assert.ok(lados[1351][0] >= 110 && lados[2560][0] > lados[1440][0] && lados[2560][0] <= 320, JSON.stringify(lados));
});

const BANCOS = [['m2-sec-optics', '.m2f-tira{height:150px!important}'], ['m2-sec-alias', '.m2f-onda{height:330px!important}'], ['m2-sec-nucleus', '#m2-sec-nucleus .banco-simwrap{min-height:523px}']];   // 523 px medía el simulador del núcleo en la v2.0b3
test('O6 · en cada banco la figura y todos sus controles se ven a la vez a 1351 x 520, 1440 x 900 y 768 x 1024 (ES y EN, Apoyo abierto y plegado, con avisos)', async () => {
  for (const [w, h] of VENTANAS) for (const lang of LANGS) {
    const { page, log } = await abrir(w, h, lang); await setState(page, 'm2.optics.na', 1.52);   // con el aviso más largo a la vista
    for (const plegado of w > 980 ? [false, true] : [false]) {
      if (plegado) { await page.evaluate(() => window.__pdia.ui.plegarApoyo(true)); await settle(page, 400); }
      for (const [id, css] of BANCOS) {
        const r = await juntos(page, id); assert.ok(r.ok, `${id} ${w}/${lang} plegado=${plegado}: ${JSON.stringify(r)}`); // a 520 px de alto la predicción ocupa la primera pantalla y los controles se alcanzan bajando, con la figura fija (como en la pirámide)
        if (h > 520) await proximidad(page, id, `${id}/${w}/${lang}`);
        if (h === 520 && lang === 'es' && !plegado) { const n = await juntos(page, id, css); assert.ok(!n.ok, `control negativo ${id}: sin el ajuste de alto debe señalarse (${JSON.stringify(n)})`); }
      }
    }
    noErrors(log, `proximidad ${w} ${lang}`); await page.close();
  }
});
