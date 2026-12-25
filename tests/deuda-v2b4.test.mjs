/* v2.0b4, entrega A · deuda corta: la página no salta cuando llega un resultado que tarda, y "µm" no se escribe en mayúsculas automáticas.
 * Se mira lo que una persona ve y cada prueba lleva control negativo (D46). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startServer, launch, openPage, goStage, settle, setState, altoEstable, OUT } from './lib/harness.mjs';

let srv, browser;
before(async () => { mkdirSync(OUT, { recursive: true }); srv = await startServer(); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });
const noErrors = (log, what) => { assert.deepEqual(log.console, [], `${what}: errores de consola`); assert.deepEqual(log.pageErrors, [], `${what}: errores de página`); };

/** Alto del Taller de M1 mientras el códec trabaja y cuando llega el resultado. El códec se retrasa 1,2 s en su primera respuesta para poder medir entre medias. `css` quita la corrección. */
async function saltoDeM1(page, css = '') {
  await page.evaluate(c => { const s = document.createElement('style'); s.id = 'neg'; s.textContent = c; document.head.appendChild(s); }, css);
  await goStage(page, 2); await settle(page, 300);
  const alto = () => page.evaluate(() => ({ pagina: document.getElementById('work2d').scrollHeight, listo: document.getElementById('m1-sec-comp').dataset.ready, texto: document.getElementById('m1-cp-png-i').innerText }));
  const antes = await alto(); await altoEstable(page); const despues = await alto();
  await page.evaluate(() => document.getElementById('neg').remove()); return { antes, despues, salto: Math.abs(despues.pagina - antes.pagina) };
}
test('D1 · en M1 la página no cambia de alto cuando llega el resultado de la compresión (era la causa de la prueba inestable de la barra de navegación)', async () => {
  for (const [width, height] of [[768, 1024], [1351, 520], [1440, 900]]) for (const lang of ['es', 'en']) for (const css of width === 768 ? ['', '.m1-hueco>[aria-hidden]{display:none}'] : ['']) {
    const { page, log } = await openPage(browser, srv.url, { width, height, lang });
    await page.evaluate(() => { const f = HTMLCanvasElement.prototype.toBlob; let k = 0; HTMLCanvasElement.prototype.toBlob = function (cb, ...a) { f.call(this, b => setTimeout(() => cb(b), k++ ? 0 : 1200), ...a); }; });
    const r = await saltoDeM1(page, css), tag = `${width}/${lang}`;
    assert.equal(r.antes.listo, '', `${tag}: el resultado llegó antes de medir`); assert.ok(/^\d+$/.test(r.despues.listo), `${tag}: sin resultado`);
    if (css) assert.ok(r.salto > 20, `control negativo ${tag}: sin el sitio reservado la página debe saltar (salto ${r.salto} px)`);
    else { assert.ok(r.salto <= 1, `${tag}: la página salta ${r.salto} px`); assert.match(r.antes.texto, lang === 'es' ? /^Calculando/ : /^(Computing|Calculating|Working)/, `${tag}: se lee la cifra de relleno: "${r.antes.texto}"`); }
    noErrors(log, tag); await page.close();
  }
});

/** Textos visibles con "µ" (o la letra griega "μ") bajo mayúsculas automáticas: `text-transform` la convierte en "Μ" y "µm" se lee "MM" */
const microMayus = page => page.evaluate(() => {
  const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let vistos = 0;
  while (w.nextNode()) {
    const n = w.currentNode, e = n.parentElement; if (!/[\u00B5\u03BC]/.test(n.nodeValue) || !e || /^(SCRIPT|STYLE)$/.test(e.tagName) || !e.checkVisibility()) continue;
    vistos++; if (/uppercase|capitalize/.test(getComputedStyle(e).textTransform)) out.push(`${e.tagName.toLowerCase()}.${e.className}: "${n.nodeValue.trim().slice(0, 60)}"`);
  }
  return { out, vistos };
});
test('D2 · ningún texto visible con "µ" queda en mayúsculas automáticas, en los siete módulos, el Apoyo, las ayudas y el quiz (ES y EN, 3 modalidades)', async () => {
  for (const lang of ['es', 'en']) {
    const { page, log } = await openPage(browser, srv.url, { width: 1440, height: 900, lang }); let vistos = 0;
    const mirar = async tag => { const r = await microMayus(page); vistos += r.vistos; assert.deepEqual(r.out, [], `${lang}/${tag}: "µ" en mayúsculas automáticas`); };
    for (const m of ['he', 'pap', 'ihc']) {
      await setState(page, 'modality', m);
      for (let n = 1; n <= 7; n++) {
        await goStage(page, n); await page.evaluate(() => document.querySelectorAll('#work2d details').forEach(d => { d.open = true; })); await settle(page, 150); await mirar(`${m}/módulo ${n}`);
        if (m !== 'he' || n > 3) continue;
        for (const id of await page.$$eval('#apoyo-topic option', o => o.map(x => x.value))) { await page.evaluate(i => window.__pdia.ui.abrirTema(i), id); await mirar(`módulo ${n}, tema ${id}`); }
        for (let k = 0, t = await page.$$eval('#work2d .help', e => e.length); k < t; k++) { await page.evaluate(i => document.querySelectorAll('#work2d .help')[i].click(), k); await mirar(`módulo ${n}, ayuda ${k}`); }
        await page.keyboard.press('Escape');
      }
    }
    // con los campos de M2 en error, los avisos también se leen
    await goStage(page, 3); await setState(page, 'm2.nuc.mpp', 0.01); await setState(page, 'm2.mppSource', 'manual'); await settle(page, 200); await mirar('M2 con un valor no válido');
    await page.click('#btn-quiz'); await settle(page, 200); await mirar('quiz'); await page.keyboard.press('Escape');
    assert.ok(vistos > 300, `${lang}: el recorrido apenas encontró textos con "µ" (${vistos})`);
    // control negativo: una cabecera de tabla con la unidad y sin la regla debe señalarse
    await page.evaluate(() => { const t = document.createElement('table'); t.className = 'w2-table'; t.innerHTML = '<thead><tr><th>MPP (µm/px)</th></tr></thead>'; document.querySelector('#work2d').prepend(t); });
    assert.equal((await microMayus(page)).out.length, 1, 'control negativo: "µm" bajo mayúsculas automáticas debe señalarse');
    noErrors(log, `micras ${lang}`); await page.close();
  }
});
