/* Fragmentos de la suite (v2.0b3, 3.0): ninguna prueba se pierde ni se repite al repartirla en trabajos paralelos.
 * Se cuentan las pruebas que registra cada archivo (no los archivos): la suma de los fragmentos debe ser el total de la suite. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { repartir, leerFragmento, revisarReparto, unitarias, navegador, contarPruebas, PESOS } from '../lib/fragmentos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const todos = [...unitarias(), ...navegador()];
/* Se cuenta dentro de las pruebas y no al cargar el archivo: el contador carga también este archivo */
let memo = null; const contar = () => (memo ||= contarPruebas(todos));

test('fragmentos: de 1 a 6, la suma de pruebas es el total, sin repetir ni omitir ningún archivo de la carpeta tests/', () => {
  const cuenta = contar(), enDisco = readdirSync(join(ROOT, 'tests'), { recursive: true }).map(f => 'tests/' + String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.test.mjs')).sort();
  assert.deepEqual([...todos].sort(), enDisco, 'hay archivos de prueba en disco que la suite no corre');
  assert.ok(todos.every(f => cuenta[f] > 0), `archivos sin pruebas registradas: ${todos.filter(f => !cuenta[f])}`);
  for (let n = 1; n <= 6; n++) {
    const frag = repartir(n);
    assert.deepEqual(revisarReparto(frag, todos, cuenta), [], `reparto en ${n}`);
    assert.ok(frag.every(f => f.navegador.length > 0), `reparto en ${n}: hay un fragmento vacío`);
    assert.deepEqual(frag.map(f => f.unitarias.length > 0), frag.map((_, i) => i === 0), 'las unitarias van solo en el primero');
  }
});

test('fragmentos: controles negativos, un archivo que falta, uno repetido y uno inventado se señalan', () => {
  const cuenta = contar(), quitar = repartir(3); const f = quitar[1].navegador.pop();
  const p = revisarReparto(quitar, todos, cuenta);
  assert.ok(p.some(x => x.includes(f) && x.includes('0 veces')) && p.some(x => x.includes('suman')), `no se señaló que falta ${f}: ${p}`);
  const repetir = repartir(3); repetir[0].navegador.push(repetir[2].navegador[0]);
  assert.ok(revisarReparto(repetir, todos, cuenta).some(x => x.includes('2 veces')), 'no se señaló el archivo repetido');
  const inventar = repartir(3); inventar[0].navegador.push('tests/no-existe.test.mjs');
  assert.ok(revisarReparto(inventar, todos, cuenta).some(x => x.includes('no existe')), 'no se señaló el archivo inventado');
});

test('fragmentos: el argumento se lee bien y uno mal escrito es un error, no una suite recortada', () => {
  assert.equal(leerFragmento([]), null); assert.deepEqual(leerFragmento(['--shard=2/3']), { i: 2, n: 3 });
  for (const mal of ['--shard', '--shard=', '--shard=0/3', '--shard=4/3', '--shard=1', '--shard=a/b', '--shard=1/0']) assert.throws(() => leerFragmento([mal]), /no válido/, mal);
});

test('fragmentos: la matriz de Actions pide todos los fragmentos de su total, y compilar y desplegar dependen de ella', () => {
  const yml = readFileSync(join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
  const lista = /fragmento:\s*\[([\d,\s]+)\]/.exec(yml), total = /--shard=\$\{\{ matrix\.fragmento \}\}\/(\d+)/.exec(yml);
  assert.ok(lista && total, 'el flujo no usa la matriz de fragmentos');
  assert.deepEqual(lista[1].split(',').map(Number), Array.from({ length: +total[1] }, (_, i) => i + 1), 'la matriz no cubre todos los fragmentos');
  assert.match(yml, /build:\s*\n\s*needs: test\b/); assert.match(yml, /deploy:\s*\n\s*needs: build\b/);
  for (const f of Object.keys(PESOS)) assert.ok(todos.includes(`tests/${f}.test.mjs`), `PESOS nombra un archivo que no existe: ${f}`);
});
