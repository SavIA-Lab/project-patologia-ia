/* M1 · Muestra y escáner genérico. Módulo 2D (sin escena 3D). Se carga bajo demanda (ver src/modules/registry.js).
 * Publica el perfil de escáner genérico en `state.scannerProfile` (lo usan M2 y módulos posteriores). */
import { state } from '../../engine/state.js';
import * as S from '../../engine/scanner-math.js';
import { setState } from '../../app/controller.js';
import { setText } from '../../ui/dom.js';
import { t } from '../../i18n/index.js';
import { lgRow } from '../../ui/legend.js';
import meta from './meta.js';
import * as SIM from './sim.js';
import { workHTML, workLive, workAfterRender, profileBuf, resetCache, typesBody } from './work.js';
import { refrescarTema } from '../../ui/apoyo.js';

const errJson = e => { const el = document.getElementById('m1-err-json'); if (el) el.textContent = e ? (e && e.name === 'PatchMathError' ? t(`err.${e.code}`, { field: e.field || '' }) : String(e)) : ''; };
const actions = {
  'm1-goto-ctl'() { const el = document.getElementById('f-m1-zPlanes'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } return false; },
  'm1-reset-mpp'() { setState('m1.mppEdited', false); return false; },
  'm1-profile-export'() {
    errJson(null);
    try { profileBuf.text = S.exportarPerfil(state.scannerProfile); } catch (e) { errJson(e); return false; }
    const ta = document.getElementById('m1-profile-json'); if (ta) ta.value = profileBuf.text; return false;
  },
  'm1-profile-copy'() {
    errJson(null);
    try { profileBuf.text = S.exportarPerfil(state.scannerProfile); } catch (e) { errJson(e); return false; }
    const ta = document.getElementById('m1-profile-json'); if (ta) ta.value = profileBuf.text;
    // el portapapeles solo se llama desde el clic y puede negarse (marco restringido): se avisa en vez de fingir que se copió
    const ok = () => setText('m1-profile-msg', t('m1.profile.copied')), no = () => setText('m1-profile-msg', t('m1.profile.copyFail'));
    try { navigator.clipboard.writeText(profileBuf.text).then(ok, no); } catch (e) { no(); }
    return false;
  },
  'm1-profile-import'() {
    errJson(null);
    const ta = document.getElementById('m1-profile-json'); let pf;
    try { pf = S.importarPerfil(ta ? ta.value : profileBuf.text); } catch (e) { errJson(e); return false; }
    setState('m1.family', pf.family); setState('m1.objective', pf.objective); setState('m1.scanMode', pf.scanMode);
    setState('m1.zPlanes', pf.zPlanes); setState('m1.zStepUm', pf.zStepUm); setState('m1.focusPoints', pf.focusPoints); setState('m1.compression', pf.compression.kind);
    setState('scannerProfile.mpp', { x: pf.mpp.x, y: pf.mpp.y });
    profileBuf.text = ta ? ta.value : profileBuf.text; return false;
  }
};

export default {
  create() {
    resetCache();
    return {
      id: meta.id, kind: '2d',
      topicBody: { types: typesBody },
      onState(path) { if (path.startsWith('m1.') || path.startsWith('scannerProfile')) refrescarTema('types'); },
      workspace: { html: workHTML, live: workLive, afterRender: workAfterRender },
      legend: () => `${lgRow('#0F766E', t('m1.legend.exact'), true)}${lgRow('#D97706', t('m1.legend.sim'), true)}${lgRow('#4C3A7A', t('m1.legend.image'), true)}${lgRow('#BE123C', t('m1.legend.current'), true)}`,
      hooks: { modality: () => resetCache() },
      actions,
      api: { sim: SIM, perfil: () => state.scannerProfile }
    };
  }
};
