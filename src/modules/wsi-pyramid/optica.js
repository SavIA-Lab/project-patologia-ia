/* M2 · dos bancos sobre lo que limita el detalle: el límite óptico frente al muestreo, y el aliasing.
 *
 * Las cifras y las ondas salen del motor (patch-math.js); aquí solo se dibujan. Las figuras son filas alineadas sobre el mismo eje en µm: los rótulos y los números son HTML
 * (miden siempre lo mismo) y cada tira es un SVG que ocupa el ancho disponible sin deformar trazos ni puntos (`non-scaling-stroke`). El alto de las tiras lo ajusta el
 * marco (`data-fit`, src/ui/banco.js) para que figura y controles se vean a la vez.
 * El MPP no se escribe aquí: es el de la pirámide, y cada banco lo muestra con un botón que lleva a cambiarlo. Las figuras usan el eje x. */
import { state } from '../../engine/state.js';
import * as P from '../../engine/patch-math.js';
import { t, fmt } from '../../i18n/index.js';
import { field, errBox, put } from '../../ui/work2d.js';
import { banco, cifras } from '../../ui/banco.js';
import { predice, prediceLive } from '../../ui/predice.js';
import { setText } from '../../ui/dom.js';

const n2 = v => fmt.num(v, 2), n3 = v => fmt.num(v, 3), nA = v => fmt.auto(Math.round(v * 1e4) / 1e4);
const ANCHO = 1000, INK = '#0F172A', HEMA = '#4C3A7A', CARMESI = '#BE123C';
/** Ejemplos de los dos botones, en veces el MPP: con 0,25 µm/px dan 0,4 µm (1,6 muestras por periodo) y 0,8 µm (3,2). Sirven con cualquier MPP. */
export const EJEMPLOS = { con: 1.6, sin: 3.2 };
export const periodoEjemplo = (tipo, mpp) => Math.round(EJEMPLOS[tipo] * mpp * 1e4) / 1e4;

const fila = (id, rotulo, svg, cls = '') => `<div class="m2f-r"><span>${rotulo}</span><b class="mono" id="${id}-v"></b></div><div class="m2f-t ${cls}">${svg}</div>`;
const tira = (id, fit = '') => `<svg id="${id}" class="m2f-tira"${fit ? ` data-fit="${fit}"` : ''} viewBox="0 0 ${ANCHO} 10" preserveAspectRatio="none" aria-hidden="true"></svg>`;
const escala = id => `<div class="m2f-r"></div><div class="m2f-esc"><i id="${id}"></i><span id="${id}-t"></span></div>`;
const mppEnUso = id => `<div class="w2-row m2-mppuso"><span>${t('m2.opt.mppUse')} <b class="mono" id="${id}"></b></span><button type="button" class="btn btn-sm" data-action="m2-ir-mpp">${t('m2.opt.mppChange')}</button></div>`;

/* ---------------------------------------------------------------- estructura */
export function opticaHTML() {
  const controls = `<div class="w2-row w2-row-s">${field('m2.optics.lambdaNm', t('m2.optics.lambda'), 'nm', { min: 1, help: { key: 'm2lambda', topic: 'optics' } })}${field('m2.optics.na', t('m2.optics.na'), '', { min: 0.01, help: { key: 'm2na', topic: 'optics' } })}</div>
    <div class="w2-warn" id="m2-na-aviso" role="status" hidden></div>
    ${errBox('m2-err-optics')}${mppEnUso('m2o-mpp')}`;
  const sim = `<div class="m2f" id="m2-optica-fig" role="img">
      ${fila('m2o-pat', t('m2.optics.rowPattern'), tira('m2o-pat', '18-64'))}
      ${fila('m2o-px', t('m2.optics.rowPixels'), tira('m2o-px', '18-64'))}
      ${fila('m2o-ref', t('m2.optics.rowRef'), tira('m2o-ref', '18-64'))}
      ${escala('m2o-esc')}</div>`;
  const live = `${cifras([{ id: 'm2o-k-abbe', label: t('m2.optics.abbe'), prov: 'exact' }, { id: 'm2o-k-ray', label: t('m2.optics.rayleigh'), prov: 'exact' }, { id: 'm2o-k-max', label: t('m2.optics.maxMpp'), prov: 'exact' }, { id: 'm2o-k-razon', label: t('m2.optics.ratio'), prov: 'exact' }])}
    <p class="m2-veredicto" id="m2o-veredicto"></p>`;
  return banco({ id: 'm2-sec-optics', title: t('m2.optics.title'), topic: 'optics', help: 'm2opt', cls: 'w2-wide compacto entero', controls, sim, live });
}

