/* M2 · WSI, pirámide y formatos. Módulo 2D cuyo primer banco lleva una escena 3D (escena.js), con el lienzo prestado del renderizador común.
 * Se carga bajo demanda (ver src/modules/registry.js). */
import { state } from '../../engine/state.js';
import * as P from '../../engine/patch-math.js';
import { setState } from '../../app/controller.js';
import { t } from '../../i18n/index.js';
import { lgRow } from '../../ui/legend.js';
import { refrescarTema } from '../../ui/apoyo.js';
import meta from './meta.js';
import { workHTML, workLive, workAfterRender, mppNativo, fuenteActual, resetFuente, jsonBuf, formatsBody, magBody, escena, verParcheEnPiramide } from './work.js';
import { FuenteNucleo, FIELD_UM } from './nucleus.js';
import { periodoEjemplo } from './optica.js';
import { recalcularExtraccion, objetivoDe } from './parche.js';
import { irASeccion } from '../../ui/indice.js';

/** Acciones de los botones del módulo. Devuelven true si hay que volver a dibujar la estructura. */
const actions = {
  'm2-add-level'() {
    const ds = state.m2.pyr.ds; if (ds.length >= 8) return false;
    const last = ds[ds.length - 1], next = ds.length === 1 ? 4 : Math.round(last * 2 * 1e3) / 1e3;
    setState('m2.pyr.ds', [...ds, Number.isFinite(next) && next > last ? next : (Number.isFinite(last) ? last + 1 : 2)]); return true;
  },
  'm2-remove-level'() {
    const ds = state.m2.pyr.ds; if (ds.length <= 1) return false;
    setState('m2.pyr.ds', ds.slice(0, -1));
    const n = ds.length - 1; if (state.m2.sel.level >= n) setState('m2.sel.level', n - 1); if (state.m2.cfg.level >= n) setState('m2.cfg.level', n - 1);
    return true;
  },
  'm2-preset'(el) {
    const v = { course: [1, 4, 16, 32], pow2: [1, 2, 4, 8, 16], frac: [1, 4.0002, 16.0009, 32.37] }[el.dataset.v]; if (!v) return false;
    setState('m2.pyr.ds', v.slice());
    const n = v.length; if (state.m2.sel.level >= n) setState('m2.sel.level', n - 1); if (state.m2.cfg.level >= n) setState('m2.cfg.level', n - 1);
    return true;
  },
  'm2-vista'(el) { escena().vista(el.dataset.v === 'reset' ? 'oblicua' : el.dataset.v); return false; },
  /** Los dos ejemplos de aliasing se calculan con el MPP en uso, para que cada botón cumpla lo que dice con cualquier lámina */
  'm2-alias-ej'(el) { let m = null; try { m = P.mppPorEje(mppNativo(), 'mpp'); } catch (e) { return false; } setState('m2.alias.periodUm', periodoEjemplo(el.dataset.v, m.x)); return false; },
  /** El MPP se cambia en el banco de la pirámide: lleva allí con sus controles de calibración abiertos */
  'm2-ir-mpp'() { setState('m2.grupo', 'calib'); irASeccion('m2-sec-pyramid'); return false; },
  'm2-ver-pir'() { verParcheEnPiramide(); irASeccion('m2-sec-pyramid'); return false; },
  'm2-cfg-export'() {
    const err = document.getElementById('m2-err-json'); if (err) err.textContent = '';
    try {
      const m2 = state.m2, lv = Math.min(m2.cfg.level, m2.pyr.ds.length - 1);
      jsonBuf.text = P.exportarPatchConfig({ mppOriginal: mppNativo(), nivel: lv, downsample: m2.pyr.ds[lv], tamanoExtraccion: m2.cfg.ext, tamanoTile: m2.cfg.tile, entradaEncoder: m2.cfg.enc, stride: m2.cfg.stride, politicaBorde: m2.cfg.border, etiqueta: '' });
    } catch (e) { if (err) err.textContent = e && e.name === 'PatchMathError' ? t(`err.${e.code}`, { field: e.field || '' }) : String(e); return false; }
    const ta = document.getElementById('m2-cfg-json'); if (ta) ta.value = jsonBuf.text;
    return false;
  },
  'm2-cfg-import'() {
    const err = document.getElementById('m2-err-json'), ta = document.getElementById('m2-cfg-json'); if (err) err.textContent = '';
    let c;
    try { c = P.importarPatchConfig(ta ? ta.value : jsonBuf.text); } catch (e) { if (err) err.textContent = e && e.name === 'PatchMathError' ? t(`err.${e.code}`, { field: e.field || '' }) : String(e); return false; }
    const m2 = state.m2, n = m2.pyr.ds.length;
    if (c.nivel >= n) { if (err) err.textContent = t('m2.cfg.errLevelMissing', { n: c.nivel }); return false; }
    if (Math.abs(m2.pyr.ds[c.nivel] - c.downsample) > 1e-9) { if (err) err.textContent = t('m2.cfg.errDsMismatch', { n: c.nivel, ds: c.downsample, cur: m2.pyr.ds[c.nivel] }); return false; }
    setState('m2.mppSource', 'manual'); setState('m2.mpp', { x: c.mppOriginal.x, y: c.mppOriginal.y });
    setState('m2.cfgTargetMpp', objetivoDe(c.tamanoExtraccion.w, c.entradaEncoder.w, c.mppOriginal.x * c.downsample));
    setState('m2.cfg', { level: c.nivel, ext: c.tamanoExtraccion.w, tile: c.tamanoTile.w === c.tamanoExtraccion.w && c.tamanoTile.h === c.tamanoExtraccion.h ? null : c.tamanoTile.w, enc: c.entradaEncoder.w, stride: c.stride.x, border: c.politicaBorde });
    jsonBuf.text = ta ? ta.value : jsonBuf.text;
    return true;
  }
};

