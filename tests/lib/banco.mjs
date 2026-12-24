/* Ayudantes para medir lo que se ve del Taller y la proximidad de un banco, en escritorio (ventana con desplazamiento propio) y en pantallas estrechas
   (D49: el Taller fluye en la página y la página es el único desplazamiento). */
import assert from 'node:assert/strict';
import { settle } from './harness.mjs';

/** Zona visible del Taller: en escritorio, el área de trabajo sobre la barra Anterior/Siguiente; en estrecho, de las pestañas fijas (y el índice de secciones,
 * que va pegado bajo ellas) a la barra pegada abajo. */
export const areaVisible = page => page.evaluate(() => {
  const bar = document.querySelector('#cam-controls').getBoundingClientRect(), narrow = innerWidth <= 980;
  const idx = document.getElementById('indice');
  if (narrow) return { narrow, top: Math.max(document.querySelector('#stage-nav').getBoundingClientRect().bottom, idx && !idx.hidden ? idx.getBoundingClientRect().bottom : 0), bottom: Math.min(innerHeight, bar.top) };
  const a = document.getElementById('work2d').getBoundingClientRect();
  return { narrow, top: a.top, bottom: Math.min(a.bottom, bar.top) };
});

/** Lleva el elemento `id` al inicio de la zona visible (a 8 px del borde superior) */
export const llevarAlInicio = (page, id) => page.evaluate(i => {
  const e = document.getElementById(i), w = document.getElementById('work2d');
  if (innerWidth <= 980) { const top = document.querySelector('#stage-nav').getBoundingClientRect().bottom + (document.getElementById('indice').hidden ? 0 : document.getElementById('indice').offsetHeight); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - top - 8); }
  else w.scrollTop = e.offsetTop - 8;
}, id).then(() => settle(page, 300));

/** Proximidad del banco (diseno-ux.md, sección 10, punto 3): con el banco al inicio de la vista, el simulador cabe entero, el primer control se ve y la distancia
 * entre controles y simulador es menor de 24 px (horizontal en dos columnas, vertical en una); en estrecho la predicción va antes del simulador; al recorrer hasta
 * el último control, el simulador sigue a la vista, fijo bajo las pestañas en estrecho. */
