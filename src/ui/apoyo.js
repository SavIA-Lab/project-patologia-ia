/* Apoyo (diseno-ux.md, sección 2): zona del lateral para entender. Plegable (riel), con selector de tema, con memoria del tema abierto por módulo
 * y, por debajo de 980 px, convertido en un cajón.
 *
 * Cada módulo declara en su meta.js `topics: [{ id, title, body, section }]`:
 *   title   clave del título del tema
 *   body    clave del cuerpo (HTML con <p>) o null si lo dibuja el módulo (`mod.topicBody[id]()`)
 *   section id de la sección del Taller a la que corresponde (el título de esa sección y su "?" abren este tema)
 * y, si tiene guía del docente, `teacher: { steps, disc, err }`. El módulo cargado puede añadir HTML al final de un tema con `mod.topicExtra[id]()`.
 * Los temas comunes (Antes de empezar, Procedencia, Glosario, Referencias, Guía del docente) los aporta este componente. */
import { state } from '../engine/state.js';
import { t, has, getLang } from '../i18n/index.js';
import { active, activeMeta } from '../app/active.js';
import { $ } from './dom.js';
import { tr } from './glossary.js';
import { ol, ul } from './work2d.js';
import { provLegend } from './provenance.js';
import { glosarioHTML, glosarioFiltrar, glosarioIrA } from './glosario.js';

export const usaApoyo = meta => Array.isArray(meta && meta.topics) && meta.topics.length > 0;
export const COMMON_TOPICS = ['intro', 'provenance', 'glossary', 'references', 'teacher'];
const COMMON_SECTION = { provenance: 'provenance' };

export function listarTemas(meta) {
  const own = meta.topics.map(x => ({ id: x.id, title: t(x.title), common: false }));
  const common = COMMON_TOPICS.filter(id => id !== 'teacher' || meta.teacher).filter(id => id !== 'references' || (meta.references && meta.references.length))
    .map(id => ({ id, title: t(`apoyo.t.${id}`), common: true }));
  return [...own, ...common];
}
export function temaActual(meta) {
  const list = listarTemas(meta), id = state.apoyo.topics[meta.id];
  return list.find(x => x.id === id) ? id : list[0].id;
}
/** Tema del Apoyo que corresponde a una sección del Taller (por el id de la sección) */
export const temaDeSeccion = (meta, section) => { const x = meta.topics.find(tp => tp.section === section); return x ? x.id : (COMMON_SECTION[section] || ''); };

/* ------------------------------------------------------------------ cuerpos */
function introHTML(meta) {
  const prereq = meta.prerequisites && meta.prerequisites.length ? ` · ${t('common.prereq')}: ${meta.prerequisites.map(p => t(`module.${p}.nav`)).join(', ')}` : '';
  return `<h3 class="apoyo-h3">${t('apoyo.canDo')}</h3>${ol(meta.objectives.map(k => tr(k)))}<p class="w2-sub">${t('common.estTime', { min: meta.minutes })}${prereq}</p>`;
}
function teacherBody(meta) {
  const { steps, disc, err } = meta.teacher, id = meta.id, list = (p, n) => ul(Array.from({ length: n }, (_, i) => tr(`teacher.${id}.${p}.${i}`)));
  return `<p class="w2-sub">${tr(`teacher.${id}.intro`)}</p><h3 class="apoyo-h3">${t('common.teacherSteps')}</h3>${ol(Array.from({ length: steps }, (_, i) => tr(`teacher.${id}.step.${i}`)))}
    <h3 class="apoyo-h3">${t('common.teacherDiscuss')}</h3>${list('disc', disc)}<h3 class="apoyo-h3">${t('common.teacherErrors')}</h3>${list('err', err)}<p class="w2-sub">${tr(`teacher.${id}.assess`)}</p>`;
}
const referencesBody = meta => `<ol class="refs">${meta.references.map(k => `<li>${has(`ref.${k}`) ? t(`ref.${k}`) : k}</li>`).join('')}</ol>`;

function bodyHTML(mod, meta, id) {
  if (id === 'intro') return introHTML(meta);
  if (id === 'provenance') return `<p class="w2-sub">${t('apoyo.provIntro')}</p>${provLegend()}`;
  if (id === 'glossary') return glosarioHTML();
  if (id === 'references') return referencesBody(meta);
  if (id === 'teacher') return teacherBody(meta);
  const tp = meta.topics.find(x => x.id === id);
  let inner = mod && mod.topicBody && mod.topicBody[id] ? mod.topicBody[id]() : (tp && tp.body ? tr(tp.body) : '');
  if (mod && mod.topicExtra && mod.topicExtra[id]) inner += mod.topicExtra[id]();
  return inner;
}

/* ------------------------------------------------------------------ dibujo */
const isDrawer = () => window.matchMedia('(max-width: 980px)').matches;
export const apoyoEsCajon = isDrawer;
let drawerOpener = null;

