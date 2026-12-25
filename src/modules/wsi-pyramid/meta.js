/* Registro del módulo (parte ligera). M2 · WSI, pirámide y formatos. Reemplaza a la etapa 1 de la v3.0.
 * Incluye los submódulos A (resolución espacial), B (pirámides) y la parte 1 de L (OpenSlide) de la ruta P. */
export default {
  id: 'wsi-pyramid',
  title: 'module.wsi-pyramid.title',
  nav: 'module.wsi-pyramid.nav',
  objectives: ['module.wsi-pyramid.obj.0', 'module.wsi-pyramid.obj.1', 'module.wsi-pyramid.obj.2', 'module.wsi-pyramid.obj.3', 'module.wsi-pyramid.obj.4'],
  prerequisites: ['field-map'],
  minutes: 60,
  /* Secciones del Taller, en orden: las usa el índice fijo (src/ui/indice.js) */
  sections: ['m2-sec-pyramid', 'm2-sec-optics', 'm2-sec-alias', 'm2-sec-nucleus', 'm2-sec-patch', 'm2-sec-fail', 'm2-sec-formats'],
  topics: [
    { id: 'pyr', title: 'm2.topic.pyr', body: 'm2.topic.pyr.body', section: 'm2-sec-pyramid' },
    { id: 'mag', title: 'm2.topic.mag', body: null, section: '' },
    { id: 'optics', title: 'm2.topic.optics', body: 'm2.topic.optics.body', section: 'm2-sec-optics' },
    { id: 'alias', title: 'm2.topic.alias', body: 'm2.topic.alias.body', section: 'm2-sec-alias' },
    { id: 'resample', title: 'm2.topic.resample', body: 'm2.topic.resample.body', section: 'm2-sec-nucleus' },
    { id: 'patch', title: 'm2.topic.patch', body: 'm2.topic.patch.body', section: 'm2-sec-patch' },
    { id: 'fail', title: 'm2.topic.fail', body: 'm2.topic.fail.body', section: 'm2-sec-fail' },
    { id: 'formats', title: 'm2.fmt.title', body: null, section: 'm2-sec-formats' }
  ],
  teacher: { steps: 6, disc: 4, err: 4 },
  questions: [
    { id: 'q1', correct: 1, jump: 'wsi-pyramid', anchor: 'm2-sec-pyramid' },
    { id: 'm2q1', correct: 1, jump: 'wsi-pyramid', anchor: 'm2-sec-fail' },
    { id: 'm2q2', correct: 2, jump: 'wsi-pyramid', anchor: 'm2-sec-patch' },
    { id: 'm2q3', correct: 0, jump: 'wsi-pyramid', anchor: 'm2-sec-nucleus' },
    { id: 'm2q4', correct: 3, jump: 'wsi-pyramid', anchor: 'm2-sec-pyramid' },
    { id: 'm2q5', correct: 1, jump: 'wsi-pyramid', anchor: 'm2-sec-patch' }
  ],
  references: ['openslide-paper', 'openslide-props', 'openslide-python', 'openslide-formats', 'dicom-wsi', 'ome-tiff', 'nyquist', 'shannon', 'abbe', 'inmersion'],
  camera: { pos: [0.4, 7.6, 11.8], target: [0.4, 1.8, 0], half: 6.2 }
};
