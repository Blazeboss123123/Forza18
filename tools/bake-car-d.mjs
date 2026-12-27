// Draws the car bodies and writes the packed triangles: node tools/bake-car-d.mjs [preview.json] [only]
import fs from 'node:fs'; import path from 'node:path'; import * as esbuild from 'esbuild'; import { ESBUILD, ROOT } from './server.mjs';
const dir = path.join(ROOT, 'src/assets/car/d');
const r = await esbuild.build({ ...ESBUILD, stdin: { contents: `export { designCar, designCoarse } from './design.js'; export { encode } from '../b/pack.js'; export { lettering, textWidth } from '../fittings/geo.js';`, resolveDir: dir } });
const { designCar, designCoarse, encode, lettering, textWidth } = await (async () => { const f = path.join(ROOT, '.car-d.tmp.mjs'); fs.writeFileSync(f, r.outputFiles[0].contents); try { return await import(f); } finally { fs.unlinkSync(f); } })();
for (const id of (process.argv[3] || 'kaze,tora,bison,raiden').split(',')) {
  const d = designCar(id), text = (str, h, y0, o) => { const w = textWidth(str, o.track) * h, m = lettering(str, (u, v, k) => [-(u * h - w / 2), y0 + (v - .5) * h, d.plateZ - k * .0012 + (1 - k) * .0006], { split: .3, ...o }); d.put('blackPlastic', { pos: m.p, nor: m.n, idx: m.i }, false); };
  text(d.D.plate[0], .066, d.D.plateY - .016, { track: .22, weight: .16 }); text(d.D.plate[1], .022, d.D.plateY + .047, { track: .3, weight: .16 });
  const parts = [...d.parts0.values()], bin = encode(parts); fs.writeFileSync(path.join(dir, id + '.bin'), bin); if (process.argv[2]) fs.writeFileSync(process.argv[2] + id + '.json', JSON.stringify(parts));
  console.log(id, (bin.length / 1e6).toFixed(2) + ' MB', parts.reduce((s, p) => s + p.idx.length / 3 * (p.mirror ? 2 : 1), 0), 'triangles');
}
if (!process.argv[3]) for (const id of ['tora', 'bison', 'van']) { const parts = [...designCoarse(id, .066).parts0.values()].filter(p => p.idx.length > 60 && !/mirror|lens|chrome|steel/.test(p.name)); for (const p of parts) p.name = id; fs.writeFileSync(path.join(dir, 'parked-' + id + '.bin'), encode(parts)); console.log('parked', id, parts.reduce((s, p) => s + p.idx.length / 3 * 2, 0)); }
