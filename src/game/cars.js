// The four cars. Shapes live in assets/car/d/design.js, here is how they drive. Every value replaces one of vehicle/params.js.
import { TUNE } from './vehicle/params.js';
export const CARS = [
  { id: 'kaze', name: 'Kaze GT', text: 'Balanced coupe. Easy to hold sideways.', specs: [['Power', '740 hp'], ['Weight', '1,460 kg'], ['Best at', 'Everything']], tune: {} },
  { id: 'tora', name: 'Tora 86', text: 'Light and lively. Slides early, brakes late.', specs: [['Power', '430 hp'], ['Weight', '1,020 kg'], ['Best at', 'Drifting']], tune: { 'engine.scale': .86, 'body.massFactor': .72, 'body.dragArea': .98, 'tyre.muRear': 1.0, 'tyre.mu': .98, 'aids.anglePower': .70, 'body.inertia.1': 1950 } },
  { id: 'bison', name: 'Bison V8', text: 'Heavy hitter. Wins every shove, hates tight bends.', specs: [['Power', '810 hp'], ['Weight', '1,850 kg'], ['Best at', 'Ramming']], tune: { 'engine.scale': 1.08, 'body.massFactor': 1.36, 'body.dragArea': .95, 'tyre.mu': .95, 'tyre.muRear': 1.03, 'body.inertia.1': 2650, 'steering.keyRate.0': 6.6 } },
  { id: 'raiden', name: 'Raiden R', text: 'Low, wide and planted. The fastest lap, the smallest slide.', specs: [['Power', '860 hp'], ['Weight', '1,390 kg'], ['Best at', 'Racing']], tune: { 'engine.scale': 1.10, 'body.massFactor': .95, 'body.dragArea': .74, 'body.downforceArea': 1.55, 'tyre.mu': 1.07, 'tyre.muRear': 1.17, 'aids.anglePower': .52, 'aids.tractionDrift': 1.8 } },
];
export const carOf = id => CARS.find(c => c.id === id) || CARS[0];
const FACTORY = structuredClone(TUNE);
export function applyTune(id, T = TUNE) { for (const k in FACTORY) if (typeof FACTORY[k] === 'object') Object.assign(T[k], structuredClone(FACTORY[k])); /* the parts of the vehicle hold on to these objects */ for (const [path, v] of Object.entries(carOf(id).tune)) { const p = path.split('.'); let o = T; while (p.length > 1) o = o[p.shift()]; o[p[0]] = v; } return T; }
applyTune.inertia = () => TUNE.body.inertia[1];