export default {
  create() {
    resetFuente(); recalcularExtraccion(mppNativo());
    return {
      id: meta.id, kind: '2d',
      topicBody: { formats: formatsBody, mag: magBody },
      /* El grupo de controles sigue a lo que se cambia, aunque el cambio venga de fuera (importar una configuración, un enlace) */
      onState(path) { if (path === 'm2.mppSource' && state.m2.grupo !== 'calib') setState('m2.grupo', 'calib'); 
        // el MPP original de la calculadora del parche es el de la lámina: escribirlo ahí lo cambia en todo el módulo
        if (path === 'm2.cfgMpp' && state.m2.cfgMpp > 0) { const v = state.m2.cfgMpp; setState('m2.mpp', { x: v, y: v }); setState('m2.mppSource', 'manual'); }
        recalcularExtraccion(mppNativo());
        if (path.startsWith('m2.mpp') || path.startsWith('scannerProfile')) refrescarTema('mag'); },
      salir: () => escena().salir(),
      workspace: { html: workHTML, live: workLive, afterRender: workAfterRender },
      legend: () => `${lgRow('#0F766E', t('m2.legend.exact'), true)}${lgRow('#4C3A7A', t('m2.legend.image'), true)}${lgRow('#D97706', t('m2.legend.sim'), true)}${lgRow('#BE123C', t('m2.legend.sel'), true)}`,
      hooks: { modality: () => resetFuente() },
      actions,
      /** Interfaz para las pruebas automáticas y para depurar desde la consola */
      api: {
        escena: () => escena(),
        fuente: () => fuenteActual(),
        pixelesA: mpp => { const f = fuenteActual(), m = f.muestreada(mpp); return { n: m.n, mppReal: m.mppReal, datos: Array.from(m.data.data) }; },
        huellaFuente: () => { const f = fuenteActual(); let h = 0; const d = f.data.data; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) >>> 0; return { id: f.id, huella: h }; },
        idFuente: () => fuenteActual().id,
        campoUm: FIELD_UM, FuenteNucleo
      }
    };
  }
};
