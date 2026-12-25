/* v2.0b2.2 · Corrección corta de M0 y M1 (brief, sección 5). Cada prueba mira lo que una persona ve y lleva control negativo (D46):
 * el mismo detector se aplica a una situación defectuosa (fabricada en la página o en un texto) y debe señalarla. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, OUT } from './lib/harness.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LANGS = ['es', 'en'];
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };

/* ---------------------------------------------------------------- 1. Formato numérico (D56) */
/** Cifras con el separador decimal del otro idioma. Antes se quitan los grupos de miles bien escritos (1.452 en ES, 1,452 en EN). */
export function cifrasMal(text, lang) {
  const s = String(text);
  if (lang === 'es') return (s.replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d.,]\d)/g, ' ').match(/\d+\.\d+/g) || []);
  return (s.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d.,]\d)/g, ' ').match(/\d+,\d+/g) || []);
}
/** Texto visible del Taller y del Apoyo, sin bloques de código ni campos (los campos numéricos los formatea el navegador),
 * más los aria-label y title. Quita nombres de versión (v2.0b) y DOI, que no son cifras. */
const textoVisible = page => page.evaluate(() => {
  const out = [];
  for (const root of [document.getElementById('work2d'), document.querySelector('aside')].filter(Boolean)) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const p = n.parentElement; if (p && !p.closest('pre,code,textarea,script,style')) out.push(n.textContent); }
    root.querySelectorAll('[aria-label],[title]').forEach(e => out.push(e.getAttribute('aria-label') || '', e.getAttribute('title') || ''));
  }
  return out.join(' \n ').replace(/\bv\d+\.\d+\w*/g, ' ').replace(/doi:\S+|https?:\/\/\S+/g, ' ');
});

test('1 · formato: en español coma decimal y punto de miles, en inglés lo contrario; código y JSON con punto', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    for (const n of [1, 2, 3]) {
      await goStage(page, n); await settle(page, 400);
      await page.evaluate(() => document.querySelectorAll('#work2d details').forEach(d => { d.open = true; }));
      const txt = await textoVisible(page);
      assert.deepEqual(cifrasMal(txt, lang), [], `${lang}, módulo ${n}: cifras con el separador del otro idioma`);
      if (n === 2) {
        const out = await page.$eval('#m1-out', e => e.textContent);
        if (lang === 'es') { assert.match(out, /\d,\d+ GB/, 'ES: el tamaño debe llevar coma decimal'); assert.match(out, /(?<!\d)1\.452(?!\d)/, 'ES: los campos deben llevar punto de miles'); }
        else { assert.match(out, /\d\.\d+ GB/, 'EN: el tamaño debe llevar punto decimal'); assert.match(out, /(?<!\d)1,452(?!\d)/, 'EN: los campos deben llevar coma de miles'); }
        // el bloque de código sigue con punto en los dos idiomas
        const code = await page.$eval('#m1-sec-code pre', e => e.textContent);
        assert.match(code, /mpp = \(0\.25, 0\.25\)/, `${lang}: el bloque de código debe usar punto`);
        assert.doesNotMatch(code, /\d,\d/, `${lang}: el bloque de código no lleva coma decimal`);
        // el perfil JSON exportable sigue con punto
        await page.evaluate(() => document.querySelector('[data-action="m1-profile-export"]').click()); await settle(page, 150);
        const json = await page.$eval('#m1-profile-json', e => e.value);
        assert.ok(JSON.parse(json), 'el perfil debe ser JSON válido'); assert.match(json, /0\.25/, `${lang}: el JSON debe llevar 0.25 con punto`);
      }
      if (n === 3) {
        const code = await page.$$eval('#m2-sec-code pre', es => es.map(e => e.textContent).join('\n'));
        assert.doesNotMatch(code, /\d,\d{2}/, `${lang}: el código de M2 no lleva coma decimal`);
      }
    }
    // control negativo: una cifra con el separador del otro idioma, puesta en el Taller, se detecta
    await page.evaluate(l => { const p = document.createElement('p'); p.id = 'neg-cifra'; p.textContent = l === 'es' ? 'Un parche a 0.25 µm/px' : 'A patch at 0,25 µm/px'; document.getElementById('work2d').prepend(p); }, lang);
    assert.equal(cifrasMal(await textoVisible(page), lang).length, 1, `control negativo ${lang}: la cifra mal escrita no se detectó`);
    await page.evaluate(() => document.getElementById('neg-cifra').remove());
    noErrors(log, `formato ${lang}`); await page.close();
  }
  // control negativo del detector con textos fijos
  assert.deepEqual(cifrasMal('10.8 GB · 1.452 campos', 'es'), ['10.8']);
  assert.deepEqual(cifrasMal('10,8 GB · 1,452 fields', 'en'), ['10,8']);
  assert.deepEqual(cifrasMal('10,8 GB · 1.452 campos · 120.000 × 80.000 px', 'es'), []);
});

