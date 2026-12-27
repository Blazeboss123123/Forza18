// Closed two-seat coupe, drawn as one implicit shape (side view, plan view and cross-section blended together), then meshed and cut into
// paint, glass, lamps and trim. Runs offline: node tools/bake-car-d.mjs. Car space: +Z forward, +X left, +Y up.
import { CAR } from '../spec.js';

const { abs, max, min, hypot, sqrt } = Math;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * .25; }, smin = (a, b, k) => -smax(-a, -b, k);
/** Monotone cubic through [x, y] points, x rising. */
function curve(P) {
  const n = P.length, d = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])), m = P.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  return x => { if (x <= P[0][0]) return P[0][1] + m[0] * (x - P[0][0]); if (x >= P[n - 1][0]) return P[n - 1][1] + m[n - 1] * (x - P[n - 1][0]); let i = 0; while (x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * P[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * P[i + 1][1] + (b - a) * h * m[i + 1]; };
}
const ell = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c), g = hypot(x / a / a, y / b / b, z / c / c); return k < 1e-6 ? -min(a, b, c) : k * (k - 1) / g; };

const grad = (f, x, y, z, e = 6e-4) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };

/** Surface nets, then every corner is moved onto the exact surface. */
function net(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, v = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i, id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  const C = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, c >> 1 & 1, c >> 2]), E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const s = C.map(([a, b, c]) => v[at(i + a, j + b, k + c)]); if (s.every(q => q > 0) || s.every(q => q <= 0)) continue; let p = [0, 0, 0], n = 0;
    for (const [a, b] of E) if (s[a] > 0 !== s[b] > 0) { const t = s[a] / (s[a] - s[b]); for (let q = 0; q < 3; q++) p[q] += C[a][q] + (C[b][q] - C[a][q]) * t; n++; }
    p = [x0 + (i + p[0] / n) * h, y0 + (j + p[1] / n) * h, z0 + (k + p[2] / n) * h]; const o = [...p];
    for (let q = 0; q < 4; q++) { const g = grad(f, ...p), d = clamp(f(...p) / max(g[3], .2), -h * .5, h * .5); for (let r = 0; r < 3; r++) p[r] = clamp(p[r] - g[r] * d, o[r] - h, o[r] + h); }
    id[at(i, j, k)] = pos.length / 3; pos.push(...p); nor.push(...grad(f, ...p, 2.5e-3).slice(0, 3));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[at(i, j, k)] > 0; for (const [d, q] of [[[1, 0, 0], [[0, 0, 0], [0, -1, 0], [0, -1, -1], [0, 0, -1]]], [[0, 1, 0], [[0, 0, 0], [0, 0, -1], [-1, 0, -1], [-1, 0, 0]]], [[0, 0, 1], [[0, 0, 0], [-1, 0, 0], [-1, -1, 0], [0, -1, 0]]]]) {
      if (a === v[at(i + d[0], j + d[1], k + d[2])] > 0) continue; const [A, B, D, F] = q.map(o => id[at(i + o[0], j + o[1], k + o[2])]); if (min(A, B, D, F) < 0) continue; idx.push(A, B, D, A, D, F);
    }
  }
  return { pos, nor, idx };
}

/** Splits a mesh along g(p, n) = 0. Returns [outside g > 0, inside g <= 0, cut edges]. */
function split(m, g) {
  const n = m.pos.length / 3, P = [...m.pos], N = [...m.nor], V = new Float64Array(n), made = new Map(), A = [], B = [], cut = [];
  for (let i = 0; i < n; i++) V[i] = g([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]);
  const mid = (a, b) => { const key = min(a, b) * 4e6 + max(a, b); let k = made.get(key); if (k !== undefined) return k; const t = V[a] / (V[a] - V[b]); k = P.length / 3; for (let q = 0; q < 3; q++) P.push(P[a * 3 + q] + (P[b * 3 + q] - P[a * 3 + q]) * t); const w = [0, 1, 2].map(q => N[a * 3 + q] + (N[b * 3 + q] - N[a * 3 + q]) * t), l = hypot(...w) || 1; N.push(w[0] / l, w[1] / l, w[2] / l); made.set(key, k); return k; };
  for (let i = 0; i < m.idx.length; i += 3) {
    const T = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], s = T.map(q => V[q] > 0), c = s[0] + s[1] + s[2]; if (c === 3) { A.push(...T); continue; } if (!c) { B.push(...T); continue; }
    const k = s.indexOf(c === 1), a = T[k], b = T[(k + 1) % 3], d = T[(k + 2) % 3], x = mid(a, b), y = mid(a, d), one = c === 1 ? A : B, two = c === 1 ? B : A; one.push(a, x, y); two.push(x, b, d, x, d, y); cut.push([x, y]);
  }
  const pack = idx => { const map = new Map(), pos = [], nor = [], out = idx.map(i => { let k = map.get(i); if (k === undefined) { k = pos.length / 3; map.set(i, k); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); } return k; }); return { pos, nor, idx: out }; };
  return [pack(A), pack(B), cut.map(e => e.map(i => ({ p: P.slice(i * 3, i * 3 + 3), n: N.slice(i * 3, i * 3 + 3) })))];
}
/** Signed distance to a polygon with corners rounded by r. */
const poly = (Q, r = 0) => { return (x, y) => { let d = 1e9, s = 1; const n = Q.length; for (let i = 0, j = n - 1; i < n; j = i++) { const [ax, ay] = Q[i], [bx, by] = Q[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2); if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) s = -s; } return s * sqrt(d) - r; }; };
const rrect = (cx, cy, w, h, r) => (x, y) => { const a = abs(x - cx) - w + r, b = abs(y - cy) - h + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };

