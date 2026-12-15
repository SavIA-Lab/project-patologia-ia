/* M0 · Mapa del pipeline. Módulo 2D (sin escena 3D). Se carga bajo demanda (ver src/modules/registry.js).
 * Taller: banco con el diagrama (work.js). Apoyo: temas declarados en meta.js; aquí se dibuja el cuerpo de los que no son un texto fijo. */
import { state } from '../../engine/state.js';
import { t } from '../../i18n/index.js';
import { tr } from '../../ui/glossary.js';
import { sincronizarTema } from '../../ui/apoyo.js';
import { ul } from '../../ui/work2d.js';
import { openAbout } from '../../ui/about.js';
import { workHTML, workLive, NODES } from './work.js';
import { MODULES } from '../registry.js';
import { activo } from './portada.js';

/** Eslabón con taller propio: botón para abrirlo, con su tiempo del registro. Sin taller todavía: la etiqueta "En camino" y ningún botón. */
const jump = id => { const m = MODULES.find(x => x.id === id); return activo(m)
  ? `<p class="m0-open"><button type="button" class="btn btn-sm m0-open-b" data-jump="${id}">${t('m0.open', { code: m.code })} <span class="mono m0-open-min">· ${t('m0.cover.min', { min: m.minutes })}</span></button></p>`
  : `<p class="m0-open"><span class="pill m0-soon-pill">${t('m0.cover.soon')}</span></p>`; };
const nodeBody = id => () => `<p>${tr(`m0.node.${id}.body`)}</p>
  <dl class="w2-kv"><dt>${t('m0.in')}</dt><dd>${t(`m0.node.${id}.in`)}</dd><dt>${t('m0.out')}</dt><dd>${t(`m0.node.${id}.out`)}</dd><dt>${t('m0.fail')}</dt><dd>${t(`m0.node.${id}.fail`)}</dd></dl>${jump(id)}`;
const realBody = () => `<p>${tr('m0.real.sub')}</p>
  <h3 class="apoyo-h3">${t('m0.real.realH')}</h3>${ul([0, 1, 2, 3].map(i => tr(`m0.real.real.${i}`)))}
  <h3 class="apoyo-h3">${t('m0.real.simH')}</h3>${ul([0, 1, 2, 3].map(i => tr(`m0.real.sim.${i}`)))}`;

export default {
  create() {
    return {
      id: 'field-map', kind: '2d',
      workspace: { html: workHTML, live: workLive },
      topicBody: { ...Object.fromEntries(NODES.map(id => [id, nodeBody(id)])), real: realBody },
      /* Elegir un eslabón abre su tema en el Apoyo (si está a la vista); inyectar un fallo abre el tema que explica "Entra aquí" */
      onState(path) {
        if (path === 'm0.sel' && state.m0.sel) sincronizarTema(state.m0.sel);
        else if (path === 'm0.cause' && state.m0.cause !== 'none') sincronizarTema('map');
      },
      /* "Acerca de" desde la portada: abre la misma pantalla que el botón del encabezado; no cambia el estado, así que no se vuelve a dibujar nada */
      actions: { 'm0-about'() { openAbout(); return false; } }
    };
  }
};
