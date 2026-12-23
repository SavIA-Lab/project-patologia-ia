/* `npm test`: pruebas unitarias → compilación → pruebas de navegador. Se detiene en el primer fallo.
 *   node tests/run.mjs               toda la suite (como siempre)
 *   node tests/run.mjs --shard=1/3   un fragmento; los tres juntos son la suite completa, sin repetir ni omitir (tests/lib/fragmentos.mjs).
 *                                    Las unitarias corren solo en el fragmento 1.
 *   node tests/run.mjs --contar      cuántas pruebas hay en cada fragmento, sin ejecutarlas (con --shard=1/n reparte en n)
 * CONCURRENCIA=1 corre los archivos de navegador de uno en uno. */
import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerFragmento, repartir, unitarias, navegador, revisarReparto, contarPruebas } from './lib/fragmentos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), argv = process.argv.slice(2), t0 = Date.now();
let sh; try { sh = leerFragmento(argv); } catch (e) { console.error(e.message); process.exit(2); }
const run = (label, cmd, args) => {
  console.log(`\n▶ ${label}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) { console.error(`\n✖ Falló: ${label}`); process.exit(r.status || 1); }
};
const suma = (archivos, cuenta) => archivos.reduce((s, f) => s + cuenta[f], 0);

if (argv.includes('--contar')) {
  const n = sh ? sh.n : 3, todos = [...unitarias(), ...navegador()], cuenta = contarPruebas(todos), frag = repartir(n);
  frag.forEach((f, i) => console.log(`Fragmento ${i + 1}/${n}: ${suma(f.unitarias, cuenta)} unitarias y ${suma(f.navegador, cuenta)} de navegador (${[...f.unitarias, ...f.navegador].map(x => `${x.split('/').pop().replace('.test.mjs', '')} ${cuenta[x]}`).join(', ')})`));
  console.log(`Total: ${suma(unitarias(), cuenta)} unitarias y ${suma(navegador(), cuenta)} de navegador`);
  const p = revisarReparto(frag, todos, cuenta); p.forEach(x => console.error(`✖ ${x}`)); process.exit(p.length ? 1 : 0);
}

const parte = sh ? repartir(sh.n)[sh.i - 1] : { unitarias: unitarias(), navegador: navegador() }, tag = sh ? ` · fragmento ${sh.i} de ${sh.n}` : '';
if (parte.unitarias.length) run(`Pruebas unitarias${tag}`, process.execPath, ['--test', ...parte.unitarias]);
/* Cada archivo de navegador abre su propio servidor y su propio navegador, así que corren en paralelo (D34) */
if (parte.navegador.length) {
  run('Compilación (npm run build)', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build']);
  const CONC = process.env.CONCURRENCIA || String(Math.min(parte.navegador.length, Math.max(1, availableParallelism())));
  run(`Pruebas de navegador${tag} (${parte.navegador.length} archivos, concurrencia ${CONC}): ${parte.navegador.join(', ')}`, process.execPath, ['--test', `--test-concurrency=${CONC}`, '--test-timeout=900000', ...parte.navegador]);
}
const s = Math.round((Date.now() - t0) / 1000), cuenta = contarPruebas([...parte.unitarias, ...parte.navegador]);
console.log(`\n✔ Todas las pruebas pasaron${tag}: ${suma(parte.unitarias, cuenta)} unitarias y ${suma(parte.navegador, cuenta)} de navegador en ${Math.floor(s / 60)} min ${s % 60} s`);