const arch = (zc, yc, r) => p => hypot(p[2] - zc, p[1] - yc) - r;

const DEFAULT = {
  top: [[-2.36, 1.005], [-2.24, .992], [-2.08, .968], [-1.9, .955], [-1.6, .954], [-1.2, .945], [-.6, .915], [0, .895], [.5, .882], [.9, .852], [1.4, .795], [1.8, .725], [2.05, .655], [2.2, .595], [2.32, .52]],
  wide: [[-2.33, .70], [-2.24, .815], [-2.1, .885], [-1.9, .935], [-1.65, .968], [-1.36, .978], [-1.0, .955], [-.55, .91], [0, .885], [.6, .892], [1.0, .925], [1.36, .945], [1.7, .925], [1.95, .865], [2.12, .775], [2.25, .64], [2.34, .47]],
  low: [[-2.33, .275], [-2.0, .20], [-1.6, .15], [1.7, .14], [2.05, .15], [2.33, .20]],
  roof: [[-2.0, .84], [-1.75, .915], [-1.48, 1.00], [-1.12, 1.122], [-.82, 1.208], [-.5, 1.258], [-.2, 1.270], [.04, 1.252], [.24, 1.182], [.5, 1.045], [.76, .905], [1.0, .775]],
  face: [[.15, 2.18], [.30, 2.255], [.50, 2.285], [.66, 2.285], [.78, 2.262], [.86, 2.245], [.92, 2.262], [.97, 2.310], [1.02, 2.345], [1.3, 2.36]],
  k: { deck: .15, wing: .10, haunch: .15, cab: .085, join: .055, nose: .12, tail: .10 }, crown: .055, tumble: .075,
  wing: [.745, .640, 1.34, .205, .235, .62], haunch: [.775, .640, -1.36, .215, .315, .78], cab: [.735, .62, .085], noseZ: 2.315, noseLean: .30, noseCurve: .10, flare: 0, extra: null, ymax: 1.30,
  side: [[-1.08, 1.000], [-.94, 1.076], [-.70, 1.144], [-.35, 1.184], [-.02, 1.178], [.18, 1.092], [.44, .952], [.40, .935], [-1.02, .985]], sideR: .012, belt: .90,
  front: [[-.9, .93], [.595, .93], [.455, 1.190], [.30, 1.220], [-.9, 1.236]], frontZ: [-.05, 9], back: [[-.9, 1.012], [.54, 1.003], [.43, 1.172], [.30, 1.192], [-.9, 1.206]], backZ: [-1.75, -.6], backY: .95,
  door: [[-.66, .30], [-.70, .55], [-.62, .80], [-.62, 1.3], [.42, 1.3], [.60, .86], [.64, .60], [.60, .27]], hood: [[-.9, .74], [.40, .80], [.50, 1.4], [.62, 1.9], [-.9, 2.12]], lid: [[-.9, -2.6], [.60, -2.6], [.58, -1.70], [-.9, -1.70]],
  panel: [0, .700, .735, .066, .050], lamps: 'ring', lamp: { x: .555, y: .700, w: .118, h: .034, r: .030 }, plateY: .475, pipes: [[-.36, .262], [-.475, .262]],
  head: [[.46, .515], [.60, .600], [.76, .640], [.80, .600], [.70, .525], [.55, .490]], heads: 'slit', mouth: [[-.9, .235], [.44, .235], [.54, .30], [.46, .375], [-.9, .405]], intake: [[.60, .23], [.74, .25], [.73, .36], [.64, .37]], vent: null,
  mirror: [.965, .975, .43], antenna: true, spoiler: null, h: .0165, plate: ['57-20', '510'],
};
export const CARS = {
  kaze: {},
  // Boxy eighties coupe with bolted-on arches
  tora: {
    top: [[-2.34, .905], [-2.2, .895], [-2.0, .880], [-1.2, .872], [-.4, .862], [.5, .850], [1.2, .815], [1.9, .760], [2.18, .725], [2.32, .690]], wide: [[-2.33, .795], [-2.22, .838], [-2.0, .852], [-1.0, .862], [0, .865], [1.0, .862], [1.9, .842], [2.18, .815], [2.32, .765]],
    low: [[-2.33, .29], [-2.0, .20], [-1.6, .16], [1.7, .15], [2.05, .16], [2.33, .21]], roof: [[-2.1, .80], [-1.85, .885], [-1.55, .985], [-1.15, 1.135], [-.92, 1.225], [-.7, 1.262], [-.2, 1.272], [.10, 1.258], [.28, 1.195], [.55, 1.040], [.80, .890], [1.0, .775]],
    face: [[.15, 2.20], [.32, 2.275], [.50, 2.288], [.80, 2.275], [.88, 2.290], [1.0, 2.31], [1.3, 2.31]], k: { deck: .055, wing: .03, haunch: .03, cab: .06, join: .02, nose: .05, tail: .05 }, crown: .018, tumble: .045,
    wing: [.70, .60, 1.34, .12, .15, .5], haunch: [.70, .60, -1.36, .12, .15, .5], cab: [.735, .50, .045], noseZ: 2.30, noseLean: .16, noseCurve: .035, flare: .986,
    side: [[-1.10, .945], [-.93, 1.090], [-.72, 1.176], [-.35, 1.196], [.02, 1.186], [.20, 1.100], [.52, .915], [.46, .905], [-1.02, .905]], sideR: .008, belt: .87, front: [[-.9, .905], [.63, .905], [.53, 1.190], [.40, 1.216], [-.9, 1.226]], back: [[-.9, .930], [.60, .925], [.50, 1.165], [.40, 1.190], [-.9, 1.198]], backZ: [-2.0, -.75], backY: .88,
    hood: [[-.9, .84], [.60, .86], [.66, 2.10], [-.9, 2.16]], lid: [[-.9, -2.6], [.66, -2.6], [.66, -1.90], [-.9, -1.90]], panel: [0, .690, .775, .070, .012], lamps: 'block', lamp: { x: .575, y: .690, w: .165, h: .048, r: .008 }, plateY: .690, plateSlim: true, pipes: [[-.52, .25]],
    head: [[.42, .575], [.42, .672], [.765, .672], [.765, .575]], heads: 'square', mouth: [[-.9, .30], [.52, .30], [.52, .42], [-.9, .42]], intake: [[-.9, .585], [.375, .585], [.375, .662], [-.9, .662]], mirror: [.93, .955, .52], h: .021, plate: ['20-75', '512'],
  },
  // Wide long-nosed muscle car
  bison: {
    top: [[-2.36, .975], [-2.2, .968], [-1.9, .955], [-1.3, .955], [-.6, .940], [0, .935], [.6, .930], [1.2, .915], [1.8, .880], [2.15, .840], [2.32, .800]], wide: [[-2.33, .86], [-2.2, .925], [-1.9, .955], [-1.36, .975], [-.7, .945], [0, .930], [.8, .938], [1.36, .958], [1.9, .945], [2.2, .905], [2.34, .845]],
    low: [[-2.33, .29], [-2.0, .20], [-1.6, .16], [1.7, .15], [2.05, .16], [2.33, .19]], roof: [[-2.2, .84], [-1.95, .925], [-1.55, 1.045], [-1.15, 1.165], [-.80, 1.262], [-.5, 1.302], [-.2, 1.308], [-.02, 1.292], [.14, 1.225], [.36, 1.080], [.60, .930], [.8, .81]],
    face: [[.15, 2.20], [.34, 2.265], [.55, 2.275], [.70, 2.250], [.84, 2.265], [.92, 2.300], [1.0, 2.33], [1.3, 2.33]], k: { deck: .085, wing: .09, haunch: .13, cab: .075, join: .04, nose: .06, tail: .06 }, crown: .035, tumble: .065,
    wing: [.76, .70, 1.34, .195, .225, .62], haunch: [.785, .68, -1.36, .205, .320, .72], cab: [.765, .56, .065], noseZ: 2.325, noseLean: -.10, noseCurve: .06, extra: 'scoop', ymax: 1.36,
    side: [[-1.02, 1.03], [-.86, 1.140], [-.62, 1.205], [-.35, 1.222], [-.08, 1.206], [.08, 1.120], [.31, .985], [.26, .972], [-.96, 1.01]], belt: .94, front: [[-.9, .965], [.63, .965], [.49, 1.225], [.34, 1.255], [-.9, 1.268]], frontZ: [-.12, .72], back: [[-.9, 1.035], [.55, 1.025], [.44, 1.205], [.30, 1.228], [-.9, 1.240]], backZ: [-1.95, -.7], backY: .98,
    door: [[-.62, .30], [-.66, .55], [-.60, .80], [-.60, 1.4], [.30, 1.4], [.56, .90], [.60, .60], [.56, .27]], hood: [[-.9, .62], [.58, .66], [.62, 1.4], [.66, 2.12], [-.9, 2.2]], panel: [0, .735, .800, .072, .014], lamps: 'bars', lamp: { x: .600, y: .735, w: .155, h: .050, r: .01 }, pipes: [[-.56, .25], [-.655, .25], [.56, .25], [.655, .25]],
    head: [[-.9, .575], [-.9, .725], [.80, .725], [.80, .575]], heads: 'round', mouth: [[-.9, .27], [.60, .27], [.55, .41], [-.9, .41]], intake: [[.68, .26], [.80, .27], [.80, .38], [.72, .39]], mirror: [.985, 1.005, .34], h: .021, plate: ['77-02', '505'],
  },
  // Low wedge with the engine behind the seats
  raiden: {
    top: [[-2.36, .965], [-2.2, .960], [-1.9, .955], [-1.4, .960], [-.8, .940], [-.2, .890], [.4, .855], [.9, .800], [1.36, .725], [1.8, .620], [2.1, .535], [2.32, .455]], wide: [[-2.33, .90], [-2.2, .955], [-1.9, .978], [-1.36, .984], [-.8, .955], [-.3, .910], [.3, .900], [.9, .935], [1.36, .958], [1.8, .935], [2.1, .870], [2.34, .735]],
    low: [[-2.33, .34], [-2.05, .22], [-1.6, .14], [1.7, .13], [2.05, .13], [2.33, .15]], roof: [[-2.3, .82], [-1.9, .915], [-1.4, 1.015], [-.9, 1.105], [-.5, 1.160], [-.15, 1.178], [.12, 1.165], [.36, 1.105], [.70, .965], [1.05, .800], [1.3, .67]],
    face: [[.15, 2.12], [.34, 2.22], [.52, 2.27], [.66, 2.275], [.80, 2.255], [.90, 2.285], [.97, 2.325], [1.3, 2.33]], k: { deck: .06, wing: .07, haunch: .09, cab: .06, join: .035, nose: .05, tail: .05 }, crown: .030, tumble: .10,
    wing: [.77, .610, 1.36, .185, .262, .60], haunch: [.785, .660, -1.36, .195, .300, .70], cab: [.700, .66, .085], noseZ: 2.33, noseLean: .55, noseCurve: .16,
    side: [[-.78, 1.000], [-.62, 1.056], [-.35, 1.098], [-.05, 1.112], [.16, 1.090], [.38, 1.022], [.62, .918], [.56, .900], [-.72, .955]], belt: .87, front: [[-.9, .875], [.60, .875], [.455, 1.110], [.30, 1.135], [-.9, 1.146]], frontZ: [.05, 9], back: [[-.9, 1.000], [.40, .996], [.34, 1.090], [.24, 1.106], [-.9, 1.112]], backZ: [-1.5, -.6], backY: .97,
    door: [[-.50, .28], [-.62, .55], [-.56, .80], [-.50, 1.3], [.66, 1.3], [.78, .84], [.76, .55], [.70, .25]], hood: [[-.9, 1.18], [.44, 1.24], [.56, 1.7], [.60, 1.98], [-.9, 2.1]], lid: [[-.9, -2.12], [.50, -2.12], [.44, -1.50], [-.9, -1.46]], panel: [0, .745, .860, .036, .030], lamps: 'line', lamp: { x: .50, y: .745, w: .34, h: .010, r: .01 }, plateY: .56, pipes: [[-.09, .435], [.09, .435]],
    head: [[.52, .465], [.66, .565], [.84, .625], [.85, .585], [.74, .505], [.60, .452]], mouth: [[-.9, .175], [.38, .175], [.44, .235], [.34, .275], [-.9, .290]], intake: [[.50, .175], [.80, .20], [.80, .33], [.60, .33]], vent: [[-.70, .42], [-.98, .52], [-1.02, .74], [-.90, .80], [-.70, .66]], mirror: [.965, .930, .62], antenna: false, spoiler: { y: 1.185, z: -2.10, w: .86 }, h: .021, plate: ['11-50', '507'],
  },
};
// Rides that only stand at the kerb
export const VAN = { top: [[-2.36, 1.75], [-1.5, 1.76], [.2, 1.74], [1.0, 1.70], [1.35, 1.55], [1.75, 1.12], [2.1, .93], [2.32, .82]], wide: [[-2.33, .84], [-2.2, .895], [-1.0, .915], [1.0, .915], [2.0, .90], [2.33, .82]], roof: [[-2, .5], [0, .5], [1, .5]], k: { deck: .10, wing: .03, haunch: .03, cab: .05, join: .02, nose: .08, tail: .05 }, face: [[.15, 2.26], [.4, 2.29], [1.8, 2.27]], crown: .03, tumble: .05, wing: [.7, .55, 1.34, .1, .1, .3], haunch: [.7, .55, -1.36, .1, .1, .3], noseLean: .02, noseCurve: .05, flare: 0, ymax: 1.86,
  side: [[-2.0, 1.12], [-2.0, 1.55], [.95, 1.53], [1.38, 1.12]], belt: 1.0, front: [[-.9, 1.12], [.72, 1.12], [.68, 1.52], [-.9, 1.55]], frontZ: [.9, 9], back: [[-.9, 1.14], [.68, 1.14], [.66, 1.52], [-.9, 1.54]], backZ: [-9, -2.1], backY: 1.0, panel: [0, .40, .3, .02, .01], lamps: 'block', lamp: { x: .78, y: .88, w: .05, h: .13, r: .01 }, plateY: .56, head: [[.50, .66], [.50, .80], [.78, .80], [.78, .66]], heads: 'square', mirror: [.98, 1.16, 1.18], antenna: false, h: .05 };
