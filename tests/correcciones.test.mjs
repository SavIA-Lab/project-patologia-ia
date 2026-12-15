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
/** Fila de tamaño de las Salidas de M1: la de "Tamaño comprimido" o, sin compresión, la que la reemplaza */
const filaTamano = page => page.evaluate(() => {
  const tr = [...document.querySelectorAll('#m1-out tr')].find(r => /comprimid|compressed|compresión|compression/i.test(r.cells[0] ? r.cells[0].textContent : '') && !/sin comprimir|uncompressed/i.test(r.cells[0].textContent));
  return tr ? tr.textContent.replace(/\s+/g, ' ').trim() : '';
});
const conRazon = s => /1:1|raz[oó]n|ratio/i.test(s);

test('5 · sin compresión: la fila de tamaño no muestra razón ni 1:1; con sin pérdida y con pérdida sí muestra la razón medida', async () => {
  for (const lang of LANGS) {
    const { page, log } = await openPage(browser, srv.url, { lang });
    await goStage(page, 2); await settle(page, 300);
    await setState(page, 'm1.compression', 'none'); await settle(page, 300);
    const none = await filaTamano(page);
    assert.ok(none, `${lang}: falta la fila de tamaño con "Sin compresión"`);
    assert.equal(conRazon(none), false, `${lang}: con "Sin compresión" la fila muestra una razón: ${none}`);
    assert.match(none, lang === 'es' ? /sin compresión/i : /no compression/i);
    const raw = await page.evaluate(() => [...document.querySelectorAll('#m1-out tr')].map(r => r.cells[1] ? r.cells[1].textContent.trim() : ''));
    assert.ok(raw.filter(v => none.includes(v.split(' ')[0])).length >= 2, `${lang}: el tamaño debe ser el mismo que el sin comprimir`);
    for (const k of ['lossless', 'lossy']) {
      await setState(page, 'm1.compression', k); await settle(page, 400);
      const fila = await filaTamano(page);
      assert.ok(conRazon(fila), `${lang} ${k}: la fila debe mostrar la razón medida: ${fila}`);
      assert.match(fila, /\d:1/);
    }
    // control negativo: el texto de la versión anterior se señala
    assert.equal(conRazon('Tamaño comprimido 10.80 GB razón ilustrativa 1:1'), true);
    assert.equal(conRazon('Compressed size 10.80 GB illustrative ratio 1:1'), true);
    noErrors(log, `sin compresión ${lang}`); await page.close();
  }
});
