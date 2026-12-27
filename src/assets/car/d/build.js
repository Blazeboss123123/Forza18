// Bodies of the cars: baked by tools/bake-car-d.mjs from design.js.
import kaze from './kaze.bin'; import tora from './tora.bin'; import bison from './bison.bin'; import raiden from './raiden.bin';
import { decode } from '../b/pack.js';
import { finish } from '../b/finish.js';
const BINS = { kaze, tora, bison, raiden };
export const buildBody = (id = 'kaze') => finish(decode(BINS[id] || kaze));