CARS.van = VAN;

function design(over) {
const D = { ...DEFAULT, ...over }, K = D.k, top = curve(D.top), wide = curve(D.wide), low = curve(D.low), roof = curve(D.roof), face = curve(D.face);
function shape(X, y, z) {
  const x = abs(X), w = wide(z), u = x / w;
  const tall = step(.62, 1.0, y), tuck = step(.42, .14, y); // flanks lean in above the shoulder and are tucked in at the sill
  const side = x - w * (1 - D.tumble * tall - .055 * tuck) - .010 * Math.sin(clamp((y - .30) / .34) * Math.PI) * step(1.0, .5, abs(z)) * -1.2;
  const deck = y - top(z) + D.crown * u * u + D.crown * .64 * u ** 6;
  let f = smax(side, deck, K.deck); f = smax(f, low(z) - y, .07);
  // Nose leans back above the bumper, the tail is cut upright with a slight overhang.
  f = smax(f, z - D.noseZ + D.noseCurve * u * u + D.noseLean * max(0, y - .46) ** 1.4 + .12 * max(0, .34 - y), K.nose);
  f = smax(f, -z - face(y) + .085 * u * u * (K.tail / .10), K.tail - K.tail * .55 * step(.86, .96, y) * step(.95, .75, u));
  f = smin(f, ell(x - D.wing[0], y - D.wing[1], z - D.wing[2], D.wing[3], D.wing[4], D.wing[5]), K.wing); // front wings
  f = smin(f, ell(x - D.haunch[0], y - D.haunch[1], z - D.haunch[2], D.haunch[3], D.haunch[4], D.haunch[5]), K.haunch); // rear haunches
  if (D.flare) for (const [zc, yc, r] of [[1.36, .352, .455], [-1.36, .360, .468]]) f = smin(f, smax(smax(hypot(z - zc, (y - yc) * .96) - r, x - D.flare + .10 * max(0, y - yc - .22), .03), max(.6 - x, .19 - y), .02), .014); // bolted-on arches
  if (D.extra === 'scoop') f = smin(f, smax(smax(abs(x) - .24 - .05 * step(1.7, .8, z), y - .995 + .05 * step(1.1, .75, z) , .03), max(z - 1.45 - (y - .92) * 1.2, .70 - z, .80 - y), .03), .03);
  // Cabin
  const e = (z + .35) / 1.25, cw = (D.cab[0] - D.cab[1] * max(0, y - .88) - .32 * max(0, y - .88) ** 2) * (1 - .10 * e * e);
  let c = smax(x - cw, y - roof(z) + D.cab[2] * (x / .62) ** 2 + .03 * (x / .62) ** 4, K.cab); c = max(max(c, .70 - y), -z - 2.05);
  f = smin(f, c, K.join);
  return f;
}
// Outlines. Side window in (z, y), the other panes in (x, y).
const SIDE = poly(D.side, D.sideR);
const FRONT = poly(D.front, .010), BACK = poly(D.back, .022);
const DOOR = poly(D.door, .03), HOOD = poly(D.hood, .05), LID = poly(D.lid, .04);
const PANEL = rrect(...D.panel), LAMP = D.lamp;
const HEAD = poly(D.head, .012), MOUTH = poly(D.mouth, .02), INTAKE = poly(D.intake, .015), VENT = D.vent && poly(D.vent, .02);
return function designBody() {
  const parts = new Map(), put = (material, m, mirror = true) => { if (!m.idx.length) return; const key = material + mirror; let q = parts.get(key); if (!q) parts.set(key, q = { name: material, material, mirror, pos: [], nor: [], idx: [] }); const o = q.pos.length / 3; for (const v of m.pos) q.pos.push(v); for (const v of m.nor) q.nor.push(v); for (const i of m.idx) q.idx.push(i + o); };
  const h = D.h; let m = net(shape, [-2 * h, .08, -2.45], [1.06, D.ymax, 2.42], h), g; m = split(m, p => p[0] + 1e-7)[0];
  const cutOut = (mat, f, frame) => { let inner, edge; [m, inner, edge] = split(m, f); if (frame) { let ring; [ring, inner] = split(inner, (p, n) => f(p, n) + frame[1]); put(frame[0], ring); } if (mat) put(mat, inner); return edge; };
  // Wheel openings with a rolled edge and a dark well behind them
  for (const [zc, yc, r] of [[CAR.zFront, CAR.wheelRadiusFront, .388], [CAR.zRear, CAR.wheelRadiusRear, .398]]) {
    const A = arch(zc, yc, r), edge = cutOut(null, p => (p[0] > .5 ? A(p) : 1)); const lip = { pos: [], nor: [], idx: [] };
    for (const [a, b] of edge) { const o = lip.pos.length / 3, back = q => [q.p[0] - .035, q.p[1], q.p[2]], N = q => { const y = yc - q.p[1], z = zc - q.p[2], l = hypot(y, z); return [0, y / l, z / l]; }; lip.pos.push(...a.p, ...b.p, ...back(b), ...back(a)); lip.nor.push(...N(a), ...N(b), ...N(b), ...N(a)); lip.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    put('paint', lip);
    const well = { pos: [], nor: [], idx: [] }, S = 40; for (let i = 0; i <= S; i++) { const t = -.35 + (Math.PI + .7) * i / S, c = Math.cos(t), s = Math.sin(t); for (const x of [.61, .92]) { well.pos.push(x, yc + s * (r + .014), zc + c * (r + .014)); well.nor.push(0, -s, -c); } if (i < S) { const o = i * 2; well.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    const c0 = well.pos.length / 3; well.pos.push(.61, yc, zc); well.nor.push(1, 0, 0); for (let i = 0; i <= S; i++) { const t = i / S * 6.2832; well.pos.push(.61, max(.2, yc + Math.sin(t) * (r + .02)), zc + Math.cos(t) * (r + .02)); well.nor.push(1, 0, 0); if (i < S) well.idx.push(c0, c0 + 1 + i, c0 + 2 + i); } put('gap', well);
  }
  const G = ['blackPlastic', .017];
  cutOut('glass', p => (p[0] > .36 && p[1] > D.belt ? SIDE(p[2], p[1]) : .5), G);
  cutOut('glass', p => (p[2] > D.frontZ[0] && p[2] < D.frontZ[1] && p[1] > .85 ? FRONT(p[0], p[1]) : .5), G);
  cutOut('glass', p => (p[2] < D.backZ[1] && p[2] > D.backZ[0] && p[1] > D.backY ? BACK(p[0], p[1]) : .5), G);
  cutOut('blackPlastic', p => (p[2] < -1.9 ? PANEL(p[0], p[1]) : .5));
  if (!D.plateSlim) cutOut('blackPlastic', p => (p[2] < -1.9 && p[1] < D.plateY + .125 && PANEL(p[0], p[1]) > .001 ? rrect(0, D.plateY, .195, .086, .02)(p[0], p[1]) : .5));
  if (VENT) cutOut('gap', p => (p[0] > .6 && p[2] < -.4 && p[2] > -1.2 ? VENT(p[2], p[1]) : .5), ['blackPlastic', .014]);
  cutOut('dark', p => (p[2] > 1.7 ? HEAD(p[0], p[1]) : .5), ['blackPlastic', .006]);
  cutOut('gap', p => (p[2] > 1.9 ? MOUTH(p[0], p[1]) : .5), ['blackPlastic', .014]); cutOut('gap', p => (p[2] > 1.7 ? INTAKE(p[0], p[1]) : .5), ['blackPlastic', .012]);
  cutOut('carbon', p => p[1] - (p[2] < -1.75 ? .325 : .205 + .02 * step(1.6, 2.2, p[2])));
  // Shut lines
  const line = (f, on) => D.lite ? 0 : lineAt(f, on), lineAt = (f, on) => cutOut('gap', (p, n) => (on(p, n) ? abs(f(p)) - .0021 : .5));
  line(p => DOOR(p[2], p[1]), p => p[0] > .45 && p[1] < 1.17); line(p => HOOD(p[0], p[2]), (p, n) => n[1] > .4 && p[2] > .74 && p[1] > .5); line(p => LID(p[0], p[2]), (p, n) => n[1] > .3 && p[2] < -1.60 && p[1] > .85);
  put('paint', m);

  // Small solids
  const put0 = put; if (D.lite) { return { D, parts0: parts }; }
  const lathe = (mat, c, prof, axis = 2, mirror = true, seg = 28) => { const o = { pos: [], nor: [], idx: [] }, n = prof.length; for (let i = 0; i <= seg; i++) { const t = i / seg * 6.2832, C = Math.cos(t), S = Math.sin(t); prof.forEach(([r, a], j) => { const q = prof[max(j - 1, 0)], w = prof[min(j + 1, n - 1)], dr = w[0] - q[0], da = w[1] - q[1], l = hypot(dr, da) || 1, nr = -da / l, na = dr / l; const P = axis === 2 ? [C * r, S * r, a] : [C * r, a, S * r], N = axis === 2 ? [C * nr, S * nr, na] : [C * nr, na, S * nr]; o.pos.push(c[0] + P[0], c[1] + P[1], c[2] + P[2]); o.nor.push(...N); }); } for (let i = 0; i < seg; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = a + n; o.idx.push(a, a + 1, b, b, a + 1, b + 1); } put(mat, o, mirror); };
  const rear = (x, y) => { let a = -2.6, b = -1.9; for (let k = 0; k < 40; k++) { const c = (a + b) / 2; if (shape(x, y, c) > 0) a = c; else b = c; } return b; }, fore = (x, y) => { let a = 2.6, b = 1.5; for (let k = 0; k < 40; k++) { const c = (a + b) / 2; if (shape(x, y, c) > 0) a = c; else b = c; } return b; };
  const tube = (mat, pts, r, closed = true, mirror = true) => { const o = { pos: [], nor: [], idx: [] }, n = pts.length, K = 10; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...T), t = T.map(v => v / l), U = [0, 0, 1], X = [U[1] * t[2] - U[2] * t[1], U[2] * t[0] - U[0] * t[2], U[0] * t[1] - U[1] * t[0]], xl = hypot(...X), u = X.map(v => v / xl), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]; for (let k = 0; k < K; k++) { const c = Math.cos(k / K * 6.2832), s = Math.sin(k / K * 6.2832), N = [0, 1, 2].map(q => u[q] * c + w[q] * s); o.pos.push(...N.map((v, q) => pts[i][q] + v * r)); o.nor.push(...N); const A = i * K + k, B = i * K + (k + 1) % K, C = ((i + 1) % n) * K + k, D = ((i + 1) % n) * K + (k + 1) % K; if (closed || i < n - 1) o.idx.push(A, C, B, B, C, D); } } put(mat, o, mirror); };
  const stadium = (cx, cy, w, hh, r, n = 64) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.2832, c = Math.cos(t), s = Math.sin(t); let a = 0, b = 1; const f = rrect(cx, cy, w, hh, r); for (let k = 0; k < 30; k++) { const q = (a + b) / 2; if (f(cx + c * q, cy + s * q) < 0) a = q; else b = q; } return [cx + c * a, cy + s * a]; });
  const plateOn = (mat, x0, x1, y0, y1, lift = .004, at = rear, sg = -1, nx = 14) => { const o = { pos: [], nor: [], idx: [] }; for (let i = 0; i <= nx; i++) for (let j = 0; j <= 3; j++) { const x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / 3, z = at(x, y), g = grad(shape, x, y, z, 3e-3); o.pos.push(x + g[0] * lift, y + g[1] * lift, z + g[2] * lift); o.nor.push(g[0], g[1], g[2]); if (i < nx && j < 3) { const q = i * 4 + j; o.idx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); } } put(mat, o); };
  if (D.lamps === 'ring') {
  tube('lightRed', stadium(LAMP.x, LAMP.y, LAMP.w, LAMP.h, LAMP.r).map(([x, y]) => [x, y, rear(x, y) - .003]), .0068); tube('dark', stadium(LAMP.x, LAMP.y, LAMP.w + .014, LAMP.h + .014, LAMP.r + .01).map(([x, y]) => [x, y, rear(x, y) - .001]), .005);
  for (const y of [.722, .700, .678]) tube('dark', Array.from({ length: 30 }, (_, i) => { const x = -.40 + .80 * i / 29; return [x, y, rear(x, y) - .001]; }), .0034, false, false); // fine ribs between the lamps
  lathe('chrome', [.355, .700, rear(.355, .7) + .002], [[.0165, .004], [.0165, -.006], [.012, -.012], [.0001, -.0145]].map(q => q));
  } else if (D.lamps === 'block') { plateOn('lightRed', LAMP.x - LAMP.w, LAMP.x + LAMP.w * .35, LAMP.y - LAMP.h, LAMP.y + LAMP.h); plateOn('lightRedOff', LAMP.x + LAMP.w * .42, LAMP.x + LAMP.w, LAMP.y - LAMP.h, LAMP.y + LAMP.h); }
  else if (D.lamps === 'bars') { for (const q of [-1, 0, 1]) plateOn('lightRed', LAMP.x + q * .105 - .036, LAMP.x + q * .105 + .036, LAMP.y - LAMP.h, LAMP.y + LAMP.h, .005, rear, -1, 5); }
  else plateOn('lightRed', .001, LAMP.x + LAMP.w, LAMP.y - LAMP.h, LAMP.y + LAMP.h, .005, rear, -1, 40);
  for (const [x, py] of D.pipes) { const z = rear(abs(x), max(.33, py)) - .015; lathe('steel', [x, py, z], [[.034, .16], [.037, .0], [.0355, -.004], [.031, -.002], [.030, .12]], 2, false); lathe('gap', [x, py, z + .06], [[.031, 0], [.0001, 0]], 2, false); }
  if (D.heads === 'slit' && !D.spoiler) {
  tube('lightWhite', Array.from({ length: 24 }, (_, i) => { const t = i / 23, x = .505 + .255 * t, y = .537 + .078 * t ** .8; return [x, y, fore(x, y) + .002]; }), .0055, false);
  lathe('lens', [.655, .570, fore(.655, .57) - .004], [[.030, -.004], [.024, .010], [.0001, .015]]); lathe('lightWhite', [.655, .570, fore(.655, .57) - .005], [[.017, 0], [.012, .006], [.0001, .008]]);
  } else if (D.heads === 'slit') tube('lightWhite', Array.from({ length: 24 }, (_, i) => { const t = i / 23, x = .60 + .22 * t, y = .487 + .105 * t; return [x, y, fore(x, y) + .003]; }), .0065, false);
  else if (D.heads === 'square') { const Q = D.head, x0 = Q[0][0] + .02, x1 = Q[2][0] - .02, y0 = Q[0][1] + .014, y1 = Q[1][1] - .014, m = (x0 + x1) / 2; plateOn('lens', x0, m - .008, y0, y1, .004, fore); plateOn('lens', m + .008, x1, y0, y1, .004, fore); for (const c of [(x0 + m) / 2, (m + x1) / 2]) plateOn('lightWhite', c - .045, c + .045, y0 + .018, y1 - .018, .007, fore, 1, 6); }
  else for (const x of [.66, .50]) { const z = fore(x, .65); lathe('chrome', [x, .65, z - .01], [[.066, -.01], [.066, .016], [.056, .018], [.054, .004]]); lathe('lightWhite', [x, .65, z - .006], [[.050, .002], [.034, .010], [.0001, .013]]); }
  // Mirrors
  const mir = net((x, y, z) => smin(max(ell(x - .965, y - .975, z - .43, .105, .062, .085), .385 - z), max(abs(y - .940 + .10 * (x - .88)) - .010, abs(z - .455) - .022, abs(x - .86) - .09), .02), [.74, .86, .30], [1.10, 1.07, .56], .008); for (let i = 0; i < mir.pos.length; i += 3) { mir.pos[i] += D.mirror[0] - .965; mir.pos[i + 1] += D.mirror[1] - .975; mir.pos[i + 2] += D.mirror[2] - .43; }
  const [MX, MY, MZ] = D.mirror; put('paint', split(mir, p => (p[2] < MZ - .0425 && p[0] > MX - .08 ? hypot((p[0] - MX) / .088, (p[1] - MY) / .048) - 1 : 1))[0]); put('mirrorGlass', split(mir, p => (p[2] < MZ - .0425 && p[0] > MX - .08 ? hypot((p[0] - MX) / .088, (p[1] - MY) / .048) - 1 : 1))[1]);
  if (D.spoiler) { const S = D.spoiler, w = net((x, y, z) => smin(smax(max(abs(y - S.y + .10 * (z - S.z)) - .012, abs(z - S.z) - .14), abs(x) - S.w, .01), max(abs(x - .52) - .012, abs(z - S.z - .05 - (S.y - y) * .3) - .07, y - S.y, S.y - .26 - y), .01), [-.02, S.y - .27, S.z - .2], [S.w + .03, S.y + .05, S.z + .32], .011); put('carbon', split(w, p => p[0] + 1e-7)[0]); const e = net((x, y, z) => smax(max(abs(x - S.w) - .010, abs(z - S.z) - .16), abs(y - S.y + .02) - .075, .02), [S.w - .03, S.y - .12, S.z - .19], [S.w + .03, S.y + .08, S.z + .19], .011); put('carbon', e); }
  if (D.antenna) tube('dark', [[.33, 1.17, -.80], [.335, 1.28, -.875], [.34, 1.39, -.955]], .0028, false, false);
  // Plate
  const z0 = min(rear(0, D.plateY - .065), rear(0, D.plateY + .065)) - .010; const box = (mat, w, hh, z, d) => { const o = { pos: [], nor: [], idx: [] }; const face = (P, N) => { const k = o.pos.length / 3; for (const p of P) { o.pos.push(...p); o.nor.push(...N); } o.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }; const y0 = D.plateY - hh, y1 = D.plateY + hh; face([[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]], [0, 0, -1]); face([[-w, y1, z], [w, y1, z], [w, y1, z + d], [-w, y1, z + d]], [0, 1, 0]); face([[-w, y0, z], [w, y0, z], [w, y0, z + d], [-w, y0, z + d]], [0, -1, 0]); for (const s of [-1, 1]) face([[s * w, y0, z], [s * w, y1, z], [s * w, y1, z + d], [s * w, y0, z + d]], [s, 0, 0]); put(mat, o, false); };
  box('plate', .150, .074, z0 - .004, .02); box('blackPlastic', .158, .082, z0 - .001, .03);
  return { D, parts: [...parts.values()], plateZ: z0 - .0045, put, parts0: parts };
}
}
export const designCar = id => design(CARS[id])();
export const designCoarse = (id, h) => design({ ...CARS[id], h, lite: true })();