/** Muestra de cada trazo para la leyenda: la forma basta para distinguirlos, sin el color */
const trazo = d => `<svg viewBox="0 0 34 12" width="34" height="12" aria-hidden="true">${d}</svg>`;
const punto = (d, k = 1) => `<path d="${d}" stroke="${INK}" stroke-width="${9 * k}" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/><path d="${d}" stroke="#fff" stroke-width="${4.5 * k}" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/>`;
export function aliasHTML() {
  const ej = ['con', 'sin'].map(k => `<button type="button" data-action="m2-alias-ej" data-v="${k}" aria-pressed="false">${t(`m2.alias.${k}`)}</button>`).join('');
  const controls = `<div class="w2-row w2-grp w2-grp-col"><span class="w2-fl"><span class="w2-gl">${t('m2.alias.examples')}</span></span><div class="seg-sm" role="group" aria-label="${t('m2.alias.examples')}" id="m2a-ej">${ej}</div></div>
    <div class="w2-row w2-row-s">${field('m2.alias.periodUm', t('m2.alias.period'), 'µm', { min: 0.01, help: { key: 'm2periodo', topic: 'alias' } })}</div>
    ${errBox('m2-err-alias')}${mppEnUso('m2a-mpp')}`;
  const sim = `<div class="m2f" id="m2-alias-fig" role="img">
      ${fila('m2a-pat', t('m2.alias.rowPattern'), tira('m2a-pat'), 'baja')}
      <div class="m2f-r m2f-ley"><ul>
        <li>${trazo(`<path d="M1 6Q5 -4 9 6T17 6T25 6T33 6" fill="none" stroke="${HEMA}" stroke-width="1.5"/>`)}<span>${t('m2.alias.lReal')}</span></li>
        <li>${trazo(punto('M8 6h0')+punto('M26 6h0'))}<span>${t('m2.alias.lSamples')}</span></li>
        <li>${trazo(`<path d="M1 6H33" fill="none" stroke="${CARMESI}" stroke-width="3" stroke-dasharray="8 5"/>`)}<span>${t('m2.alias.lApparent')}</span></li></ul></div>
      <div class="m2f-t"><svg id="m2-alias-onda" class="m2f-onda" data-fit="60-230" viewBox="0 0 ${ANCHO} 100" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      ${fila('m2a-px', t('m2.alias.rowPixels'), tira('m2a-px'), 'baja')}
      ${escala('m2a-esc')}</div>`;
  const live = `${cifras([{ id: 'm2a-k-real', label: t('m2.alias.kReal'), prov: 'exact' }, { id: 'm2a-k-min', label: t('m2.alias.kMin'), prov: 'exact' }, { id: 'm2a-k-ap', label: t('m2.alias.kApparent'), prov: 'exact' }])}
    <p class="m2-veredicto" id="m2a-aviso" role="status"></p>`;
  return banco({ id: 'm2-sec-alias', title: t('m2.alias.title'), topic: 'alias', help: 'm2alias', cls: 'w2-wide compacto entero', predict: predice({ id: 'm2-alias', path: 'm2.predAlias' }), controls, sim, live });
}

/* ---------------------------------------------------------------- dibujo */
/** Valor de 0 a 1 como tono, de blanco a hematoxilina clara */
const tono = v => { const k = Math.max(0, Math.min(1, v)), c = [[255, 76], [255, 58], [255, 122]].map(([a, b]) => Math.round(a + (b - a) * k * 0.85)); return `rgb(${c.join(',')})`; };
const redondo = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); return [5, 2, 1].map(k => k * p).find(x => x <= v * 1.0001) || p; };
const attr = (id, k, v) => { const e = document.getElementById(id); if (e) e.setAttribute(k, v); };
function pintarEscala(id, tramo) {
  const e = document.getElementById(id); if (!e) return; const b = redondo(tramo / 4);
  e.style.width = `${(b / tramo * 100).toFixed(3)}%`; setText(`${id}-t`, `${nA(b)} µm`);
}
/** Patrón continuo, como degradado repetido; `v(u)` da su valor. Con más de 200 periodos no se distinguen franjas y se pinta su media. */
function pintarPatron(id, periodo, tramo, v) {
  const e = document.getElementById(id); if (!e) return;
  if (tramo / periodo > 200) { put(id, `<rect width="${ANCHO}" height="10" fill="${tono(0.5)}"/>`); return; }
  const w = periodo / tramo * ANCHO, N = 16, st = Array.from({ length: N + 1 }, (_, i) => `<stop offset="${(i / N).toFixed(4)}" stop-color="${tono(v(i / N * periodo))}"/>`).join('');
  put(id, `<defs><linearGradient id="${id}-g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w.toFixed(4)}" y2="0" spreadMethod="repeat">${st}</linearGradient></defs><rect width="${ANCHO}" height="10" fill="url(#${id}-g)"/>`);
}
/** Fila de píxeles de `mpp` µm; `v(i)` da el valor de cada uno. El borde se dibuja solo si se distingue. */
function pintarPixeles(id, mpp, tramo, v) {
  const n = Math.min(600, Math.ceil(tramo / mpp - 1e-9)), w = mpp / tramo * ANCHO, borde = n <= 90 ? ' stroke="#94A3B8" stroke-width="1" vector-effect="non-scaling-stroke"' : '';
  put(id, Array.from({ length: n }, (_, i) => `<rect x="${(i * w).toFixed(2)}" width="${w.toFixed(2)}" height="10" fill="${tono(v(i))}"${borde}/>`).join(''));
}

