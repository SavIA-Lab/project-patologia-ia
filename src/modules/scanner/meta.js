/* Registro del módulo (parte ligera). M1 · Muestra y escáner genérico. */
export default {
  id: 'scanner',
  title: 'module.scanner.title',
  nav: 'module.scanner.nav',
  objectives: ['module.scanner.obj.0', 'module.scanner.obj.1', 'module.scanner.obj.2', 'module.scanner.obj.3'],
  prerequisites: ['field-map'],
  minutes: 45,
  /* Secciones del Taller, en orden: las usa el índice fijo (src/ui/indice.js) */
  sections: ['m1-sec-sample', 'm1-sec-scan', 'm1-sec-comp', 'm1-sec-out', 'm1-sec-art', 'm1-sec-fail', 'm1-sec-profile'],
  topics: [
    { id: 'types', title: 'm1.types.title', body: null, section: 'm1-sec-scan' },
    { id: 'art', title: 'm1.topic.art', body: 'm1.topic.art.body', section: 'm1-sec-art' },
    { id: 'zdepth', title: 'm1.topic.zdepth', body: 'm1.topic.zdepth.body', section: '' },
    { id: 'compression', title: 'm1.topic.compression', body: 'm1.topic.compression.body', section: '' },
    { id: 'stain', title: 'm1.topic.stain', body: 'm1.topic.stain.body', section: 'm1-sec-sample' }
  ],
  teacher: { steps: 5, disc: 3, err: 3 },
  questions: [
    { id: 'm1q1', correct: 2, jump: 'scanner', anchor: 'm1-sec-out' },
    { id: 'm1q2', correct: 1, jump: 'scanner', anchor: 'm1-sec-scan' },
    { id: 'm1q3', correct: 0, jump: 'scanner', anchor: 'm1-sec-art' },
    { id: 'm1q4', correct: 3, jump: 'scanner', anchor: 'm1-sec-fail' },
    { id: 'm1q5', correct: 1, jump: 'scanner', anchor: 'm1-sec-art' }
  ],
  references: ['zarella', 'openslide-paper', 'openslide-formats', 'campanella'],
  camera: { pos: [0.4, 7.6, 11.8], target: [0.4, 1.8, 0], half: 6.2 }
};
