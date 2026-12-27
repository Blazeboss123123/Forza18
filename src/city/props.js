// Things in the city that move when they are hit: parked cars, bins, cones and barriers.
import * as THREE from 'three';
import { createMaterial } from '../core/material.js';
import { solveLoose } from '../game/collide.js';
import { decode } from '../assets/car/b/pack.js';
import { finish } from '../assets/car/b/finish.js';
import tora from '../assets/car/d/parked-tora.bin'; import bison from '../assets/car/d/parked-bison.bin'; import van from '../assets/car/d/parked-van.bin';
import { XS, ZS, WX, WZ, LOT, hill, kerbAt } from './plan.js';

const TINT = { paint: [1, 1, 1, 1], glass: [.02, .025, .03, 0], blackPlastic: [.02, .02, .02, 0], carbon: [.025, .025, .027, 0], gap: [.002, .002, .002, 0], dark: [.006, .006, .006, 0], lightRed: [.30, .008, .006, 0], lightRedOff: [.25, .02, .01, 0], lightWhite: [.7, .7, .68, 0], lens: [.4, .42, .44, 0], plate: [.5, .5, .46, 0] };
function merge(list) { const p = [], q = [], c = [], ix = []; for (const [g, col] of list) { const o = p.length / 3, A = g.attributes; for (let i = 0; i < A.position.count; i++) { p.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i)); q.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); c.push(...col); } for (const i of g.index.array) ix.push(i + o); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix); return g; }
function parked(bin) { const list = finish(decode(bin)).map(p => [p.geometry, TINT[p.material] || [.03, .03, .03, 0]]); for (const x of [.83, -.83]) for (const z of [1.36, -1.36]) { list.push([new THREE.CylinderGeometry(.345, .345, .24, 20).rotateZ(Math.PI / 2).translate(x, .345, z), [.015, .015, .015, 0]]); list.push([new THREE.CylinderGeometry(.21, .21, .25, 14).rotateZ(Math.PI / 2).translate(x, .345, z), [.30, .30, .31, 0]]); } return merge(list); }
const box = (w, h, d, x, y, z, c) => [new THREE.BoxGeometry(w, h, d).translate(x, y, z), c];

const KINDS = {
  tora: { geo: () => parked(tora), hl: 2.31, hw: .97, mass: 1150, cap: 26 }, bison: { geo: () => parked(bison), hl: 2.33, hw: .97, mass: 1650, cap: 26 }, van: { geo: () => parked(van), hl: 2.32, hw: .93, mass: 1950, cap: 20 },
  cone: { geo: () => merge([box(.42, .04, .42, 0, .02, 0, [.02, .02, .02, 0]), [new THREE.CylinderGeometry(.03, .15, .68, 14).translate(0, .38, 0), [.85, .12, .01, 0]], [new THREE.CylinderGeometry(.077, .103, .15, 14).translate(0, .46, 0), [.7, .7, .68, 0]]]), hl: .2, hw: .2, mass: 4, cap: 60, tall: .7 },
  bin: { geo: () => merge([box(.56, .95, .62, 0, .5, 0, [.03, .12, .08, 0]), box(.60, .07, .68, 0, 1.0, 0, [.02, .05, .04, 0]), [new THREE.CylinderGeometry(.09, .09, .5, 10).rotateZ(Math.PI / 2).translate(0, .09, -.26), [.02, .02, .02, 0]]]), hl: .32, hw: .29, mass: 28, cap: 40, tall: 1.0 },
  barrier: { geo: () => merge([box(1.9, .2, .5, 0, .1, 0, [.75, .74, .70, 0]), box(1.86, .42, .26, 0, .41, 0, [.80, .10, .02, 0]), box(1.84, .22, .17, 0, .73, 0, [.75, .74, .70, 0])]), hl: .24, hw: .95, mass: 70, cap: 50, tall: .9 },
};