/* ---------------------------------------------------------------- 5. Sin compresión */
/** Fila de tamaño de las Salidas de M1: la de "Tamaño comprimido"; vacía si no hay compresión */
const filaTamano = page => page.evaluate(() => {
  const tr = [...document.querySelectorAll('#m1-out tr')].find(r => /comprimid|compressed|compresión|compression/i.test(r.cells[0] ? r.cells[0].textContent : '') && !/sin comprimir|uncompressed/i.test(r.cells[0].textContent));
  return tr ? tr.textContent.replace(/\s+/g, ' ').trim() : '';
});
const conRazon = s => /1:1|raz[oó]n|ratio/i.test(s);

test('5 · sin compresión: ninguna fila repite el tamaño, no se muestra una razón y la advertencia no la menciona; con sin pérdida y con pérdida sí aparecen', async () => {
  const tamanos = page => page.$$eval('#m1-out tbody tr', f => f.map(r => (/[\d.,]+ [MGT]B/.exec(r.cells[1].textContent) || [''])[0]).filter(Boolean)), aviso = page => page.$eval('#m1-out-warn', e => e.textContent), habla = s => /compresi|compression/i.test(s);
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2); await settle(page, 300);
    await setState(page, 'm1.compression', 'none'); await settle(page, 300);
    assert.equal((await tamanos(page)).length, 1, `${lang}: el tamaño debe aparecer una vez`); assert.equal(await filaTamano(page), '', `${lang}: queda la fila del tamaño comprimido`);
    assert.equal(conRazon(await page.$eval('#m1-out', e => e.textContent)), false); assert.equal(habla(await aviso(page)), false, `${lang}: la advertencia habla de una compresión que no hay`); assert.ok((await aviso(page)).length > 40);
    assert.match(await page.$eval('#m1-out', e => e.textContent), lang === 'es' ? /sin compresión, es lo que ocupa el archivo/ : /no compression, this is what the file takes up/);
    for (const k of ['lossless', 'lossy']) {
      await setState(page, 'm1.compression', k); await settle(page, 400);
      const fila = await filaTamano(page);
      assert.ok(conRazon(fila), `${lang} ${k}: la fila debe mostrar la razón medida: ${fila}`);
      assert.match(fila, /\d:1/); assert.equal((await tamanos(page)).length, 2, 'control negativo: con compresión hay dos tamaños'); assert.ok(habla(await aviso(page)), 'control negativo: con compresión la advertencia sí la menciona');
    }
    // control negativo: el texto de la versión anterior se señala
    assert.equal(conRazon('Tamaño comprimido 10.80 GB razón ilustrativa 1:1'), true);
    assert.equal(conRazon('Compressed size 10.80 GB illustrative ratio 1:1'), true);
    noErrors(log, `sin compresión ${lang}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 2. M0: un solo recorrido, un solo aviso, sin "provisional" */
/** Listas del Taller (las más internas) que repiten la cadena M1, M2, E2 a E5 */
const recorridos = page => page.evaluate(() => [...document.querySelectorAll('#work2d ol, #work2d ul')]
  .filter(l => /M1[\s\S]*M2[\s\S]*E2[\s\S]*E3[\s\S]*E4[\s\S]*E5/.test(l.textContent))
  .filter((l, _, all) => !all.some(o => o !== l && l.contains(o))).length);
const avisos = page => page.evaluate(() => document.querySelectorAll('#work2d .sim-tag').length);
const provisionales = page => page.evaluate(() => {
  const w = document.getElementById('work2d'), out = [];
  const tw = document.createTreeWalker(w, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const p = n.parentElement; if (p && p.getClientRects().length && /provisional/i.test(n.textContent)) out.push(n.textContent.trim()); }
  w.querySelectorAll('[aria-label],[title]').forEach(e => { const v = (e.getAttribute('aria-label') || '') + (e.getAttribute('title') || ''); if (/provisional/i.test(v)) out.push(v); });
  return out;
});

test('2 · M0: un solo recorrido (el mapa), un solo aviso de simulado y ninguna palabra "provisional"', async () => {
  for (const lang of LANGS) for (const [w, h] of [[1440, 900], [768, 1024]]) {
    const { page, log } = await openPage(browser, srv.url, { lang, width: w, height: h });
    await goStage(page, 1); await settle(page, 300);
    assert.equal(await recorridos(page), 1, `${lang}/${w}: debe haber un solo recorrido M1, M2, E2 a E5`);
    assert.equal(await page.evaluate(() => !!document.querySelector('.m0-flow') && /M1[\s\S]*E5/.test(document.querySelector('.m0-flow').textContent)), true, `${lang}/${w}: el recorrido debe ser el mapa`);
    assert.equal(await avisos(page), 1, `${lang}/${w}: debe haber un solo aviso de simulado`);
    assert.equal(await page.evaluate(() => !!document.querySelector('.m0c-note .sim-tag') && !!document.querySelector('.m0c-note [data-action="m0-about"]')), true, `${lang}/${w}: el aviso que queda es la franja con el enlace a "Acerca de"`);
    for (const c of ['none', 'scanner', 'blur']) { await setState(page, 'm0.cause', c); await settle(page, 150); assert.deepEqual(await provisionales(page), [], `${lang}/${w}/${c}: texto "provisional" visible`); }
    // controles negativos: la fila repetida, un segundo aviso y la palabra "provisional" se detectan
    await page.evaluate(() => { const c = document.querySelector('.m0-flow').cloneNode(true); c.id = 'neg-ruta'; document.getElementById('m0-sec-cover').appendChild(c); });
    assert.equal(await recorridos(page), 2, 'control negativo: la fila repetida no se detectó');
    await page.evaluate(() => { document.getElementById('neg-ruta').remove(); const p = document.createElement('p'); p.id = 'neg-aviso'; p.innerHTML = '<span class="sim-tag">simulado</span> Todo es sintético'; document.getElementById('m0-sec-real').prepend(p); });
    assert.equal(await avisos(page), 2, 'control negativo: el segundo aviso no se detectó');
    await page.evaluate(() => { document.getElementById('neg-aviso').remove(); const s = document.createElement('span'); s.id = 'neg-prov'; s.textContent = 'provisional'; document.querySelector('.m0-node[data-value="qc-tiling"]').appendChild(s); });
    assert.equal((await provisionales(page)).length, 1, 'control negativo: "provisional" no se detectó');
    await page.evaluate(() => document.getElementById('neg-prov').remove());
    noErrors(log, `recorrido ${lang} ${w}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 3. Abrir el módulo desde el mapa */
/** Qué ofrece el eslabón elegido: en la franja bajo el mapa, botón de abrir con su texto o la etiqueta "En camino" (desde la v2.0b3; antes, en el Apoyo);
 * en su tema del Apoyo, qué entra, qué sale y qué falla */
const panelEslabon = page => page.evaluate(() => {
  const b = document.getElementById('m0-live');
  const kv = document.getElementById('apoyo-body').querySelector('.w2-kv'), btn = b.querySelector('[data-jump]'), soon = b.querySelector('.m0-soon-pill');
  return { kv: kv ? kv.querySelectorAll('dt').length : 0, btn: btn ? { jump: btn.dataset.jump, text: btn.textContent.replace(/\s+/g, ' ').trim() } : null, soon: soon ? soon.textContent.trim() : null };
});

test('3 · abrir módulo desde el mapa: M1 muestra "Abrir M1" con el tiempo del registro y lo abre; E2 muestra "En camino" sin botón; elegir un eslabón no cambia el fallo', async () => {
  for (const lang of LANGS) for (const [w, h] of [[1440, 900], [1351, 520]]) {
    const { page, log } = await openPage(browser, srv.url, { lang, width: w, height: h });
    await goStage(page, 1); await settle(page, 300);
    const reg = await page.evaluate(() => Object.fromEntries(window.__pdia.MODULES.map(m => [m.id, { code: m.code, min: m.minutes }])));
    await setState(page, 'm0.cause', 'blur'); await settle(page, 200);
    const estados = () => page.$$eval('.m0-node', ns => ns.map(n => n.dataset.st).join(','));
    const antes = await estados();
    await page.click('.m0-node[data-value="scanner"]'); await settle(page, 300);
    let p = await panelEslabon(page);
    assert.equal(p.kv, 3, `${lang}/${w}: el panel debe decir qué entra, qué sale y qué falla`);
    assert.ok(p.btn && p.btn.jump === 'scanner', `${lang}/${w}: falta el botón para abrir M1`);
    assert.match(p.btn.text, new RegExp(`^${lang === 'es' ? 'Abrir' : 'Open'} M1 · ${reg.scanner.min} min$`), `${lang}/${w}: texto del botón: ${p.btn.text}`);
    assert.equal(p.soon, null);
    // elegir un eslabón no abre el módulo ni cambia el fallo inyectado
    assert.equal(await page.evaluate(() => window.__pdia.state.stage), 1, `${lang}/${w}: elegir el eslabón no debe abrir el módulo`);
    assert.equal(await page.evaluate(() => window.__pdia.state.m0.cause), 'blur'); assert.equal(await estados(), antes, `${lang}/${w}: elegir un eslabón cambió el fallo`);
    assert.ok(antes.includes('entry'), `${lang}/${w}: el fallo inyectado debe marcar su entrada`);
    // M2 también tiene módulo
    await page.click('.m0-node[data-value="wsi-pyramid"]'); await settle(page, 300);
    p = await panelEslabon(page); assert.ok(p.btn && p.btn.jump === 'wsi-pyramid' && p.btn.text.includes(`${reg['wsi-pyramid'].min} min`), `${lang}/${w}: M2 sin botón o sin tiempo`);
    // E2: "En camino" y ningún botón de abrir
    await page.click('.m0-node[data-value="qc-tiling"]'); await settle(page, 300);
    p = await panelEslabon(page);
    assert.equal(p.btn, null, `${lang}/${w}: E2 no debe ofrecer abrir el módulo`); assert.equal(p.soon, lang === 'es' ? 'En camino' : 'Coming next');
    assert.equal(p.kv, 3);
    // control negativo: un botón de abrir en la franja de E2 se detecta
    await page.evaluate(() => { const b = document.createElement('button'); b.id = 'neg-jump'; b.dataset.jump = 'qc-tiling'; b.textContent = 'Abrir E2'; document.getElementById('m0-live').appendChild(b); });
    assert.notEqual((await panelEslabon(page)).btn, null, 'control negativo: el botón de E2 no se detectó');
    await page.evaluate(() => document.getElementById('neg-jump').remove());
    // el clic en "Abrir M1" abre M1
    await page.click('.m0-node[data-value="scanner"]'); await settle(page, 300);
    await page.click('#m0-live [data-jump="scanner"]'); await settle(page, 400);
    assert.equal(await page.evaluate(() => window.__pdia.state.stage), 2, `${lang}/${w}: "Abrir M1" no abre M1`);
    noErrors(log, `abrir ${lang} ${w}`); await page.close();
  }
});

/* ---------------------------------------------------------------- 4. Cajas del mapa */
/** Alto de cada caja y texto recortado (scrollHeight o scrollWidth mayor que el área visible, en la caja o en sus textos) */
const cajas = page => page.$$eval('.m0-node', ns => ns.map(n => ({
  h: Math.round(n.getBoundingClientRect().height),
  recorte: [n, ...n.querySelectorAll('span')].some(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)
})));

test('4 · cajas del mapa: 130 px o menos a 1440 x 900 sin recortar texto; M0 baja al menos 80 px; a 1351 x 520 el botón y el primer eslabón se ven sin desplazar', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang, width: 1440, height: 900 });
    await goStage(page, 1); await settle(page, 300);
    for (const c of ['none', 'blur']) {
      await setState(page, 'm0.cause', c); await settle(page, 200);
      const cs = await cajas(page);
      assert.equal(cs.length, 6);
      assert.ok(cs.every(x => x.h <= 130), `${lang}/${c}: cajas de ${cs.map(x => x.h)} px`);
      assert.ok(cs.every(x => !x.recorte), `${lang}/${c}: texto recortado en una caja`);
    }
    await setState(page, 'm0.cause', 'none'); await settle(page, 200);
    const alto = await page.evaluate(() => document.getElementById('work2d').scrollHeight);
    assert.ok(alto <= 1077 - 80, `${lang}: M0 mide ${alto} px a 1440 x 900 (antes 1 077)`);
    // controles negativos: cajas de 170 px y una caja que recorta su texto se señalan
    await page.evaluate(() => document.querySelectorAll('.m0-node').forEach(n => { n.style.minHeight = '170px'; }));
    assert.ok((await cajas(page)).some(x => x.h > 130), 'control negativo: las cajas de 170 px no se señalaron');
    await page.evaluate(() => document.querySelectorAll('.m0-node').forEach(n => { n.style.minHeight = ''; }));
    await page.evaluate(() => { const s = document.querySelector('.m0-node .m0-short'); s.style.display = 'block'; s.style.height = '6px'; s.style.overflow = 'hidden'; });
    assert.ok((await cajas(page)).some(x => x.recorte), 'control negativo: el texto recortado no se señaló');
    noErrors(log, `cajas ${lang}`); await page.close();
  }
  for (const lang of LANGS) {
    for (const [w, h] of [[768, 1024], [1920, 1080], [2560, 1440]]) {
      const { page, log } = await openPage(browser, srv.url, { lang, width: w, height: h });
      await goStage(page, 1); await settle(page, 300);
      assert.ok((await cajas(page)).every(x => !x.recorte), `${lang}/${w}: texto recortado en una caja`);
      noErrors(log, `cajas ${lang} ${w}`); await page.close();
    }
    const { page, log } = await openPage(browser, srv.url, { lang, width: 1351, height: 520 });
    await goStage(page, 1); await settle(page, 300);
    const v = await page.evaluate(() => {
      const wk = document.getElementById('work2d').getBoundingClientRect(), dentro = s => { const b = document.querySelector(s).getBoundingClientRect(); return b.top >= wk.top - 1 && b.bottom <= wk.bottom + 1 && b.height > 0; };
      return { scroll: document.getElementById('work2d').scrollTop, go: dentro('.m0c-go'), nodo: dentro('.m0-node[data-value="scanner"]') };
    });
    assert.equal(v.scroll, 0);
    assert.ok(v.go && v.nodo, `${lang}: a 1351 x 520 el botón (${v.go}) y el primer eslabón (${v.nodo}) deben verse sin desplazar`);
    noErrors(log, `1351 ${lang}`); await page.close();
  }
});
