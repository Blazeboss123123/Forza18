// The street plan of Kazemachi. Everything else (ground, kerbs, houses, physics, shaders) follows from these numbers.
// x points east, z points south, metres. Streets run along both axes, a roundabout sits in the middle.
export const XS = [-280, -190, -100, 0, 95, 185, 280], WX = [7.5, 6, 6, 8.5, 6, 6, 7.5];
export const ZS = [-270, -180, -90, 0, 100, 190, 270], WZ = [7.5, 6, 6, 8.5, 6, 6, 7.5];
export const RC = 6, RING = 34, ISLAND = 9.5, KERB = 0.12, WALK = 4.6;
export const PARK = [-100, 0, 0, 100], LOT = [95, 185, 100, 190]; // x0, x1, z0, z1 between street middles
export const SIZE = 1024;
const NX = ['Harbour Street', 'Foundry Street', 'Lantern Street', 'Central Avenue', 'Market Street', 'Signal Street', 'East Quay'], NZ = ['North Quay', 'Temple Row', 'Arcade Street', 'Kaze Boulevard', 'Park Row', 'Garage Row', 'South Quay'];
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const hill = (x, z) => 5.5 * Math.sin(x / 125 + .9) * Math.cos(z / 150 - .4) + 2.5 * Math.sin((x + z) / 95);
const gap = (v, S, W) => { let b = 1e9; for (let i = 0; i < S.length; i++) b = Math.min(b, Math.abs(v - S[i]) - W[i]); return b; };
/** Metres to the kerb: positive on the pavement and in the blocks, negative on the road. */
export function kerbAt(x, z) {
  const a = gap(x, XS, WX), b = gap(z, ZS, WZ), p = Math.max(RC - a, 0), q = Math.max(RC - b, 0), c = Math.hypot(x, z);
  let d = p > 0 || q > 0 ? RC - Math.hypot(p, q) : Math.min(a, b); return Math.max(Math.min(d, c - RING), ISLAND - c);
}
export const heightAt = (x, z) => hill(x, z) + KERB * step(0, .38, kerbAt(x, z));
export const PLAN_GLSL = /* glsl */`
const float XS[7]=float[7](${XS.map(v => v.toFixed(1))}), WX[7]=float[7](${WX.map(v => v.toFixed(1))}), ZS[7]=float[7](${ZS.map(v => v.toFixed(1))}), WZ[7]=float[7](${WZ.map(v => v.toFixed(1))});
// xy: metres to the closest street edge of both families, zw: signed offset from the middle of those streets, iw: half widths
void streets(vec2 P,out vec2 b,out vec2 off,out vec2 hw){ b=vec2(1e3); off=vec2(0.); hw=vec2(6.); for(int i=0;i<7;i++){ float a=P.x-XS[i], e=abs(a)-WX[i]; if(e<b.x){ b.x=e; off.x=a; hw.x=WX[i]; } a=P.y-ZS[i]; e=abs(a)-WZ[i]; if(e<b.y){ b.y=e; off.y=a; hw.y=WZ[i]; } } }
float kerbAt(vec2 P,vec2 b){ vec2 q=max(${RC.toFixed(1)}-b,0.); float c=length(P), d=q.x>0.||q.y>0.?${RC.toFixed(1)}-length(q):min(b.x,b.y); return max(min(d,c-${RING.toFixed(1)}),${ISLAND.toFixed(1)}-c); }
// Street lamps stand every 30 m on both sides. Their light on a level surface at P.
float lampPool(vec2 P,vec2 b,vec2 off,vec2 hw){ float s=0.; for(int k=0;k<2;k++){ float o=k==0?off.x:off.y, w=k==0?hw.x:hw.y, t=k==0?P.y:P.x; if((k==0?b.x:b.y)>14.) continue; for(int j=0;j<2;j++){ float side=j==0?1.:-1., u=mod(t+(j==0?0.:15.)+15.,30.)-15.; vec2 r=vec2(o-side*(w-1.6),u); s+=1./sq(1.+dot(r,r)/24.); } } return s; }
`;

