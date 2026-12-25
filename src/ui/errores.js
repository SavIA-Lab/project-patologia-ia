/* Mensajes de los errores del motor, con el nombre que cada campo tiene en pantalla (v2.0b5).
 * El motor señala el campo con su nombre de programa (`mppWsi.x`, `downsamples[2]`); aquí se traduce al rótulo que la persona está viendo. Si un campo no está en la lista,
 * el mensaje dice "un valor" y nunca el nombre interno. */
import { t } from '../i18n/index.js';
import { PatchMathError } from '../engine/patch-math.js';

/** Campo del motor → clave de su rótulo. Los de M2 y M1 no se repiten entre sí. */
const ROTULOS = {
  // M2: calibración, niveles y región de lectura
  'mppWsi.x': 'm2.calib.mppX', 'mppWsi.y': 'm2.calib.mppY', 'dimensionesNivel0.x': 'm2.pyr.w0', 'dimensionesNivel0.y': 'm2.pyr.h0',
  posX: 'm2.reg.x', posY: 'm2.reg.y', fovUm: 'm2.reg.fov', tamano: 'm2.reg.px',
  // M2: parche (también al importar su JSON) y caso de fallo
  mppOriginal: 'm2.calc.mpp', nivel: 'm2.cfg.level', downsample: 'm2.cfg.level', tamanoExtraccion: 'm2.cfg.s.ext', tamanoTile: 'm2.cfg.tile', entradaEncoder: 'm2.calc.size', stride: 'm2.cfg.stride', politicaBorde: 'm2.cfg.border',
  mppA: 'm2.fail.mppA', mppB: 'm2.fail.mppB', parcheFallo: 'm2.fail.px',
  // M1: controles del escáner y perfil JSON
  'areaMm.w': 'm1.area.w', 'areaMm.h': 'm1.area.h', 'mpp.x': 'm1.ctl.mppX', 'mpp.y': 'm1.ctl.mppY', mpp: 'm1.k.mpp', zPlanes: 'm1.ctl.zPlanes', zStepUm: 'm1.ctl.zStep', focusPoints: 'm1.ctl.focus',
  family: 'm1.ctl.family', objective: 'm1.ctl.objective', scanMode: 'm1.ctl.mode', frame: 'm1.types.frame', overlap: 'm1.types.overlap', 'compression.kind': 'm1.ctl.compression', 'compression.ratio': 'err.f.ratio',
  'timing.msField': 'm1.types.msField', 'timing.linesPerSecond': 'm1.types.lps', 'timing.msFocus': 'err.f.msFocus', 'timing.msZ': 'err.f.msZ'
};
/** Nombre en pantalla de un campo del motor. Los campos por eje (`tamanoTile.x`) usan el rótulo común si no tienen uno propio; el número de orden del rótulo ("1. ") se quita. */
export function nombreDeCampo(campo) {
  const nivel = /^downsamples\[(\d+)\]$/.exec(campo || ''); if (nivel) return t('m2.pyr.level', { n: +nivel[1] });
  const k = ROTULOS[campo] || ROTULOS[String(campo || '').replace(/\.[xywh]$/, '')];
  return k ? t(k).replace(/^\d+\.\s*/, '') : t('err.f.other');
}
/** Texto de un error para la persona */
export const mensajeDeError = e => (e instanceof PatchMathError || (e && e.name === 'PatchMathError') ? t(`err.${e.code}`, { field: nombreDeCampo(e.field) }) : String(e && e.message || e));
