/* Componente ProcesoPasos (src/ui/proceso-pasos.js), sin navegador: el paso activo sale del progreso, cada paso tiene su figura y su pie,
 * y una declaración mal hecha se rechaza. El uso real, con M1, se prueba en tests/m1-rehecho.test.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { procesoPasos, pasoEn } from '../../src/ui/proceso-pasos.js';
import { PASOS, UMBRAL } from '../../src/modules/scanner/pasos.js';

const TRES = [{ id: 'a', inicio: 0 }, { id: 'b', inicio: 0.25 }, { id: 'c', inicio: 0.75 }];
const textos = { progreso: () => 'Progreso', lista: () => 'Pasos', nombre: id => `Paso ${id}`, corto: id => id.toUpperCase(), cuenta: (n, total) => `${n} de ${total}` };
const base = extra => ({ id: 'x', path: 'x.progress', pasos: TRES, textos, figura: (id, av, cfg) => `<svg data-id="${id}" data-av="${av.toFixed(2)}" data-k="${cfg.k}"></svg>`, pie: (id, n, total) => `<b>${n}/${total}</b> ${id}`, ...extra });

test('pasoEn: cada progreso cae en un solo paso, el avance va de 0 a 1 y los extremos se recortan', () => {
  assert.deepEqual(pasoEn(TRES, 0), { i: 0, id: 'a', local: 0 });
  assert.deepEqual(pasoEn(TRES, 0.25), { i: 1, id: 'b', local: 0 });
  assert.deepEqual(pasoEn(TRES, 0.5), { i: 1, id: 'b', local: 0.5 });
  assert.deepEqual(pasoEn(TRES, 1), { i: 2, id: 'c', local: 1 });
  assert.deepEqual(pasoEn(TRES, -3), { i: 0, id: 'a', local: 0 }); assert.deepEqual(pasoEn(TRES, 9), { i: 2, id: 'c', local: 1 });
  assert.deepEqual(pasoEn(TRES, NaN), { i: 0, id: 'a', local: 0 });
  // los tramos de M1 (0-8, 8-16, 16-30, 30-80, 80-92 y 92-100 %) no se mueven al pasar por el componente
  const m1 = PASOS.map((id, i) => ({ id, inicio: UMBRAL[i] }));
  assert.deepEqual([0, 0.0799, 0.08, 0.16, 0.3, 0.6, 0.8, 0.92, 1].map(p => pasoEn(m1, p).id), ['obj', 'obj', 'cam', 'focus', 'capture', 'capture', 'stitch', 'color', 'color']);
  assert.ok(Math.abs(pasoEn(m1, 0.55).local - 0.5) < 1e-9);
});

test('ProcesoPasos: la estructura lleva un control por paso con su inicio, un solo progreso y la imagen derivada solo si se declara', () => {
  const h = procesoPasos(base()).html();
  assert.deepEqual([...h.matchAll(/data-set="x\.progress" data-value="([\d.]+)"/g)].map(m => +m[1]), [0, 0.25, 0.75]);
  assert.deepEqual([...h.matchAll(/id="x-st-(\w+)"/g)].map(m => m[1]), ['a', 'b', 'c']);
  assert.equal([...h.matchAll(/data-slider="x\.progress"/g)].length, 1);
  assert.ok(h.includes('id="x-fig"') && h.includes('id="x-fig-cap"') && h.includes('--pp-n:3'));
  assert.ok(!h.includes('<canvas'), 'sin imagen derivada no debe haber lienzo');
  const d = procesoPasos(base({ derivada: { aria: () => 'Imagen', ancho: 40, alto: 20, dibujar: () => '' } })).html();
  assert.match(d, /<canvas id="x-gen"[^>]*width="40" height="20"[^>]*aria-label="Imagen"/);
});

test('ProcesoPasos: figura, pie y cuenta salen del paso activo; con la misma entrada dan lo mismo', () => {
  const p = procesoPasos(base()), a = p.estado(0.5, { k: 7 }), b = p.estado(0.8, { k: 7 });
  assert.equal(a.figura, '<svg data-id="b" data-av="0.50" data-k="7"></svg>'); assert.equal(a.pie, '<b>2/3</b> b'); assert.equal(a.cuenta, '2 de 3');
  assert.notEqual(a.figura, b.figura); assert.equal(b.id, 'c');
  assert.deepEqual(p.estado(0.5, { k: 7 }), a);
});

test('ProcesoPasos: live marca un solo paso, no reescribe lo que no cambió y pone el pie que devuelve la imagen derivada', () => {
  const nodo = () => { const n = { dataset: {}, attrs: {}, clases: new Set(), escrituras: 0, textContent: '' }; let html = '';
    Object.defineProperty(n, 'innerHTML', { get: () => html, set: v => { html = v; n.escrituras++; } });
    n.classList = { toggle: (c, on) => (on ? n.clases.add(c) : n.clases.delete(c)) }; n.setAttribute = (k, v) => { n.attrs[k] = v; }; n.removeAttribute = k => { delete n.attrs[k]; }; return n; };
  const ids = ['x-fig', 'x-fig-cap', 'x-step-now', 'x-gen', 'x-gen-cap', 'x-st-a', 'x-st-b', 'x-st-c'], nodos = Object.fromEntries(ids.map(i => [i, nodo()])), antes = globalThis.document;
  globalThis.document = { getElementById: i => nodos[i] || null };
  try {
    const dibujado = [], p = procesoPasos(base({ derivada: { aria: () => 'I', ancho: 4, alto: 4, dibujar: (cv, prog, cfg) => { dibujado.push([cv === nodos['x-gen'], prog, cfg.k]); return `van ${prog}`; } } }));
    const actual = () => ['a', 'b', 'c'].filter(k => nodos[`x-st-${k}`].clases.has('cur') && nodos[`x-st-${k}`].attrs['aria-current'] === 'step');
    p.live(0.3, { k: 1 }); assert.deepEqual(actual(), ['b']); assert.equal(nodos['x-gen-cap'].textContent, 'van 0.3'); assert.equal(nodos['x-step-now'].textContent, '· 2 de 3');
    p.live(0.3, { k: 1 }); assert.equal(nodos['x-fig'].escrituras, 1, 'la figura se volvió a escribir sin cambios'); assert.equal(nodos['x-fig-cap'].escrituras, 1);
    p.live(0.9, { k: 1 }); assert.deepEqual(actual(), ['c']); assert.equal(nodos['x-fig'].escrituras, 2);
    assert.deepEqual(dibujado, [[true, 0.3, 1], [true, 0.3, 1], [true, 0.9, 1]]);
    // sin la estructura en la página (otro módulo a la vista) no hace nada
    delete nodos['x-fig']; assert.equal(p.live(0.1, { k: 1 }), null);
  } finally { globalThis.document = antes; }
});

test('ProcesoPasos: controles negativos, una declaración mal hecha lanza un error que dice qué falta', () => {
  assert.throws(() => procesoPasos(base({ id: '' })), /falta el id/);
  assert.throws(() => procesoPasos(base({ pasos: [TRES[0]] })), /al menos dos pasos/);
  assert.throws(() => procesoPasos(base({ pasos: [TRES[0], { id: 'a', inicio: 0.5 }] })), /mismo id/);
  for (const inicios of [[0.1, 0.5], [0, 0], [0, 1], [0, 0.6, 0.5], [0, undefined]]) assert.throws(() => procesoPasos(base({ pasos: inicios.map((inicio, i) => ({ id: `p${i}`, inicio })) })), /inicios/, `no rechazó ${inicios}`);
  assert.throws(() => procesoPasos(base({ figura: null })), /figura o el pie/);
});