/* ---------------------------------------------------------------- actualización en vivo */
const ejes = (m, f, u) => (m.x === m.y ? `${f(m.x)}${u}` : `${f(m.x)} × ${f(m.y)}${u}`);
/** Un banco sin datos válidos: cifras en blanco y figura atenuada, con el motivo en su caja de error */
function vacio(sec, ids, on) { document.getElementById(sec).classList.toggle('inval', on); if (on) ids.forEach(i => setText(i, '-')); }

/** `mpp` es { x, y } o null si la pirámide no tiene un MPP válido */
export function opticaLive(mpp) {
  if (!document.getElementById('m2-sec-optics')) return;
  const { lambdaNm, na } = state.m2.optics, ok = lambdaNm > 0 && na > 0 && !!mpp;
  setText('m2o-mpp', mpp ? ejes(mpp, nA, ' µm/px') : '-');
  setText('m2-err-optics', lambdaNm > 0 && na > 0 ? (mpp ? '' : t('m2.opt.errMpp')) : t('m2.optics.err'));
  const av = na > 0 ? P.avisoNA(na) : null, aviso = document.getElementById('m2-na-aviso');
  aviso.hidden = !av; setText('m2-na-aviso', av ? t(`m2.optics.na.${av}`, { na: nA(na), seco: nA(P.NA_MAX_SECO), aceite: nA(P.INDICE_ACEITE) }) : '');
  vacio('m2-sec-optics', ['m2o-k-abbe', 'm2o-k-ray', 'm2o-k-max', 'm2o-k-razon', 'm2o-pat-v', 'm2o-px-v', 'm2o-ref-v'], !ok);
  if (!ok) { put('m2o-veredicto', ''); return; }
  const d = P.limiteAbbe(lambdaNm, na), max = P.mppMaximoNyquist(d), r = P.muestreoFrenteAlLimite(mpp, d);
  setText('m2o-k-abbe', `${n3(d)} µm`); setText('m2o-k-ray', `${n3(P.limiteRayleigh(lambdaNm, na))} µm`); setText('m2o-k-max', `${n3(max)} µm/px`); setText('m2o-k-razon', ejes(r, n2, ' px'));
  setText('m2o-pat-v', `${n3(d)} µm`); setText('m2o-px-v', `${nA(mpp.x)} µm/px`); setText('m2o-ref-v', `${n3(max)} µm/px`);
  const v = r.cumpleNyquist ? 'ok' : 'under';
  put('m2o-veredicto', `<span class="pill ${v === 'ok' ? 'ok' : 'warn'}">${t(`m2.optics.${v}`)}</span> ${t(`m2.optics.${v}Txt`)}${mpp.x === mpp.y ? '' : ` ${t('m2.opt.axisX')}`}`);
  // seis periodos del límite o, si los píxeles son muy grandes, al menos seis píxeles
  const tramo = Math.max(6 * d, 6 * mpp.x), media = m => i => P.mediaPatron(d, i * m, (i + 1) * m);
  pintarPatron('m2o-pat', d, tramo, u => 0.5 + 0.5 * Math.sin(2 * Math.PI * u / d)); pintarPixeles('m2o-px', mpp.x, tramo, media(mpp.x)); pintarPixeles('m2o-ref', max, tramo, media(max)); pintarEscala('m2o-esc', tramo);
  attr('m2-optica-fig', 'aria-label', t('m2.optics.aria', { d: n3(d), mpp: nA(mpp.x), max: n3(max), n: n2(r.x) }));
}