export async function createProps(engine, layout, r) {
  const mat = createMaterial({ name: 'loose', scatter: true, attrs: ['color'], defines: { RECEIVE_CAR_AO: 1 }, surface: `void surface(inout Surface s){ float h=fract(vSeed*7.13); vec3 t=h<.16?vec3(.55,.55,.53):h<.32?vec3(.02,.022,.026):h<.46?vec3(.22,.24,.26):h<.58?vec3(.33,.025,.02):h<.70?vec3(.02,.07,.20):h<.80?vec3(.42,.36,.24):h<.90?vec3(.03,.14,.13):vec3(.60,.33,.03); s.albedo=vCol.rgb*(vCol.a>.5?t:vec3(1.)); s.roughness=vCol.a>.5?.22:(vCol.r<.03?.35:.6); s.f0=vCol.a>.5?.09:.05; }` });
  const list = [], types = {}; for (const [name, k] of Object.entries(KINDS)) { const base = k.geo(), g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const a in base.attributes) g.setAttribute(a, base.attributes[a]); const data = new Float32Array(k.cap * 8), buf = new THREE.InstancedInterleavedBuffer(data, 8); buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat.main); m.userData = { mats: mat, castShadow: true, inProbe: false, cascades: [0, 1] }; m.frustumCulled = false; engine.addMesh(m); types[name] = { ...k, data, buf, g, all: [] }; }
  const add = (kind, x, z, yaw) => { const k = types[kind], o = { id: list.length, kind, x, z, y: hill(x, z), yaw, home: [x, z, yaw], vx: 0, vz: 0, w: 0, im: 1 / k.mass, ii: 3 / (k.mass * (k.hl * k.hl + k.hw * k.hw)), hl: k.hl, hw: k.hw, tall: k.tall, s: Math.sin(yaw), c: Math.cos(yaw), awake: false, seed: r(), up: 0, vy: 0, tilt: 0, vt: 0, tx: 0, tz: 1, still: 0,
      push(jx, jz, ox, oz, px, pz, j) { this.vx += jx * this.im; this.vz += jz * this.im; this.w += (oz * jx - ox * jz) * this.ii; const vmax = 34, v = Math.hypot(this.vx, this.vz); if (v > vmax) { this.vx *= vmax / v; this.vz *= vmax / v; } this.w = Math.max(-9, Math.min(9, this.w)); if (this.tall && v > 2) { this.vy = Math.max(this.vy, Math.min(7, v * .28)); this.vt = Math.min(14, 3 + v * .5); this.tx = this.vx / v; this.tz = this.vz / v; } this.awake = true; this.still = 0; if (j > 40 && api.onHit) this.told = true; } }; list.push(o); k.all.push(o); return o; };

  // Parked cars at the kerb, not on the racing line
  const L = layout.routes[0].line, onRace = (x, z) => { for (let i = 0; i < L.n; i += 6) if ((L.x[i] - x) ** 2 + (L.z[i] - z) ** 2 < 130) return true; return false; }, pick = () => (r() < .4 ? 'tora' : r() < .6 ? 'bison' : 'van');
  const row = (ns, at, w) => { for (let t = -262; t < 262; t += 6.4) for (const s of [-1, 1]) { if (r() > .30) continue; const o = at + s * (w - 1.2), x = ns ? o : t, z = ns ? t : o, front = [x + (ns ? 0 : 7), z + (ns ? 7 : 0)], rear = [x - (ns ? 0 : 7), z - (ns ? 7 : 0)]; if (kerbAt(x, z) < -1.6 || kerbAt(...front) < -1.6 || kerbAt(...rear) < -1.6 || onRace(x, z) || Math.hypot(x, z) < 44) continue; add(pick(), x, z, (ns ? 0 : Math.PI / 2) + (s > 0 ? Math.PI : 0) + r.range(-.03, .03)); } };
  XS.forEach((X, i) => WX[i] < 7 && row(true, X, WX[i])); ZS.forEach((Z, i) => WZ[i] < 7 && row(false, Z, WZ[i]));
  // The car park: two filled rows, the rest is a slalom of cones
  const ox = LOT[0] + 14, oz = LOT[2] + 14; for (let i = 0; i < 22; i++) for (const q of [2.6, 7.8]) if (r() < .5) add(pick(), ox + 2.75 * (i + .5), oz + q, r() < .5 ? 0 : Math.PI);
  for (let i = 0; i < 7; i++) add('cone', ox + 6 + i * 8, oz + 27, 0); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; add('cone', ox + 32 + Math.cos(a) * 9.5, oz + 45 + Math.sin(a) * 9.5, 0); }
  for (let i = 0; i < 5; i++) add('barrier', ox - 6, oz + 6 + i * 11, Math.PI / 2);
  for (const X of XS) for (let t = -250; t < 260; t += 47) { const s = r() < .5 ? 1 : -1, w = WX[XS.indexOf(X)], x = X + s * (w + 2.0), z = t + r.range(-8, 8); if (kerbAt(x, z) > 1.6 && Math.hypot(x, z) > 42) add('bin', x, z, s > 0 ? -Math.PI / 2 : Math.PI / 2); }

  const hit = {}, awake = [], api = {
    list, onHit: null, near: [],
    /** Everything within reach of the car, for the physics. */
    around(x, z, out) { for (const o of list) { const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz < 144) out.push(o); } },
    /** State from another player. */
    set(id, x, z, yaw, vx, vz, w) { const o = list[id]; if (!o || ![x, z, yaw, vx, vz, w].every(Number.isFinite) || Math.abs(x) > 400 || Math.abs(z) > 400) return; Object.assign(o, { x, z, yaw, vx, vz, w, awake: true, still: 0, told: false }); const v = Math.hypot(vx, vz); if (o.tall && v > 2) { o.vy = Math.min(7, v * .28); o.vt = Math.min(14, 3 + v * .5); o.tx = vx / v; o.tz = vz / v; } },
    reset() { for (const o of list) Object.assign(o, { x: o.home[0], z: o.home[1], yaw: o.home[2], vx: 0, vz: 0, w: 0, up: 0, vy: 0, tilt: 0, vt: 0, awake: false, away: 0 }); },
    update(dt, camera) {
      if (dt > .05) dt = .05; awake.length = 0; const cx = camera.position.x, cz = camera.position.z;
      for (const o of list) { if (!o.awake) { if (o.away && (o.away += dt) > 45 && Math.hypot(o.x - cx, o.z - cz) > 70 && Math.hypot(o.home[0] - cx, o.home[1] - cz) > 70) { o.x = o.home[0]; o.z = o.home[1]; o.yaw = o.home[2]; o.tilt = 0; o.away = 0; } continue; } awake.push(o); }
      for (const o of awake) {
        if (!o.moved) { o.x += o.vx * dt; o.z += o.vz * dt; o.yaw += o.w * dt; } o.moved = false; o.s = Math.sin(o.yaw); o.c = Math.cos(o.yaw);
        const v = Math.hypot(o.vx, o.vz), air = o.up > .02, side = v > .1 ? Math.abs(o.vx * o.c - o.vz * o.s) / v : 0, mu = o.tall ? 5 : 4.2 + 3.2 * side, slow = air ? 0 : Math.min(1, mu * dt / Math.max(v, 1e-3)); o.vx *= 1 - slow; o.vz *= 1 - slow; const wd = Math.min(1, (air ? .4 : 4.2) * dt / Math.max(Math.abs(o.w), 1e-3)); o.w *= 1 - wd;
        if (o.tall) { o.vy -= 9.81 * dt; o.up += o.vy * dt; if (o.up < 0) { o.up = 0; o.vy = o.vy < -1.5 ? -o.vy * .32 : 0; o.vt *= .6; } if (o.vt) { o.tilt = Math.min(o.up > .05 ? 1e3 : Math.PI / 2, o.tilt + o.vt * dt); if (o.up <= .02 && Math.abs(o.vy) < .1) { const flat = Math.PI / 2; o.tilt = flat; o.vt = 0; } } }
        const c = layout.collide(o.x, o.z, Math.min(o.hw, o.hl) * .95, hit); if (c && c.type !== 'border') { const n = o.vx * c.nx + o.vz * c.nz; o.x += c.nx * c.depth; o.z += c.nz * c.depth; if (n < 0) { o.vx -= 1.25 * n * c.nx; o.vz -= 1.25 * n * c.nz; o.w += n * .25 * (o.s * c.nx + o.c * c.nz); } }
        if (!o.tall) for (const q of list) if (q !== o && (!q.awake || q.id > o.id) && Math.abs(q.x - o.x) < 5 && Math.abs(q.z - o.z) < 5) solveLoose(o, q);
        o.y = hill(o.x, o.z) + (kerbAt(o.x, o.z) > .1 ? .12 : 0) + o.up; if (v < .12 && Math.abs(o.w) < .1 && o.up < .01) { if ((o.still += dt) > .4) { o.awake = false; o.vx = o.vz = o.w = 0; o.away = .01; if (o.told) { o.told = false; api.onHit?.(o); } } } else o.still = 0;
      }
      for (const k in types) { const t = types[k], d = t.data, cand = []; for (const o of t.all) { const q = (o.x - cx) ** 2 + (o.z - cz) ** 2; if (q < 32000) cand.push([q, o]); } if (cand.length > t.cap) cand.sort((a, b) => a[0] - b[0]); let n = 0; for (const [, o] of cand) { if (n >= t.cap) break; const lean = Math.tan(Math.min(1.45, o.tilt % Math.PI > 1.45 ? 1.45 : o.tilt)), low = o.tilt > 1.2 && o.up < .05 ? .16 : 0, e = o.tilt ? 0 : .6, sx = o.tilt ? o.tx * lean : -(hill(o.x + e, o.z) - hill(o.x - e, o.z)) / (2 * e), sz = o.tilt ? o.tz * lean : -(hill(o.x, o.z + e) - hill(o.x, o.z - e)) / (2 * e); d.set([o.x, (o.awake || o.away ? o.y : hill(o.x, o.z) + (kerbAt(o.x, o.z) > .1 ? .12 : 0)) + low, o.z, 1, o.yaw, sx, sz, o.seed], n++ * 8); } t.g.instanceCount = n; t.buf.needsUpdate = true; }
    },
  };
  for (const o of list) o.y = hill(o.x, o.z) + (kerbAt(o.x, o.z) > .1 ? .12 : 0);
  return api;
}
