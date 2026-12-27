// The drift trial on the ridge: inflatable start arch, marker posts, blue guide arrows and the painted lines of the road.
import * as THREE from 'three';
import { createMaterial } from '../core/material.js';

const FONT = '"KZ", "Barlow Semi Condensed", "Arial Narrow", sans-serif';

/** Signed distance to the middle of the road and half its width, 1 m texels. The ground shader paints the lines from it. */
export function laneTexture(route, size) {
  const n = size, L = route.line, best = new Float32Array(n * n).fill(1e9), out = new Uint16Array(n * n * 2), H = THREE.DataUtils.toHalfFloat, far = H(99); for (let i = 0; i < n * n; i++) { out[i * 2] = far; out[i * 2 + 1] = 0; }
  for (let i = 0; i < L.n; i++) { const cx = Math.floor(L.x[i] + n / 2), cz = Math.floor(L.z[i] + n / 2); for (let b = -7; b <= 7; b++) for (let a = -7; a <= 7; a++) {
    const u = cx + a, v = cz + b; if (u < 0 || v < 0 || u >= n || v >= n) continue; const dx = u + 0.5 - n / 2 - L.x[i], dz = v + 0.5 - n / 2 - L.z[i], along = dx * L.tx[i] + dz * L.tz[i], d = dx * dx + dz * dz, k = v * n + u;
    if (d >= best[k] || Math.abs(along) > 2.5) continue; best[k] = d; const side = dx * L.tz[i] - dz * L.tx[i], bend = L.curvature ? 0 : 0; out[k * 2] = H(side + bend); out[k * 2 + 1] = H(L.width[i] / 2);
  } }
  const t = new THREE.DataTexture(out, n, n, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

function banner(layout) {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 288; const g = c.getContext('2d');
  g.fillStyle = '#e9ebea'; g.fillRect(0, 0, 1536, 288); g.fillStyle = '#17191b'; g.fillRect(0, 216, 1536, 72);
  g.fillStyle = '#b6e012'; g.beginPath(); g.moveTo(0, 0); g.lineTo(372, 0); g.lineTo(300, 216); g.lineTo(0, 216); g.fill(); g.fillRect(0, 216, 420, 72);
  g.fillStyle = '#17191b'; g.beginPath(); g.moveTo(92, 36); g.lineTo(212, 36); g.lineTo(244, 68); g.lineTo(244, 190); g.lineTo(124, 190); g.lineTo(92, 158); g.fill();
  g.fillStyle = '#b6e012'; g.font = `italic 700 142px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('K', 166, 118);
  g.fillStyle = '#17191b'; g.textAlign = 'left'; g.font = `italic 700 196px ${FONT}`; g.fillText(layout.city ? 'STREET RACE' : 'DRIFT TRIAL', 392, 118, 1080);
  g.fillStyle = '#b6e012'; g.font = `italic 700 54px ${FONT}`; g.fillText(layout.city ? 'KAZEMACHI' : 'KAZEYAMA', 470, 254); g.fillStyle = '#e9ebea'; g.font = `italic 500 44px ${FONT}`; g.textAlign = 'right'; g.fillText(layout.city ? 'CITY CIRCUIT' : 'RIDGE ROAD', 1480, 254);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; return t;
}

/** Bent tube along points with uv: x around, y = metres from the start. */
function tube(P, radius, K = 28) {
  const pos = [], nor = [], uv = [], idx = [], n = P.length, len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = len[n - 1];
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l, r = radius(len[i], total), slope = (radius(len[i] + .02, total) - radius(len[i] - .02, total)) / .04;
    for (let k = 0; k <= K; k++) { const t = k / K * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = -ty * c - tx * slope, ny = tx * c - ty * slope, m = Math.hypot(nx, ny, s); pos.push(P[i][0] - ty * c * r, P[i][1] + tx * c * r, s * r); nor.push(nx / m, ny / m, s / m); uv.push(k / K, Math.min(len[i], total - len[i])); if (i < n - 1 && k < K) { const q = i * (K + 1) + k; idx.push(q, q + 1, q + K + 1, q + 1, q + K + 2, q + K + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export function createCourse(engine, layout, route) {
  const L = route.line, n = L.n, step = route.lengthM / n, cp = route.checkpoints[0], shown = [];
  const place = (geo, mat, flags) => { const m = new THREE.Mesh(geo, mat.main); m.userData = { mats: mat, castShadow: !!mat.shadow, inProbe: true, cascades: [0, 1, 2], ...flags }; m.frustumCulled = false; engine.addMesh(m); shown.push(m); return m; };
  const frame = m => { m.position.set(cp.x, y0, cp.z); m.rotation.y = cp.heading; m.updateMatrixWorld(true); return m; };

  // Arch: air-filled tube with ribs, stripes near the ground, a flat banner over the road, black weights and guy ropes
  const legX = L.width[cp.index] / 2 + 1.95, sideY = s => layout.terrainAt(cp.x + Math.cos(cp.heading) * legX * s, cp.z - Math.sin(cp.heading) * legX * s), y0 = Math.min(sideY(1), sideY(-1), layout.terrainAt(cp.x, cp.z)), TOP = 6.0, R = 2.0;
  const P = []; for (let y = -.2; y < TOP - R; y += .07) P.push([-legX, y]); for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI / 2; P.push([-legX + R - R * Math.cos(a), TOP - R + R * Math.sin(a)]); } for (let x = -legX + R + .07; x < legX - R; x += .07) P.push([x, TOP]); for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI / 2; P.push([legX - R + R * Math.sin(a), TOP - R + R * Math.cos(a)]); } for (let y = TOP - R - .07; y > -.2; y -= .07) P.push([legX, y]);
  const air = createMaterial({ name: 'arch', attrs: ['uv'], side: 'double', surface: `void surface(inout Surface s){ float h=vUV.y; vec3 blue=vec3(.018,.155,.56), white=vec3(.72,.74,.74), lime=vec3(.40,.66,.012); vec3 c=blue;
    c=mix(c,vec3(.02),step(h,.34)); c=mix(c,lime,step(1.12,h)*step(h,1.72)); float w=step(1.92,h)*step(h,2.17)+step(2.5,h)*step(h,2.75)+step(.62,h)*step(h,.82); c=mix(c,white,saturate(w));
    float rib=abs(fract(h/.52)-.5)*2.; float fold=vnoise(vec2(vUV.x*34.,h*3.))*smoothstep(.55,1.,rib); s.albedo=c*(1.-.25*smoothstep(.93,1.,rib)); s.normal=normalize(s.normal+vec3(0.,.22*(fold-.5),.0)); s.roughness=.42; s.f0=.045; s.trans=c*.25; s.ao=1.-.22*fold; }` });
  frame(place(tube(P, l => .50 + .035 * Math.sqrt(Math.abs(Math.sin(l / .52 * Math.PI)))), air));
  const tex = { value: banner(layout) }, print = createMaterial({ name: 'banner print', attrs: ['uv'], side: 'double', uniforms: { uPrint: tex }, uniformsGLSL: 'uniform sampler2D uPrint;', surface: 'void surface(inout Surface s){ vec3 c=vUV.x<-.5?vec3(.12):texture(uPrint,vUV).rgb; c*=c; float k=vnoise(vUV*vec2(9.,2.)); s.normal=normalize(s.normal+vec3(.05*(k-.5),.05*(vnoise(vUV*vec2(5.,3.)+7.)-.5),0.)); s.albedo=c*.72; s.roughness=.5; s.emissive=c*.05; }' });
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), sign = box(legX * 1.38, legX * 1.38 * 288 / 1536, 1.16, 0, TOP - .02, 0), q = sign.attributes.uv; for (let i = 0; i < 16; i++) q.setXY(i, -1, 0); frame(place(sign, print));
  const black = createMaterial({ name: 'weights', surface: 'void surface(inout Surface s){ s.albedo=vec3(.018)*(.8+.4*vnoise3(vWP*30.)); s.roughness=.8; }' }), rope = createMaterial({ name: 'rope', surface: 'void surface(inout Surface s){ s.albedo=vec3(.55); s.roughness=.7; }' });
  for (const s of [-1, 1]) {
    const gy = sideY(s) - y0; frame(place(box(1.7, .26, 1.5, s * legX, gy + .10, 0), black));
    for (const z of [-3.4, 3.4]) { const x = s * (legX + 1.9), wx = cp.x + Math.cos(cp.heading) * x + Math.sin(cp.heading) * z, wz = cp.z - Math.sin(cp.heading) * x + Math.cos(cp.heading) * z, y = layout.terrainAt(wx, wz) - y0; frame(place(box(.62, .34, .42, x, y + .13, z), black)); const a = new THREE.Vector3(x, y + .28, z), b = new THREE.Vector3(s * (legX + .3), 4.0, 0), c = new THREE.CylinderGeometry(.014, .014, a.distanceTo(b), 5); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); frame(place(c, rope)); }
    const wx = cp.x + Math.cos(cp.heading) * legX * s, wz = cp.z - Math.sin(cp.heading) * legX * s; layout.colliders.circle('rail', wx, wz, .62);
  }
  layout.colliders.build();

  // Instanced helpers share the layout of the scatter shaders: iA = place and scale, iB = turn, lean, seed
  const instanced = (base, count) => { const data = new Float32Array(count * 8), buf = new THREE.InstancedInterleavedBuffer(data, 8), g = new THREE.InstancedBufferGeometry(); buf.setUsage(THREE.DynamicDrawUsage); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = 0; return { data, buf, g, base }; };
  // White posts with an orange reflector
  const posts = [], near = {}; for (let i = layout.city ? n : 6; i < n; i += Math.round(22 / step)) for (const s of [-1, 1]) { const o = L.width[i] / 2 + .95, x = L.x[i] + L.tz[i] * o * s, z = L.z[i] - L.tx[i] * o * s, e = layout.nearestRoad(x, z, near); if (e.edge < .7 || Math.hypot(x - cp.x, z - cp.z) < 7) continue; posts.push([x, layout.terrainAt(x, z) - .1, z, 1, Math.atan2(L.tx[i], L.tz[i]), 0, 0, .5]); }
  const post = instanced(new THREE.BoxGeometry(.115, 1.05, .05, 1, 1, 1).translate(0, .525, 0), posts.length); posts.forEach((p, i) => post.data.set(p, i * 8)); post.g.instanceCount = posts.length;
  if (posts.length)
  place(post.g, createMaterial({ name: 'marker post', scatter: true, surface: 'void surface(inout Surface s){ float h=vRelH; float o=step(.70,h)*step(h,.83); s.albedo=mix(vec3(.60,.61,.60),vec3(.85,.16,.012),o)*(.86+.2*vnoise3(vWP*9.))*mix(.55,1.,smoothstep(0.,.3,h)); s.roughness=.55; s.emissive=vec3(.5,.08,.0)*o*.25; }' }), { cascades: [0, 1] });
  // Guide arrows over the road
  const shape = new THREE.BufferGeometry(), w = .74, V = [[0, .55], [w, -.42], [w * .8, -.56], [0, -.12], [-w * .8, -.56], [-w, -.42]], F = [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4], pv = []; for (const i of F) pv.push(V[i][0], (V[i][1] + .56) * .16, V[i][1]); shape.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3)); shape.setAttribute('normal', new THREE.Float32BufferAttribute(pv.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); shape.setIndex(F.map((_, i) => i));
  const N = 32, GAP = 4.0, arrows = instanced(shape, N), lines = createMaterial({ name: 'guide', scatter: true, side: 'double', shadow: false, probe: false, surface: 'void surface(inout Surface s){ vec3 c=mix(vec3(.05,.42,1.),vec3(1.,.06,.02),fract(vSeed)*1.02); s.albedo=c*.3; s.roughness=.9; s.f0=0.; s.emissive=c*1.5; }' }), arrowMesh = place(arrows.g, lines, { castShadow: false, inProbe: false, cascades: [] });
  // Line through the bends: outside, inside, outside, from the smoothed curvature
  const turn = new Float32Array(n), off = new Float32Array(n), W = Math.round(13 / step); for (let i = 0; i < n; i++) { const a = (i - 2 + n) % n, b = (i + 2) % n; turn[i] = (L.tx[b] * L.tz[a] - L.tz[b] * L.tx[a]) / (4 * step); } for (let i = 0; i < n; i++) { let c = 0, k = 0; for (let j = -W; j <= W; j++) { const q = 1 - Math.abs(j) / (W + 1); c += turn[(i + j + n) % n] * q; k += q; } const e = Math.max(-1, Math.min(1, c / k * 34)); off[i] = e * (L.width[i] / 2 - 1.5) - (1 - Math.abs(e)) * 1.35; }
  const nrm = { x: 0, y: 1, z: 0 };
  return {
    route, home: null, turn,
    /** idx: closest sample of the route, speed in m/s */
    guide(on, idx, speed) {
      arrowMesh.visible = on; if (!on) { arrows.g.instanceCount = 0; return; }
      const s0 = Math.ceil((idx * step + 7) / GAP) * GAP; for (let k = 0; k < N; k++) {
        const f = (s0 + k * GAP) / step, i = Math.floor(f) % n, x = L.x[i] + L.tz[i] * off[i], z = L.z[i] - L.tx[i] * off[i], a = (i + 2) % n, ax = L.x[a] + L.tz[a] * off[a], az = L.z[a] - L.tx[a] * off[a], d = 7 + k * GAP, hot = speed * speed - 2 * 7.5 * d > L.speed[i] * L.speed[i] * 1.5 ? .98 : 0; layout.normalAt(x, z, nrm);
        arrows.data.set([x, layout.heightAt(x, z) + .07, z, 1 - .2 * k / N, Math.atan2(ax - x, az - z), nrm.x / nrm.y, nrm.z / nrm.y, hot], k * 8);
      }
      arrows.g.instanceCount = N; arrows.buf.needsUpdate = true;
    },
    show(v) { for (const m of shown) if (m !== arrowMesh) m.visible = v; if (!v) this.guide(false); },
  };
}