export async function proximidad(page, id, tag) {
  await llevarAlInicio(page, id);
  const ar = await areaVisible(page);
  const g = await page.evaluate(i => {
    const q = s => { const e = document.querySelector(s.split(',').map(x => `#${i} ${x.trim()}`).join(',')); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
    return { ctl: q('.banco-controls'), sim: q('.banco-simwrap'), pred: q('.banco-predict'), first: q('.banco-controls input, .banco-controls button') };
  }, id);
  assert.ok(g.sim.top >= ar.top - 0.5 && g.sim.bottom <= ar.bottom + 0.5, `${tag}: el simulador no cabe entero en el área visible (${Math.round(g.sim.top)}-${Math.round(g.sim.bottom)} de ${Math.round(ar.top)}-${Math.round(ar.bottom)})`);
  assert.ok(g.first.top >= ar.top && g.first.bottom <= ar.bottom + 0.5, `${tag}: el primer control no se ve a la vez que el simulador`);
  const side = g.ctl.left >= g.sim.right - 0.5 || g.sim.left >= g.ctl.right - 0.5;
  const gap = side ? Math.max(g.ctl.left - g.sim.right, g.sim.left - g.ctl.right) : g.ctl.top - g.sim.bottom;
  assert.ok(gap >= -0.5 && gap < 24, `${tag}: distancia entre controles y simulador ${Math.round(gap)} px (${side ? 'columnas' : 'apilados'})`);
  if (ar.narrow && g.pred) assert.ok(g.pred.bottom <= g.sim.top + 0.5, `${tag}: la predicción debe ir antes del simulador en pantallas estrechas`);
  // si todos los controles ya caben a la vez con el simulador, no hay nada que recorrer
  if (g.ctl.bottom <= ar.bottom + 0.5) return { side, gap };
  // hasta el último control, con el simulador a la vez
  await page.evaluate((i, narrow, areaBottom) => {
    const c = [...document.querySelectorAll(`#${i} .banco-controls input, #${i} .banco-controls button`)].filter(e => e.offsetParent).pop();
    if (narrow) window.scrollBy(0, c.getBoundingClientRect().bottom - areaBottom + 4); else c.scrollIntoView({ block: 'end' });
  }, id, ar.narrow, ar.bottom); await settle(page, 250);
  const g2 = await page.evaluate(i => { const s = document.querySelector(`#${i} .banco-simwrap`).getBoundingClientRect(), c = [...document.querySelectorAll(`#${i} .banco-controls input, #${i} .banco-controls button`)].filter(e => e.offsetParent).pop().getBoundingClientRect(); return { s: [s.top, s.bottom], c: [c.top, c.bottom] }; }, id);
  const ar2 = await areaVisible(page);
  assert.ok(g2.s[0] >= ar2.top - 0.5 && g2.s[1] <= ar2.bottom + 0.5, `${tag}: el simulador no queda a la vista al recorrer los controles ${JSON.stringify(g2)}`);
  if (ar.narrow) {
    assert.ok(g2.c[0] >= g2.s[1] && g2.c[1] <= ar2.bottom + 0.5, `${tag}: el último control no se ve junto al simulador ${JSON.stringify(g2)}`);
    // el simulador queda fijo bajo las pestañas: se baja la página 60 px más allá de donde estaría sin fijarse y debe seguir arriba, entero
    // (se mide contra su `top` fijo: las pestañas aún pueden no haber llegado arriba si la cabecera sigue a la vista)
    await page.evaluate((i, d) => window.scrollBy(0, d - (parseFloat(getComputedStyle(document.querySelector(`#${i} .banco-simwrap`)).top) || 0)), id, g2.s[0] + 60); await settle(page, 250);
    const g3 = await page.evaluate(i => { const s = document.querySelector(`#${i} .banco-simwrap`).getBoundingClientRect(), b = document.querySelector(`#${i} .banco-body`).getBoundingClientRect(); return { top: s.top, bottom: s.bottom, bodyBottom: b.bottom }; }, id);
    const ar3 = await areaVisible(page);
    if (g3.bodyBottom > g3.bottom + 1) assert.ok(Math.abs(g3.top - ar3.top) <= 1.5 && g3.bottom <= ar3.bottom + 0.5, `${tag}: el simulador no queda fijo bajo las pestañas (${Math.round(g3.top)} frente a ${Math.round(ar3.top)})`);
  }
  return { side, gap };
}

/** ¿Hay una posición de desplazamiento en la que el simulador entero y todos los controles del banco `id` se ven a la vez? Empieza con el banco arriba y baja solo lo que falte
 * para el último de los dos. `css` permite deshacer una corrección (control negativo). La predicción no cuenta: se lee al entrar y va antes. */
export async function juntos(page, id, css = '') {
  await page.evaluate(c => { const s = document.createElement('style'); s.id = 'neg-juntos'; s.textContent = c; document.head.appendChild(s); }, css); await settle(page, 350);
  await llevarAlInicio(page, id);
  const medir = async () => { const a = await areaVisible(page); return { a, ...(await page.evaluate(i => { const r = s => { const q = document.querySelector(`#${i} ${s}`).getBoundingClientRect(); return [q.top, q.bottom]; }; return { sim: r('.banco-simwrap'), ctl: r('.banco-controls') }; }, id)) }; };
  const m = await medir(), falta = Math.max(m.sim[1], m.ctl[1]) - m.a.bottom + 2;
  if (falta > 0) { await page.evaluate((d, n) => { if (n) window.scrollBy(0, d); else document.getElementById('work2d').scrollTop += d; }, falta, m.a.narrow); await settle(page, 300); }
  const f = await medir(), dentro = ([y0, y1]) => y0 >= f.a.top - 1 && y1 <= f.a.bottom + 1;
  await page.evaluate(() => document.getElementById('neg-juntos').remove());
  return { ok: dentro(f.sim) && dentro(f.ctl), sim: [f.sim[0] - f.a.top, f.a.bottom - f.sim[1]].map(Math.round), ctl: [f.ctl[0] - f.a.top, f.a.bottom - f.ctl[1]].map(Math.round), bajado: Math.max(0, Math.round(falta)) };
}
