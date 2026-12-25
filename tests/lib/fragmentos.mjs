/* Reparto de la suite en fragmentos que corren en trabajos paralelos (v2.0b3, D34 y D58).
 * Los archivos se leen de la carpeta tests/, no de una lista escrita a mano: un archivo nuevo entra solo y no se puede olvidar.
 * Las pruebas unitarias van completas en el fragmento 1. Los archivos de navegador se reparten por su duración medida: el más largo primero,
 * siempre al fragmento con menos carga. El resultado es el mismo en todos los equipos. */
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS = join(dirname(fileURLToPath(import.meta.url)), '..');
const pruebas = dir => readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort();
export const unitarias = () => pruebas(join(TESTS, 'unit')).map(f => `tests/unit/${f}`);
export const navegador = () => pruebas(TESTS).map(f => `tests/${f}`);

/** Segundos de cada archivo en 2 núcleos (suma de sus pruebas). Solo sirven para equilibrar: si falta uno, vale PESO_POR_DEFECTO. */
export const PESOS = { 'm1-rehecho': 225, 'browser-3': 195, 'browser-2': 99, 'marco-4': 215, 'm2-piramide': 135, 'm2-optica': 95, 'm2-parche': 125, 'pulido-v2b5': 190, 'deuda-v2b4': 62, 'm1-muestra': 17, 'marco-3': 84, defectos: 75, 'marco-2': 72, 'marco-1': 67, 'browser-1': 66, correcciones: 44 };
export const PESO_POR_DEFECTO = 120;
const peso = f => PESOS[f.replace(/^tests\/|\.test\.mjs$/g, '')] ?? PESO_POR_DEFECTO;

/** Divide los archivos de navegador en `n` fragmentos: [{ unitarias: [...], navegador: [...] }, ...] */
export function repartir(n, archivos = navegador()) {
  const frag = Array.from({ length: n }, (_, i) => ({ unitarias: i === 0 ? unitarias() : [], navegador: [], carga: 0 }));
  for (const f of [...archivos].sort((a, b) => peso(b) - peso(a) || a.localeCompare(b))) {
    const menor = frag.reduce((m, x) => (x.carga < m.carga ? x : m)); menor.navegador.push(f); menor.carga += peso(f);
  }
  return frag;
}

/** Lee `--shard=i/n`. Sin el argumento devuelve null (corre todo); con un valor que no sirve, lanza un error en vez de correr de menos. */
export function leerFragmento(argv) {
  const a = argv.find(x => x.startsWith('--shard')); if (!a) return null;
  const m = /^--shard=(\d+)\/(\d+)$/.exec(a), i = m ? +m[1] : 0, n = m ? +m[2] : 0;
  if (!m || i < 1 || n < 1 || i > n) throw new Error(`Fragmento no válido: "${a}". Uso: --shard=1/3 (de 1 a n).`);
  return { i, n };
}

/** Número de pruebas que registra cada archivo (rutas relativas a la raíz), sin ejecutarlas. Corre en un proceso aparte (contar.mjs). */
export const contarPruebas = archivos => JSON.parse(execFileSync(process.execPath, [join(TESTS, 'lib', 'contar.mjs'), ...archivos], { encoding: 'utf8' }));

/** Compara un reparto con la suite completa. `cuenta` da el número de pruebas de cada archivo. Devuelve los problemas encontrados (lista vacía = ninguno). */
export function revisarReparto(frag, todos, cuenta) {
  const vistos = frag.flatMap(f => [...f.unitarias, ...f.navegador]), problemas = [];
  for (const f of todos) { const k = vistos.filter(x => x === f).length; if (k !== 1) problemas.push(`${f}: aparece ${k} veces`); }
  for (const f of vistos) if (!todos.includes(f)) problemas.push(`${f}: no existe en la suite`);
  const suma = vistos.reduce((s, f) => s + (cuenta[f] || 0), 0), total = todos.reduce((s, f) => s + (cuenta[f] || 0), 0);
  if (suma !== total) problemas.push(`los fragmentos suman ${suma} pruebas y la suite tiene ${total}`);
  return problemas;
}
