// Time goes by: daylight, low sun, then nightfall or a thunderstorm. p runs from 0 (day) to 1 (the finale), everything in between is blended.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { WEATHER } from '../core/sky.js';
import { createMaterial } from '../core/material.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), dir = (a, e) => { const r = Math.PI / 180; return V(Math.sin(a * r) * Math.cos(e * r), Math.sin(e * r), Math.cos(a * r) * Math.cos(e * r)); };
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const D = WEATHER.sonne, O = WEATHER.golden, N = WEATHER.nacht, R = WEATHER.regen, AZ = -118;
// at: when it is reached. live: what the presets do not know (rain, dust in the light, lamps, brightness, grip)
const day = { ...D, live: { rain: 0, dust: .8, mist: .05, lamps: 0, light: 1.5, head: 3, grip: 1 } };
const low = { ...O, sun: dir(AZ - 14, 15), live: { rain: 0, dust: 1.4, mist: .08, lamps: .12, light: 1.5, head: 5, grip: 1 } };
const dusk = { ...O, sun: dir(AZ - 20, 4), sunCol: V(1.5, .55, .22), zenith: V(.13, .17, .34), horizon: V(.85, .40, .26), glow: V(1.5, .6, .28), cloudCol: V(.85, .42, .34), cloudDark: V(.16, .16, .24), fogCol: V(.30, .24, .28), exposure: mix(O.exposure ?? 1, N.exposure ?? 1, .5), live: { rain: 0, dust: .3, mist: .1, lamps: .8, light: 1.25, head: 14, grip: 1 } };
const gone = { ...N, sun: dir(AZ - 22, 3), sunCol: V(0, 0, 0), zenith: V(.022, .034, .075), horizon: V(.085, .065, .08), live: { rain: 0, dust: 0, mist: .15, lamps: 1, light: 1.2, head: 24, grip: 1 } };
const night = { ...N, live: { rain: 0, dust: 0, mist: .15, lamps: 1, light: 1.3, head: 28, grip: 1 } };
const heavy = { ...R, sun: dir(AZ - 16, 12), sunCol: V(.5, .4, .3), zenith: V(.20, .22, .27), horizon: V(.42, .38, .36), cloudCol: V(.40, .38, .38), cloudDark: V(.11, .12, .15), fogCol: V(.26, .27, .30), fog: .0032, wet: .35, live: { rain: .12, dust: 0, mist: .1, lamps: .6, light: 1.35, head: 12, grip: .96 } };
const storm = { ...R, sun: dir(AZ - 18, 10), sunCol: V(.05, .06, .08), zenith: V(.055, .065, .09), horizon: V(.12, .13, .16), cloudCol: V(.13, .14, .17), cloudDark: V(.028, .032, .045), fogCol: V(.085, .095, .12), fog: .0048, wet: 1, night: 0, live: { rain: 1, dust: 0, mist: .2, lamps: 1, light: 1.25, head: 20, grip: .88 } };
const WAY = { night: [[0, day], [.26, day], [.52, low], [.70, dusk], [.80, gone], [.90, night], [1, night]], storm: [[0, day], [.26, day], [.50, low], [.66, heavy], [.80, storm], [1, storm]] };
const COLORS = [['zenith', 'uZenith'], ['horizon', 'uHorizon'], ['glow', 'uGlow'], ['cloudCol', 'uCloudCol'], ['cloudDark', 'uCloudDark']];

