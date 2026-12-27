// Dents: a hit pushes the sheet metal in around the point of contact. Works on the finished meshes, so every body can be bent.
import * as THREE from 'three';
const wave = (x, y, z) => Math.sin(x * 9.1 + y * 6.3 + 1) * Math.sin(y * 11.7 + z * 5.2) * .6 + Math.sin(z * 8.3 - x * 4.4 + y * 7) * .4;
export function createDamage(car) {
  const parts = []; for (const m of car.body.children) if (m.isMesh && !m.userData.alone) parts.push({ m, base: null, nor: null });
  const q = new THREE.Quaternion(), v = new THREE.Vector3(), total = { front: 0, sum: 0 };
  return {
    total,
    /** Local point and direction (into the car), depth in metres. Returns true when something changed. */
    dent(px, py, pz, dx, dz, depth) {
      if (![px, py, pz, dx, dz, depth].every(Number.isFinite)) return false; depth = Math.min(.30, Math.max(0, depth)); if (depth < .012) return false; const R = .42 + depth * 1.9, R2 = R * R; total.sum = Math.min(1, total.sum + depth * 1.1); if (pz > 1) total.front = Math.min(1, total.front + depth * 2.2);
      for (const p of parts) {
        const g = p.m.geometry, P = g.attributes.position, A = P.array; if (!p.base) { p.base = A.slice(); p.nor = g.attributes.normal.array.slice(); } const B = p.base; let any = false;
        for (let i = 0; i < A.length; i += 3) { const x = B[i] - px, y = (B[i + 1] - py) * .85, z = B[i + 2] - pz, d2 = x * x + y * y + z * z; if (d2 > R2) continue; const k = 1 - Math.sqrt(d2) / R, f = depth * k * k * (3 - 2 * k) * (1 + .42 * wave(B[i], B[i + 1], B[i + 2])); let ax = A[i] + dx * f, ay = A[i + 1] - f * .12, az = A[i + 2] + dz * f; const ex = ax - B[i], ey = ay - B[i + 1], ez = az - B[i + 2], l = Math.hypot(ex, ey, ez), most = .36; if (l > most) { ax = B[i] + ex * most / l; ay = B[i + 1] + ey * most / l; az = B[i + 2] + ez * most / l; } A[i] = ax; A[i + 1] = ay; A[i + 2] = az; any = true; }
        if (any) { P.needsUpdate = true; if (g.index) { const old = g.attributes.normal.array, keep = p.nor; g.computeVertexNormals(); const N = g.attributes.normal.array; for (let i = 0; i < N.length; i += 3) { if (A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2]) { N[i] = keep[i]; N[i + 1] = keep[i + 1]; N[i + 2] = keep[i + 2]; } else if (N[i] * keep[i] + N[i + 1] * keep[i + 1] + N[i + 2] * keep[i + 2] < 0) { N[i] *= -1; N[i + 1] *= -1; N[i + 2] *= -1; } } void old; g.attributes.normal.needsUpdate = true; } }
      }
      return true;
    },
    /** World hit to car space. */
    local(s, x, y, z, nx, nz) { q.set(s.quat[0], s.quat[1], s.quat[2], s.quat[3]).invert(); v.set(x - s.pos[0], y - s.pos[1], z - s.pos[2]).applyQuaternion(q); const p = [v.x, Math.min(.95, Math.max(.35, v.y + .12)), v.z]; v.set(nx, 0, nz).applyQuaternion(q); return [...p, v.x, v.z].map(n => +n.toFixed(3)); },
    repair() { total.front = total.sum = 0; for (const p of parts) if (p.base) { const a = p.m.geometry.attributes; a.position.array.set(p.base); a.normal.array.set(p.nor); a.position.needsUpdate = a.normal.needsUpdate = true; } },
  };
}