const PRED = 1;
export function aliasLive(mpp) {
  if (!document.getElementById('m2-sec-alias')) return;
  prediceLive('m2-alias', state.m2.predAlias, PRED);
  const T = state.m2.alias.periodUm, ok = T > 0 && !!mpp;
  setText('m2a-mpp', mpp ? ejes(mpp, nA, ' µm/px') : '-');
  setText('m2-err-alias', T > 0 ? (mpp ? '' : t('m2.opt.errMpp')) : t('m2.alias.err'));
  vacio('m2-sec-alias', ['m2a-k-real', 'm2a-k-min', 'm2a-k-ap', 'm2a-pat-v', 'm2a-px-v'], !ok);
  document.querySelectorAll('#m2a-ej button').forEach(b => { const on = ok && Math.abs(T - periodoEjemplo(b.dataset.v, mpp.x)) < 1e-9; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  if (!ok) { document.getElementById('m2a-aviso').className = 'm2-veredicto'; put('m2a-aviso', ''); return; }
  const m = mpp.x, a = P.aliasingDe(T, m), o = P.ondasDe(T, m), plano = !Number.isFinite(a.periodoAparente), ap = plano ? t('m2.alias.flat') : `${n2(a.periodoAparente)} µm`;
  setText('m2a-k-real', `${nA(T)} µm`); setText('m2a-k-min', `${nA(a.periodoMinimo)} µm`); setText('m2a-k-ap', ap); setText('m2a-pat-v', `${nA(T)} µm`); setText('m2a-px-v', `${nA(m)} µm/px`);
  const tipo = !a.hayAliasing ? 'no' : plano ? 'gone' : 'yes', nota = document.getElementById('m2a-aviso');
  nota.className = `m2-veredicto ${a.hayAliasing ? 'w2-warn' : 'w2-info'}`; nota.dataset.alias = a.hayAliasing ? '1' : '0';
  put('m2a-aviso', `<b>${t(a.hayAliasing ? 'm2.alias.yes' : 'm2.alias.no')}.</b> ${t(`m2.alias.${tipo}Txt`, { real: nA(T), ap: plano ? '' : n2(a.periodoAparente), n: nA(Math.round(T / m * 100) / 100) })}${mpp.x === mpp.y ? '' : ` ${t('m2.opt.axisX')}`}`);
  // el tramo deja ver al menos cinco periodos reales, ocho píxeles y, si cabe en 24 píxeles, tres periodos aparentes
  const tramo = Math.max(5 * T, 8 * m, a.hayAliasing && !plano ? Math.min(3 * a.periodoAparente, 24 * m) : 0), X = u => u / tramo * ANCHO, Y = v => 90 - 80 * v;
  const curva = (f, periodo) => { const N = Math.min(4000, Math.max(240, Math.ceil(tramo / periodo * 28))); let d = ''; for (let i = 0; i <= N; i++) { const u = i / N * tramo; d += `${i ? 'L' : 'M'}${X(u).toFixed(1)} ${Y(f(u)).toFixed(2)}`; } return d; };
  const n = Math.min(400, Math.floor(tramo / m + 1e-9)), ms = Array.from({ length: n }, (_, i) => o.muestra(i)), nsr = 'vector-effect="non-scaling-stroke"', cortes = n <= 60 ? Array.from({ length: n + 1 }, (_, i) => `M${X(i * m).toFixed(1)} 0V100`).join('') : '';
  // con más de 150 periodos la línea real sería una mancha: se dibuja como banda
  const real = tramo / T > 150 ? `<rect class="real" y="10" width="${ANCHO}" height="80" fill="${HEMA}" opacity="0.18"/>` : `<path class="real" d="${curva(o.real, T)}" fill="none" stroke="${HEMA}" stroke-width="1.5" ${nsr}/>`;
  put('m2-alias-onda', `<path d="${cortes}" stroke="#E2E8F0" stroke-width="1" fill="none" ${nsr}/>${real}
    <path class="aparente" d="${curva(o.aparente, plano ? tramo : a.periodoAparente)}" fill="none" stroke="${CARMESI}" stroke-width="3" stroke-dasharray="9 6" ${nsr}/>
    <g class="muestras">${punto(ms.map(u => `M${X(u).toFixed(1)} ${Y(o.real(u)).toFixed(2)}h0`).join(''))}</g>`);
  pintarPatron('m2a-pat', T, tramo, o.real); pintarPixeles('m2a-px', m, tramo, i => o.real(o.muestra(i))); pintarEscala('m2a-esc', tramo);
  attr('m2-alias-fig', 'aria-label', t(`m2.alias.aria.${tipo}`, { real: nA(T), mpp: nA(m), ap: plano ? '' : n2(a.periodoAparente) }));
}
