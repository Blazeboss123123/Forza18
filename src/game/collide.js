// Cars and loose things against each other: oriented boxes on the ground plane, solved with impulses at the point of contact.
const P = [0, 0, 0, 0];
/** a, b: { x, z, s, c (heading = (s, c)), hl, hw }. out: nx, nz from b to a, depth, x, z of the contact. */
export function boxContact(a, b, out) {
  const dx = a.x - b.x, dz = a.z - b.z; let best = 1e9, nx = 0, nz = 0;
  for (let k = 0; k < 4; k++) { // forward and side axes of both
    const o = k < 2 ? a : b, ax = k & 1 ? o.c : o.s, az = k & 1 ? -o.s : o.c, ra = Math.abs(a.s * ax + a.c * az) * a.hl + Math.abs(a.c * ax - a.s * az) * a.hw, rb = Math.abs(b.s * ax + b.c * az) * b.hl + Math.abs(b.c * ax - b.s * az) * b.hw, d = dx * ax + dz * az, pen = ra + rb - Math.abs(d);
    if (pen <= 0) return false; if (pen < best) { best = pen; const w = d < 0 ? -1 : 1; nx = ax * w; nz = az * w; }
  }
  let sx = 0, sz = 0, n = 0; for (let k = 0; k < 2; k++) { const u = k ? b : a, v = k ? a : b; for (let i = 0; i < 4; i++) { const l = i & 1 ? u.hl : -u.hl, w = i & 2 ? u.hw : -u.hw, x = u.x + u.s * l + u.c * w, z = u.z + u.c * l - u.s * w, qx = x - v.x, qz = z - v.z; if (Math.abs(qx * v.s + qz * v.c) <= v.hl + .02 && Math.abs(qx * v.c - qz * v.s) <= v.hw + .02) { sx += x; sz += z; n++; } } }
  if (!n) { sx = (a.x + b.x) / 2; sz = (a.z + b.z) / 2; n = 1; } out.nx = nx; out.nz = nz; out.depth = best; out.x = sx / n; out.z = sz / n; void P; return true;
}
const hit = { nx: 0, nz: 0, depth: 0, x: 0, z: 0 };
/** Two loose bodies { x, z, yaw, vx, vz, w, im, ii, hl, hw, s, c }. Returns the impulse. */
export function solveLoose(a, b) {
  if (!boxContact(a, b, hit)) return 0; const { nx, nz } = hit, ax = hit.x - a.x, az = hit.z - a.z, bx = hit.x - b.x, bz = hit.z - b.z, vx = a.vx + a.w * az - b.vx - b.w * bz, vz = a.vz - a.w * ax - b.vz + b.w * bx, vn = vx * nx + vz * nz, m = a.im + b.im;
  const p = hit.depth * .6; a.x += nx * p * a.im / m; a.z += nz * p * a.im / m; b.x -= nx * p * b.im / m; b.z -= nz * p * b.im / m; if (vn >= 0) return 0;
  const la = az * nx - ax * nz, lb = bz * nx - bx * nz, j = -1.2 * vn / (m + la * la * a.ii + lb * lb * b.ii); a.vx += j * nx * a.im; a.vz += j * nz * a.im; a.w += la * j * a.ii; b.vx -= j * nx * b.im; b.vz -= j * nz * b.im; b.w -= lb * j * b.ii; a.awake = b.awake = true; return j;
}
