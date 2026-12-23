/* ProcesoPasos: un proceso contado paso a paso (diseno-ux.md, sección 7). Un paso, una figura; un control de progreso que los recorre;
 * la lista de pasos, que también es un control, y una imagen derivada que crece con el progreso.
 *
 *   const proceso = procesoPasos({
 *     id,                      prefijo de los identificadores (`<id>-fig`, `<id>-st-<paso>`...) y de las clases por instancia (`<id>-step`)
 *     path,                    ruta del estado con el progreso, de 0 a 1
 *     pasos: [{ id, inicio }], pasos en orden; `inicio` es dónde empieza cada uno en el progreso (el primero en 0, crecientes, menores que 1)
 *     textos: { progreso(), lista(), nombre(paso), corto(paso), cuenta(n, total) },
 *     figura(paso, avance, cfg),  devuelve el SVG del paso (avance de 0 a 1 dentro de él)
 *     pie(paso, n, total),        devuelve el HTML del pie
 *     derivada: { aria(), ancho, alto, dibujar(lienzo, progreso, cfg) }   opcional: `dibujar` pinta el lienzo y devuelve el texto de su pie
 *   });
 *   proceso.html()                 estructura (va en la ranura `sim` de un banco)
 *   proceso.live(progreso, cfg)    actualiza figura, pie, lista e imagen sin volver a dibujar la estructura
 *   proceso.estado(progreso, cfg)  lo mismo como datos, sin tocar la página
 *
 * Los textos son funciones para que sigan al idioma vigente. Los estilos comunes son `.pp-*` (main.css). */
import { setText } from './dom.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Paso activo y avance dentro de él (0 a 1) para un progreso dado */
export function pasoEn(pasos, p) {
  const q = clamp(Number.isFinite(p) ? p : 0, 0, 1), fin = i => (i + 1 < pasos.length ? pasos[i + 1].inicio : 1);
  for (let i = 0; i < pasos.length; i++) if (q < fin(i)) return { i, id: pasos[i].id, local: (q - pasos[i].inicio) / (fin(i) - pasos[i].inicio) };
  return { i: pasos.length - 1, id: pasos[pasos.length - 1].id, local: 1 };
}

function revisar(id, pasos, figura, pie) {
  if (!id) throw new Error('ProcesoPasos: falta el id');
  if (!Array.isArray(pasos) || pasos.length < 2) throw new Error(`ProcesoPasos ${id}: hacen falta al menos dos pasos`);
  if (new Set(pasos.map(p => p.id)).size !== pasos.length) throw new Error(`ProcesoPasos ${id}: hay pasos con el mismo id`);
  if (pasos[0].inicio !== 0 || pasos.some((p, i) => !(p.inicio < 1) || (i > 0 && !(p.inicio > pasos[i - 1].inicio)))) throw new Error(`ProcesoPasos ${id}: los inicios deben empezar en 0, crecer y ser menores que 1`);
  if (typeof figura !== 'function' || typeof pie !== 'function') throw new Error(`ProcesoPasos ${id}: faltan la figura o el pie`);
}

export function procesoPasos({ id, path, pasos, textos, figura, pie, derivada = null }) {
  revisar(id, pasos, figura, pie);
  const n = pasos.length, $ = s => document.getElementById(`${id}-${s}`);

  const estado = (progreso, cfg) => { const a = pasoEn(pasos, progreso); return { ...a, figura: figura(a.id, a.local, cfg), pie: pie(a.id, a.i + 1, n), cuenta: textos.cuenta(a.i + 1, n) }; };

  const html = () => `<label class="w2-field banco-prog"><span>${textos.progreso()} <b data-valfor="${path}"></b> <span class="pp-now ${id}-now" id="${id}-step-now"></span></span><input type="range" min="0" max="1" step="0.01" data-slider="${path}" data-scale="1" aria-label="${textos.progreso()}"></label>
    <ol class="pp-steps ${id}-steps" style="--pp-n:${n}" aria-label="${textos.lista()}">${pasos.map((p, i) => `<li><button type="button" class="pp-step ${id}-step" id="${id}-st-${p.id}" data-set="${path}" data-value="${p.inicio}" data-num="1"><span class="n">${i + 1}</span><span class="l" title="${textos.nombre(p.id)}">${textos.corto(p.id)}</span></button></li>`).join('')}</ol>
    <div class="pp-row${derivada ? '' : ' sola'}">
      <div class="pp-fig" id="${id}-fig"></div>
      ${derivada ? `<figure class="pp-gen"><canvas id="${id}-gen" class="w2-canvas" data-fit width="${derivada.ancho}" height="${derivada.alto}" role="img" aria-label="${derivada.aria()}"></canvas><figcaption id="${id}-gen-cap"></figcaption></figure>` : ''}
      <p class="pp-cap" id="${id}-fig-cap" aria-live="polite"></p>
    </div>`;

  function live(progreso, cfg) {
    const fig = $('fig'); if (!fig) return null;
    const e = estado(progreso, cfg), cap = $('fig-cap');
    // la figura y el pie solo se escriben si cambian: así no se pierde el foco ni se repite el aviso del lector de pantalla
    if (fig.dataset.k !== e.figura) { fig.innerHTML = e.figura; fig.dataset.k = e.figura; }
    if (cap && cap.dataset.k !== e.pie) { cap.innerHTML = e.pie; cap.dataset.k = e.pie; }
    setText(`${id}-step-now`, `· ${e.cuenta}`);
    pasos.forEach((p, k) => { const b = $(`st-${p.id}`); if (!b) return; b.classList.toggle('cur', k === e.i); if (k === e.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    if (derivada) { const cv = $('gen'); if (cv) setText(`${id}-gen-cap`, derivada.dibujar(cv, progreso, cfg)); }
    return e;
  }
  return { id, pasos, html, live, estado };
}