export function createDaytime({ engine, fx, world, thunder, apply }) {
  const sky = engine.sky, u = sky.u, sh = new Map(), now = { sun: V(0, 1, 0), live: {} }; let way = null, p = 0, target = 0, face = 0, sunAt = V(0, 0, 0), layer = -1, clock = 0, flash = 0, nextBolt = 0;
  // The ambient light of every key is measured once behind the black fade, afterwards it is only blended.
  const measure = k => { if (!sh.has(k)) { sky.apply(engine.renderer, k); sh.set(k, G.uSkySH.value.map(v => v.clone())); } return sh.get(k); };
  const bolt = (() => { const mat = createMaterial({ name: 'bolt', side: 'double', shadow: false, surface: 'void surface(inout Surface s){ s.albedo=vec3(0.); s.emissive=vec3(30.,34.,46.); }' }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 6 * 60), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * 6 * 60).fill(.577), 3)); const m = new THREE.Mesh(g, mat.main); m.userData = { mats: mat, castShadow: false, inProbe: true }; m.frustumCulled = false; engine.addMesh(m); m.visible = false; return m; })();
  function strike(cam) {
    const e = cam.matrixWorld.elements, a = Math.atan2(-e[8], -e[10]) + (Math.random() - .5) * 1.5, r = 230 + Math.random() * 190, x0 = cam.position.x + Math.sin(a) * r, z0 = cam.position.z + Math.cos(a) * r, A = bolt.geometry.attributes.position.array; let n = 0; const sx = Math.cos(a), sz = -Math.sin(a);
    const seg = (x, y, z, x2, y2, z2, w) => { if (n > A.length - 18) return; A.set([x - sx * w, y, z - sz * w, x + sx * w, y, z + sz * w, x2 + sx * w, y2, z2 + sz * w, x - sx * w, y, z - sz * w, x2 + sx * w, y2, z2 + sz * w, x2 - sx * w, y2, z2 - sz * w], n); n += 18; };
    const run = (x, y, z, w, down) => { while (y > down) { const h = 9 + Math.random() * 12, k = (Math.random() - .5) * 17, nx = x + sx * k, nz = z + sz * k, ny = y - h; seg(x, y, z, nx, ny, nz, w); if (w > .5 && Math.random() < .28) run(nx, ny, nz, w * .45, ny - 40 - Math.random() * 40); x = nx; y = ny; z = nz; } }; run(x0, 210, z0, .85, 0); A.fill(0, n); bolt.geometry.attributes.position.needsUpdate = true; bolt.visible = true; flash = 1; thunder(r);
  }
  const api = {
    get on() { return !!way; }, get p() { return p; }, now,
    /** ending: 'night' | 'storm'. Call while the picture is black. */
    start(ending, at = 0) { way = WAY[ending] || WAY.night; for (const [, k] of way) measure(k); apply(); p = target = at; sunAt.set(0, 0, 0); layer = -1; flash = 0; bolt.visible = false; nextBolt = 2.5; api.blend(true); },
    stop() { way = null; flash = 0; bolt.visible = false; },
    set(v) { target = Math.min(1, Math.max(0, v)); },
    blend(hard) {
      let i = 0; while (i < way.length - 2 && p > way[i + 1][0]) i++; const [ta, a] = way[i], [tb, b] = way[i + 1], t = ease(ta, tb, p), A = sh.get(a), B = sh.get(b);
      for (const [k, n] of COLORS) u[n].value.lerpVectors(a[k], b[k], t); u.uCloud.value = mix(a.cloud, b.cloud, t); u.uNight.value = mix(a.night || 0, b.night || 0, t); G.uSunCol.value.lerpVectors(a.sunCol, b.sunCol, t); G.uSunSoft.value = mix(a.sunSoft, b.sunSoft, t); G.uFogDensity.value = mix(a.fog, b.fog, t); G.uFogHeight.value = mix(a.fogH, b.fogH, t); G.uFogCol.value.lerpVectors(a.fogCol, b.fogCol, t); G.uWet.value = mix(a.wet, b.wet, t); G.uWind.value.z = mix(a.wind, b.wind, t); G.uSkySH.value.forEach((v, q) => v.lerpVectors(A[q], B[q], t)); sky.preset = { exposure: mix(a.exposure ?? 1, b.exposure ?? 1, t) };
      now.sun.lerpVectors(a.sun, b.sun, a === gone ? 1 : t).normalize(); /* the moon takes over while there is no light at all */ for (const k in a.live) now.live[k] = mix(a.live[k], b.live[k], t);
      if (flash > 0) { const f = flash > .82 || (flash > .45 && flash < .62) ? 1 : flash * .5; G.uSkySH.value.forEach(v => v.multiplyScalar(1 + 5 * f)); u.uCloudCol.value.multiplyScalar(1 + 6 * f); u.uCloudDark.value.multiplyScalar(1 + 9 * f); }
      if (hard || now.sun.angleTo(sunAt) > .035) { sunAt.copy(now.sun); G.uSunDir.value.copy(sunAt); engine.shadows.force = true; if (hard) { engine.skyvis.bakeSun(engine.renderer); api.cube(6); engine.probe.warm = 0; } else if (layer < 0) layer = 0; }
      if (layer >= 0) { engine.skyvis.bakeSunLayer(engine.renderer, layer++); if (layer >= 12) layer = -1; } // one slice of the light volume per frame
    },
    cube(n) { const P = sky.pass.u; P.uPack.value = 1; for (let k = 0; k < n; k++) { P.uFace.value = face; sky.pass.render(engine.renderer, sky.cube, face); face = (face + 1) % 6; } engine.renderer.setRenderTarget(null); },
    update(dt, camera, playing) {
      if (!way || dt <= 0) return null; const gap = target - p; p += Math.sign(gap) * Math.min(Math.abs(gap), dt * Math.max(.012, Math.abs(gap) * .5)); clock += dt; flash = Math.max(0, flash - dt * 2.4); if (flash < .5) bolt.visible = false;
      if (playing && way === WAY.storm && p > .70 && (nextBolt -= dt) < 0) { nextBolt = mix(9, 3.2, ease(.7, 1, p)) * (.5 + Math.random()); strike(camera); }
      api.blend(false); if (clock > .12) { clock = 0; api.cube(1); } const l = now.live; fx.weatherBlend(l.rain, l.dust, l.mist); world.setNight(l.lamps); return l;
    },
    strike,
  };
  return api;
}