export function renderApoyo(keepScroll) {
  const ap = $('#apoyo'), mod = active(), meta = activeMeta(); if (!mod || !usaApoyo(meta)) return;
  const topics = listarTemas(meta), cur = temaActual(meta), body = $('#apoyo-body'), top = body ? body.scrollTop : 0;
  const opt = x => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${x.title}</option>`;
  const own = topics.filter(x => !x.common), com = topics.filter(x => x.common);
  $('#apoyo-kicker').textContent = t('apoyo.kicker', { code: meta.code });
  $('#apoyo-topic').innerHTML = `<optgroup label="${t('apoyo.groupModule', { code: meta.code })}">${own.map(opt).join('')}</optgroup><optgroup label="${t('apoyo.groupCommon')}">${com.map(opt).join('')}</optgroup>`;
  const title = topics.find(x => x.id === cur).title;
  body.innerHTML = `<article class="apoyo-art" data-topic="${cur}"><h2 class="apoyo-h" id="apoyo-h" tabindex="-1">${title}</h2>${bodyHTML(mod, meta, cur)}</article>`;
  body.scrollTop = keepScroll ? top : 0;
  if (cur === 'glossary') glosarioFiltrar();
  syncApoyoChrome();
  void ap;
}
/** Etiquetas y estados de los botones del Apoyo (plegar, cerrar, abrir) según el idioma y el modo */
export function syncApoyoChrome() {
  const ap = $('#apoyo'); if (!ap) return;
  const folded = state.apoyo.folded;
  ap.classList.toggle('folded', folded && !isDrawer());
  const fold = $('#apoyo-fold'); fold.setAttribute('aria-expanded', folded ? 'false' : 'true');
  fold.title = t(folded ? 'apoyo.unfold' : 'apoyo.fold'); fold.setAttribute('aria-label', t(folded ? 'apoyo.unfold' : 'apoyo.fold'));
  $('#apoyo-fold-lbl').textContent = t('apoyo.name');
  $('#apoyo-close').textContent = t('apoyo.close'); $('#apoyo-close').setAttribute('aria-label', t('apoyo.closeAria'));
  $('#apoyo-topic').setAttribute('aria-label', t('apoyo.topicLabel'));
  $('#apoyo-name').textContent = t('apoyo.name');
  ap.setAttribute('aria-label', t('apoyo.aria'));
  $('#main').classList.toggle('apoyo-folded', folded && !isDrawer());
  const open = $('#main').classList.contains('apoyo-open');
  const pb = $('#btn-panel'); if (pb && usaApoyo(activeMeta())) { pb.setAttribute('aria-expanded', open ? 'true' : 'false'); pb.textContent = t('apoyo.name'); pb.setAttribute('aria-label', t('apoyo.openAria')); }
  else if (pb) { pb.textContent = t('top.panel'); pb.setAttribute('aria-label', t('top.panelAria')); }
}

/* ------------------------------------------------------------------ abrir, plegar, cajón */
export function abrirCajon(opener) {
  if (!isDrawer()) return;
  drawerOpener = opener || document.activeElement;
  $('#main').classList.add('apoyo-open'); syncApoyoChrome();
}
export function cerrarCajon({ restore = true } = {}) {
  if (!$('#main').classList.contains('apoyo-open')) return false;
  $('#main').classList.remove('apoyo-open'); syncApoyoChrome();
  const o = drawerOpener; drawerOpener = null;
  if (restore && o && o.isConnected && o.focus) o.focus({ preventScroll: true });
  return true;
}
export const cajonAbierto = () => $('#main').classList.contains('apoyo-open');
export function alternarCajon(opener) { if (cajonAbierto()) cerrarCajon(); else { abrirCajon(opener); focoApoyo(); } }
function focoApoyo() { const h = $('#apoyo-h'); if (h) h.focus({ preventScroll: true }); }

/** Abre el tema indicado. `focus` lleva el foco al título del tema (acciones explícitas); sin él, el Apoyo solo se sincroniza. */
export function abrirTema(id, { focus = true, term = '', opener = null } = {}) {
  const meta = activeMeta(); if (!usaApoyo(meta)) return false;
  if (!listarTemas(meta).some(x => x.id === id)) return false;
  state.apoyo.topics[meta.id] = id;
  if (isDrawer()) abrirCajon(opener); else if (state.apoyo.folded) state.apoyo.folded = false;
  renderApoyo(false);
  if (term) glosarioIrA(term); else if (focus) focoApoyo();
  return true;
}
/** Cambia el tema que se verá al mirar el Apoyo, sin desplegarlo, sin abrir el cajón y sin mover el foco (lo usa la selección en el Taller) */
export function sincronizarTema(id) {
  const meta = activeMeta(); if (!usaApoyo(meta)) return;
  if (!listarTemas(meta).some(x => x.id === id) || state.apoyo.topics[meta.id] === id) return;
  state.apoyo.topics[meta.id] = id; renderApoyo(false);
}
export function plegarApoyo(v) { state.apoyo.folded = v === undefined ? !state.apoyo.folded : !!v; syncApoyoChrome(); }

export function bindApoyo() {
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-apoyo-open]');
    if (o && !e.target.closest('#help-pop')) { abrirTema(o.dataset.apoyoOpen, { opener: o }); return; }
    if (e.target.closest('#apoyo-fold')) { if (isDrawer()) cerrarCajon(); else plegarApoyo(); return; }
    if (e.target.closest('#apoyo-close')) { cerrarCajon(); return; }
    if (e.target.id === 'apoyo-backdrop') cerrarCajon();
  });
  $('#apoyo-topic').addEventListener('change', e => abrirTema(e.target.value, { focus: false }));
  document.addEventListener('apoyo:abrir', e => abrirTema(e.detail.topic, { term: e.detail.term || '' }));
  document.addEventListener('apoyo:sincronizar', e => sincronizarTema(e.detail.topic));
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && cajonAbierto()) { e.stopPropagation(); cerrarCajon(); } });
  window.matchMedia('(max-width: 980px)').addEventListener('change', () => { $('#main').classList.remove('apoyo-open'); syncApoyoChrome(); });
}
void getLang;