/** Streets as polylines for the map, resets and names. */
export function buildStreets() {
  const list = [], mk = (id, name, width, at) => { const n = 561, r = { id, name, n, step: 1, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n), width: new Float32Array(n).fill(width) }; for (let i = 0; i < n; i++) at(r, i); list.push(r); };
  XS.forEach((X, k) => mk('x' + k, NX[k], WX[k] * 2, (r, i) => { r.x[i] = X; r.z[i] = Math.min(270, i - 280 + 10); r.tz[i] = 1; r.y[i] = hill(X, r.z[i]); })); ZS.forEach((Z, k) => mk('z' + k, NZ[k], WZ[k] * 2, (r, i) => { r.z[i] = Z; r.x[i] = i - 280; r.tx[i] = 1; r.y[i] = hill(r.x[i], Z); }));
  return list;
}

/** Closed racing line with rounded corners: [x, z, radius]. */
const CIRCUIT = [[0, 0, 34], [185, 0, 15], [185, -180, 14], [-100, -180, 15], [-100, -270, 14], [-280, -270, 17], [-280, 100, 15], [-100, 100, 14], [-100, 190, 14], [0, 190, 15]];
export function buildCircuit(speedProfile) {
  const P = CIRCUIT, n = P.length, X = [], Z = [], W = []; const start = [0, 120];
  const dir = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [x / l, z / l, l]; };
  const wide = (x, z) => { const a = Math.min(...XS.map((v, i) => Math.abs(x - v) < WX[i] ? -WX[i] : 99)), b = Math.min(...ZS.map((v, i) => Math.abs(z - v) < WZ[i] ? -WZ[i] : 99)); const w = a < 0 && b < 0 ? -Math.max(a, b) : -Math.min(a, b); return w > 0 ? w * 2 : 12; };
  for (let i = 0; i < n; i++) {
    const A = P[(i + n - 1) % n], B = P[i], C = P[(i + 1) % n], d0 = dir(A, B), d1 = dir(B, C), r = B[2], prev = A[2], from = [A[0] + d0[0] * prev, A[1] + d0[1] * prev], to = [B[0] - d0[0] * r, B[1] - d0[1] * r], L = Math.hypot(to[0] - from[0], to[1] - from[1]), m = Math.round(L);
    for (let k = 0; k < m; k++) { X.push(from[0] + (to[0] - from[0]) * k / m); Z.push(from[1] + (to[1] - from[1]) * k / m); }
    const o = [to[0] + d1[0] * r, to[1] + d1[1] * r], a = Math.round(r * Math.PI / 2); for (let k = 0; k < a; k++) { const t = k / a * Math.PI / 2; X.push(o[0] - d1[0] * r * Math.cos(t) + d0[0] * r * Math.sin(t)); Z.push(o[1] - d1[1] * r * Math.cos(t) + d0[1] * r * Math.sin(t)); }
  }
  let s0 = 0, bd = 1e9; for (let i = 0; i < X.length; i++) { const d = (X[i] - start[0]) ** 2 + (Z[i] - start[1]) ** 2; if (d < bd) { bd = d; s0 = i; } }
  const N = X.length, f = () => new Float32Array(N), line = { n: N, x: f(), y: f(), z: f(), tx: f(), tz: f(), width: f(), curvature: f(), s: f() };
  for (let i = 0; i < N; i++) { const k = (s0 + i) % N; line.x[i] = X[k]; line.z[i] = Z[k]; line.y[i] = heightAt(X[k], Z[k]); line.width[i] = wide(X[k], Z[k]); }
  let len = 0; for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N, dx = line.x[b] - line.x[a], dz = line.z[b] - line.z[a], l = Math.hypot(dx, dz); line.tx[i] = dx / l; line.tz[i] = dz / l; line.s[i] = len; len += Math.hypot(line.x[b] - line.x[i], line.z[b] - line.z[i]); }
  for (let i = 0; i < N; i++) { const a = (i + N - 2) % N, b = (i + 2) % N; line.curvature[i] = (line.tx[b] * line.tz[a] - line.tz[b] * line.tx[a]) / 4; }
  line.step = len / N; line.speed = speedProfile(line.curvature, line.step); const cps = 10, checkpoints = Array.from({ length: cps }, (_, c) => { const i = Math.round(c * N / cps); return { x: line.x[i], y: line.y[i], z: line.z[i], heading: Math.atan2(line.tx[i], line.tz[i]), width: line.width[i] + 3, s: line.s[i], index: i }; });
  return { id: 'city', name: 'Kazemachi Circuit', lengthM: len, line, checkpoints, legs: [], climb: 0, start: { x: line.x[0], y: line.y[0], z: line.z[0], heading: Math.atan2(line.tx[0], line.tz[0]) }, lapSeconds: line.speed.reduce((a, v) => a + line.step / v, 0) };
}
