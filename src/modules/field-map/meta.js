/* Registro del módulo (parte ligera). M0 · Mapa del pipeline.
 * `topics` son los temas propios del Apoyo (ver src/ui/apoyo.js); `section` es el id de la sección del Taller que abre cada tema. */
export default {
  id: 'field-map',
  title: 'module.field-map.title',
  nav: 'module.field-map.nav',
  objectives: ['module.field-map.obj.0', 'module.field-map.obj.1', 'module.field-map.obj.2'],
  prerequisites: [],
  minutes: 30,
  topics: [
    { id: 'map', title: 'm0.topic.map', body: 'm0.topic.map.body', section: 'm0-sec-pipeline' },
    { id: 'scanner', title: 'm0.node.scanner.name' },
    { id: 'wsi-pyramid', title: 'm0.node.wsi-pyramid.name' },
    { id: 'qc-tiling', title: 'm0.node.qc-tiling.name' },
    { id: 'encoder-shift', title: 'm0.node.encoder-shift.name' },
    { id: 'mil-attention', title: 'm0.node.mil-attention.name' },
    { id: 'xai-threshold', title: 'm0.node.xai-threshold.name' },
    { id: 'real', title: 'm0.topic.real', section: 'm0-sec-real' }
  ],
  teacher: { steps: 4, disc: 3, err: 3 },
  questions: [
    { id: 'q2', correct: 2, jump: 'field-map', anchor: 'm0-sec-pipeline' },
    { id: 'm0q1', correct: 1, jump: 'field-map', anchor: 'm0-sec-real' },
    { id: 'm0q2', correct: 3, jump: 'field-map', anchor: 'm0-sec-pipeline' },
    { id: 'm0q3', correct: 0, jump: 'field-map', anchor: 'm0-sec-real' },
    { id: 'm0q4', correct: 2, jump: 'field-map', anchor: 'm0-sec-pipeline' }
  ],
  references: ['campanella', 'lu-clam', 'zarella', 'openslide-paper'],
  camera: { pos: [0.4, 7.6, 11.8], target: [0.4, 1.8, 0], half: 6.2 }
};
