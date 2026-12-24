/* M1 · geometría de la muestra sobre el portaobjetos (src/modules/scanner/muestra.js), sin navegador */
import test from 'node:test';
import assert from 'node:assert/strict';
import { VIDRIO_MM, TEJIDO_MM, CENTRO_MM, AREA_MAX, areaDibujada, recuadro, esCorte } from '../../src/modules/scanner/muestra.js';

const FIN_ETIQUETA = 12, dentro = r => r.x > FIN_ETIQUETA && r.y >= 0 && r.x + r.w <= VIDRIO_MM.w && r.y + r.h <= VIDRIO_MM.h;
test('el área y el tejido quedan dentro del portaobjetos y fuera de la etiqueta, con cualquier tamaño escrito', () => {
  for (const w of [0.5, 1, 15, 40, 48, 60, 500]) for (const h of [0.5, 1, 15, 20, 22, 25, 500]) { const r = recuadro(areaDibujada({ w, h })); assert.ok(dentro(r), `${w} x ${h}: ${JSON.stringify(r)}`); assert.ok(r.w <= AREA_MAX.w && r.h <= AREA_MAX.h); }
  assert.ok(dentro({ x: CENTRO_MM.x - TEJIDO_MM.w / 2, y: CENTRO_MM.y - TEJIDO_MM.h / 2, ...TEJIDO_MM }));
  assert.ok(!dentro(recuadro({ w: 70, h: 10 })) && !dentro(recuadro({ w: 10, h: 30 })), 'control negativo: un recuadro que se sale debe señalarse');
});
test('un área que no es un número positivo no se dibuja; el tejido cabe en un casete y su textura no se deforma (2:1)', () => {
  for (const a of [{ w: 0, h: 5 }, { w: -3, h: 5 }, { w: NaN, h: 5 }, { w: undefined, h: 5 }]) assert.equal(areaDibujada(a), null);
  const cabe = r => r.w <= 30 && r.h <= 26;   // interior de un casete histológico estándar, en mm (Ted Pella; ver muestra.js)
  assert.ok(cabe(TEJIDO_MM)); assert.ok(!cabe({ w: 40, h: 20 }), 'control negativo: el tamaño anterior no cabe en un casete');
  assert.equal(TEJIDO_MM.w / TEJIDO_MM.h, 2); assert.deepEqual(['he', 'pap', 'ihc'].map(esCorte), [true, false, true]);
});
