// Game flow: menu, free drive, time trial, drift, garage, photo mode. Owns the vehicle, cameras and the frame loop.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { createVehicle } from './vehicle.js';
import { createInput } from './input.js';
import { createCameras } from './camera.js';
import { createRace, ghostPose } from './race.js';
import { createDrift } from './drift.js';
import { store } from './store.js';
import { CAR } from '../assets/car/spec.js';
import { PAINTS, RIMS, medalFor } from '../ui/index.js';
import { time, points } from '../ui/dom.js';
import { createDaytime } from './daytime.js';
import { createOnline } from './online.js';
import { createDamage } from './damage.js';
import { applyTune, carOf } from './cars.js';
import { t as tr } from '../ui/lang.js';

const LAPS = { time: 3, drift: 2 }, CYCLE = 420; // seconds from day to the finale in free driving, the same time back
export const WEATHER_OF = { dynamic: 'sonne', sun: 'sonne', overcast: 'bedeckt', golden: 'golden', mist: 'nebel', rain: 'regen', moon: 'nacht' };
const light = c => (c === 'moon' ? .95 : 1.5); // how bright the picture is
const DRY = {}; // reused surface objects per type, so that rain can lower the grip without allocation

/** On a claude.ai page only the host may hand files to the player, everywhere else a link does it. */
async function savePicture(blob) {
  const filename = `kazeyama-${Date.now()}.png`;
  if (window.claude?.use) { const downloads = await window.claude.use('downloads'); if (!downloads) throw new Error('no downloads here'); return downloads.save({ filename, data: blob }); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}

export function createGame({ map, makeCar, dropCar, engine, world, car, ghostCar, audio, ui, fx, canvas, quality }) {
  const { layout } = world, tmpN = { x: 0, y: 1, z: 0 }, tmpS = {};
  let wetGrip = 1;
  const physWorld = {
    heightAt: layout.heightAt,
    normalAt: (x, z, out) => { layout.normalAt(x, z, tmpN); out[0] = tmpN.x; out[1] = tmpN.y; out[2] = tmpN.z; return out; },
    surfaceAt: (x, z) => { const s = layout.surfaceAt(x, z, tmpS), o = DRY[s.type] || (DRY[s.type] = {}); o.type = s.type; o.grip = s.grip * wetGrip; o.roughness = s.roughness; o.drag = s.drag; return o; },
    collide: layout.collide,
  };
  const vehicle = createVehicle({ spec: CAR, world: physWorld }), st = vehicle.state;
  const heading = () => { const [x, y, z, w] = st.quat; return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); };
  const cams = createCameras({ heightAt: layout.heightAt, collideCamera: world.collideCamera });
  const g = { mode: 'menu', kind: null, screen: 'loading', paused: false, race: null, drift: createDrift(), countdown: null, cond: 'sun', lights: true, fade: 0, photo: null, time: 0, exposure: 1 };
  const input = createInput(canvas, onKey);
  const home = world.home; engine.post.settings.exposure = 1.5; // where the car waits in the menu
  let damage = createDamage(car), model = null, swapping = 0; const others = [], look = () => { const p = store.get('garage') || {}; return { car: p.car || 'kaze', paint: p.paint || PAINTS[0].id, rim: p.rim || RIMS[0].id }; };
  const online = createOnline({ makeCar, dropCar, vehicle, props: world.props?.around ? world.props : null, map, look, onEvent });
  if (world.props?.around) world.props.onHit = o => online.prop(o);
  /** Start places: two columns behind the line. */
  function slot(k) { const L = world.course.route.line, i = (L.n - Math.round((13 + 7.5 * (k >> 1)) / L.step)) % L.n, o = (k & 1 ? -1 : 1) * Math.min(2.4, L.width[i] / 4); return { x: L.x[i] + L.tz[i] * o, z: L.z[i] - L.tx[i] * o, heading: Math.atan2(L.tx[i], L.tz[i]) }; }
  const found = new Set(store.get('lanterns') || []);
  const bests = () => store.get('bests') || {};
  const settings = () => ui.settings;

  function place(p, speed = 0) { vehicle.reset(p.x, p.z, p.heading, speed); vehicle.clearTrail(); cams.snap(); engine.post.reset = true; engine.probe.warm = 0; engine.shadows.force = true; car.update(st); }

  // short fade to black around hard cuts
  function cut(fn) { return new Promise(r => { g.fadeTo = 0; g.onBlack = async () => { await fn(); engine.post.reset = true; g.fadeTo = 1; r(); }; }); }

  const daytime = createDaytime({ engine, fx, world, apply: () => setConditions('dynamic', true), thunder: d => setTimeout(() => audio.oneShot('thunder', Math.min(1, 260 / d)), Math.min(2600, d * 2.9)) });
  /** Free driving: day, finale and back, the ending alternates. Rooms count from the moment they were opened, so everybody sees the same sky. */
  function wander() { const t = (performance.now() - (g.t0 || 0)) / 1000, c = Math.floor(t / (CYCLE * 2)), q = (t / CYCLE) % 2, end = c % 2 ? 'night' : 'storm'; g.ending ||= end; if (end !== g.ending && q < .05) { g.ending = end; cut(() => daytime.start(end, 0)); } return q < 1 ? q : 2 - q; }
  function setConditions(id, inner = false) {
    if (!inner) daytime.stop();
    g.cond = id; engine.post.settings.exposure = light(id); const name = WEATHER_OF[id] || 'bedeckt'; engine.setWeather(name); world.setWeather?.(name); fx?.setWeather(name); wetGrip = id === 'rain' ? 0.86 : id === 'mist' ? 0.96 : 1;
    const dark = id === 'moon'; car.uniforms.uLights.value = 1; car.headPower = { sun: 3, overcast: 4, golden: 4, mist: 13, rain: 12, moon: 26 }[id] ?? 5; car.tailPower = dark ? 0.3 : 1; g.lights = true; world.setNight?.(dark ? 1 : id === 'mist' || id === 'rain' ? 0.35 : 0); refreshLanterns();
  }
  function refreshLanterns() { layout.lanterns.forEach((l, i) => world.props?.setLantern?.(i, found.has(i) ? 1 : 0)); }

  const spot = () => {
    const r = layout.nearestRoad(st.pos[0], st.pos[2]);
    return r?.road?.name || 'Free Drive';
  };

  async function play({ mode, route, conditions, grid = null, wait = 3.4, ending = null }) {
    await cut(async () => {
      setConditions(conditions || g.cond); g.ending = ending || (mode === 'free' ? (g.ending || 'storm') : Math.random() < .5 ? 'storm' : 'night'); if (g.cond === 'dynamic') daytime.start(g.ending, mode === 'free' && g.t0 ? wander() : 0); ghostCar && (ghostCar.root.visible = false); g.drift.reset(); g.race = null; g.countdown = null; g.hudOff = false; g.missed = 0; g.kind = mode; g.sections = [];
      mend(); if (mode === 'free') { if (!g.stay) place(online.on ? slot(grid ?? online.players.size) : world.freeStart || home); g.stay = false; }
      else { const R = layout.routes.find(r => r.id === route) || layout.routes[0]; g.race = createRace(R, mode === 'time' ? store.get('ghost3:' + R.id) : null, LAPS[mode] || 1); place(grid === null ? home : slot(grid)); g.countdown = wait; g.target = world.medals[R.id].drift.bronze; }
      world.course.show(true); world.course.guide(false);
      g.race && (g.race.idx = 0); cams.set(g.view || 'chase'); g.mode = 'drive'; g.paused = false; ui.showHud(mode, { route, target: g.target, best: bests()[route]?.time3 }); input.enable(true); g.lastCount = 4; g.rev = 0; g.music('drive');
    });
  }
  g.music = m => audio?.music?.play(m === 'drive' ? (g.cond === 'moon' ? 'night' : 'roam') : m);

  function onEvent(kind, d) {
    if (kind === 'in') ui.toast(`${d.name} joined`); else if (kind === 'out') ui.toast(`${d.name} left`);
    else if (kind === 'lost') { ui.toast('Connection to the room lost'); toMenu().then(() => ui.setScreen('online', { error: 'The connection was lost. Join again with the same code.' })); }
    else if (kind === 'map') location.search = `?room=${d.room}&map=${d.map}`;
    else if (kind === 'race') { const t0 = performance.now(); ui.setScreen(null); play({ mode: d.mode, route: world.course.route.id, conditions: g.cond, grid: d.grid[online.id] ?? 0, wait: d.wait, ending: d.ending }).then(() => { g.countdown = Math.max(.5, d.wait - (performance.now() - t0) / 1000); }); }
    else if (kind === 'fin') { const r = d.list.at(-1); if (d.list.length && !d.list.some(q => q.id === online.id)) ui.toast(`${d.list[0].name} is in. ${d.list.length} finished.`); void r; }
    else if (kind === 'free' && g.kind !== 'free') { if (g.mode === 'result') { clearTimeout(g.later); play({ mode: 'free', conditions: g.cond }); } else { g.stay = true; play({ mode: 'free', conditions: g.cond }); ui.toast('Race over'); } }
  }
  async function join({ room, fail } = {}) {
    try { g.t0 = 0; const m = await online.connect({ room, name: store.get('name'), conditions: g.cond }); g.t0 = performance.now() - (m.age || 0) * 1000; g.ending = 'storm'; await play({ mode: 'free', conditions: m.conditions, grid: m.players.length }); ui.toast(m.players.length ? `You are in room ${m.room}` : `Room ${m.room} is open. Esc has the invite link.`); history.replaceState(null, '', `?room=${m.room}&map=${map}`); }
    catch (e) { if (fail) fail(e.message); else throw e; }
  }
  const pauseInfo = () => ({ mode: g.kind, name: g.race ? g.race.route.name : spot(), online: online.on ? { room: online.room, host: online.host === online.id, racing: !!online.race, names: ['You', ...[...online.players.values()].map(p => p.name)] } : null });
  function mend() { damage.repair(); online.repair(); }
  /** Another body for the player. The physics stays the same object, only its numbers change. */
  async function swapCar(id) { model = id; const turn = ++swapping; const next = await makeCar({ ...look(), car: id }, false); if (turn !== swapping) return dropCar(next); for (const k in car.uniforms) if (k !== 'uEnv' && k !== 'uPaint' && k !== 'uFlake' && k !== 'uRim') next.uniforms[k].value = car.uniforms[k].value; next.headPower = car.headPower; next.tailPower = car.tailPower; const old = car; car = next; dropCar(old); damage = createDamage(car); applyTune(id); vehicle.body.iy = applyTune.inertia(); fx?.setCar(car.root, false); window.__car = car; car.update(st); engine.post.reset = true; if (online.on) online.relook(); }

  function finish() {
    if (online.on) online.finish(g.race.time, g.kind === 'drift' ? (g.drift.bank(), g.drift.state.score) : 0); const extra = online.on ? { online: { list: () => online.results.map(r => ({ ...r, me: r.id === online.id })) } } : {};
    const R = g.race.route, all = bests(), old = all[R.id] || {}; g.mode = 'result'; input.enable(false); g.resultT = 0; audio.oneShot('finish'); cams.orbit.yaw = Math.atan2(cams.camera.position.x - st.pos[0], cams.camera.position.z - st.pos[2]); Object.assign(cams.orbit, { pitch: 0.16, dist: 6.2, auto: 0.12, shift: -1.1, roll: 0, lift: 0 }); g.camTo = null;
    const M0 = world.medals[R.id], medals = { ...M0, time: Object.fromEntries(Object.entries(M0.time).map(([k, v]) => [k, v * LAPS.time])) };
    if (g.kind === 'time') {
      const t = g.race.time, best = old.time3 ?? null, prev = g.race.best, splits = g.race.splits, S = 4, sections = []; let last = 0;
      for (let i = 0; i < S; i++) { const k = Math.round(((i + 1) * splits.length) / S) - 1, end = splits[k], b0 = i && prev?.splits ? prev.splits[Math.round((i * splits.length) / S) - 1] : 0, b1 = prev?.splits?.[k]; sections.push({ name: ['First sector', 'Second sector', 'Third sector', 'Finish'][i], time: end - last, delta: b1 !== undefined ? end - last - (b1 - b0) : null }); last = end; }
      const medal = medalFor(medals.time, t, 'time'), next = nextGoal(t, medals.time, 'time'); if (medal) setTimeout(() => audio.oneShot('medal'), 1700);
      if (best === null || t < best) { all[R.id] = { ...old, time3: t }; store.set('bests', all); store.set('ghost3:' + R.id, { time: t, splits, ghost: g.race.ghost }); }
      g.later = setTimeout(() => { if (g.mode !== 'result') return; g.music('result'); ui.setScreen('result', { ...extra, mode: 'time', route: R.id, name: R.name, time: t, best, medal, sections, next }); }, 1400);
    } else {
      g.drift.bank(); const s = { ...g.drift.state }, t = g.race.time, best = old.drift ?? null, medal = medalFor(medals.drift, s.score, 'drift'), next = nextGoal(s.score, medals.drift, 'drift'); if (medal) setTimeout(() => audio.oneShot('medal'), 1700);
      if (best === null || s.score > best) { all[R.id] = { ...old, drift: s.score }; store.set('bests', all); }
      g.later = setTimeout(() => { if (g.mode !== 'result') return; g.music('result'); ui.setScreen('result', { ...extra, mode: 'drift', route: R.id, name: R.name, score: s.score, best, medal, next, facts: [['Longest drift', `${Math.round(s.longest)} m`], ['Widest angle', `${Math.round(s.maxAngle)}°`], ['Best chain', points(s.best)], ['Time', time(t)]] }); }, 1400);
    }
  }
  const mix = (a, b, t) => a + (b - a) * t, nextGoal = (v, m, mode) => { for (const k of ['bronze', 'silver', 'gold']) if (mode === 'time' ? v > m[k] : v < m[k]) return { medal: k, value: m[k] }; return null; };

  function pause() { if (g.mode !== 'drive' || g.paused) return; g.paused = true; engine.post.reset = true; input.enable(false); ui.setScreen('pause', pauseInfo()); }
  function resume() { g.paused = false; g.hudOff = false; g.photo = null; engine.post.settings.dof = null; engine.post.settings.exposure = light(g?.cond); cams.orbit.roll = 0; ui.showHud(g.kind, { route: g.race?.route.id, target: g.target, best: bests()[g.race?.route.id]?.time3 }); input.enable(true); engine.post.reset = true; }
  function resetCar() { mend(); const p = g.race ? g.race.resetPose() : nearestPose(); place(p); ui.toast('Back on the road', { icon: 'reset' }); }
  function nearestPose() { const r = layout.nearestRoad(st.pos[0], st.pos[2]); if (!r?.road) return home; const R = r.road, i = Math.max(0, Math.min(R.n - 1, Math.round(r.s / R.step))); const h = Math.atan2(R.tx[i], R.tz[i]), a = Math.abs(Math.atan2(Math.sin(h - heading()), Math.cos(h - heading()))); return { x: R.x[i], z: R.z[i], heading: a > Math.PI / 2 ? h + Math.PI : h }; }

  function toMenu(to = 'menu') { return cut(async () => { if (online.on) { online.leave(); history.replaceState(null, '', location.pathname + '?map=' + map); } mend(); world.props?.reset?.(); g.mode = 'menu'; g.countdown = null; g.rev = 0; g.race = null; g.kind = null; g.photo = null; g.paused = false; world.course.show(true); world.course.guide(false); ghostCar && (ghostCar.root.visible = false); engine.post.settings.dof = null; engine.post.settings.exposure = light(g?.cond); atHome(to); input.enable(false); audio.oneShot('uiBack'); g.music('menu'); }); }
  const CAMS = { title: { yaw: 2.35, pitch: 0.09, dist: 6.6, fov: 46, shift: -0.9, auto: 0.004 }, menu: { yaw: 0.72, pitch: 0.075, dist: 5.6, fov: 44, shift: -1.15, auto: 0.02 }, garage: { yaw: 0.95, pitch: 0.12, dist: 5.4, fov: 42, shift: -0.95, auto: 0.09 }, routes: { yaw: 2.3, pitch: 0.16, dist: 7.4, fov: 44, shift: -1.2, auto: 0.02 }, conditions: { yaw: 2.75, pitch: 0.12, dist: 7.8, fov: 48, shift: -1.0, auto: 0.02 }, settings: { yaw: 0.72, pitch: 0.075, dist: 5.6, fov: 44, shift: -1.15, auto: 0.02 } };
  function menuCam(name, smooth = false) { if (!CAMS[name]) return; const c = { ...CAMS[name], yaw: CAMS[name].yaw + home.heading - (name === 'title' ? 0 : Math.PI) + (name === 'title' ? .55 : 0) }; if (smooth) g.camTo = { ...c }; else { Object.assign(cams.orbit, c); g.camTo = null; } }

  /** The title shows the car on the wooden bridge with the waterfall behind it, the menu shows it at the start of the Cedar Lane. */
  function onBridge() { place(home); menuCam('title'); g.bridge = true; }
  function atHome(cam) { place(home); menuCam(cam); g.bridge = false; }

  function onKey(name) {
    if (name === 'pause') return pause();
    if (g.mode !== 'drive' || g.paused) return;
    if (name === 'camera') { g.view = cams.next(); engine.post.reset = true; audio.oneShot('uiMove'); }
    if (name === 'reset') resetCar();
    if (name === 'lights') { g.lights = !g.lights; car.uniforms.uLights.value = g.lights ? 1 : 0; }
    if (name === 'photo' && !online.on) openPhoto();
    if ((name === 'race' || name === 'battle') && online.on && online.host === online.id && !online.race) online.start(name === 'race' ? 'time' : 'drift');
    if (name === 'hud') { g.hudOff = !g.hudOff; ui.showHud(g.hudOff ? null : g.kind, { route: g.race?.route.id, target: g.target, best: bests()[g.race?.route.id]?.time3 }); }
  }
  function openPhoto() {
    g.paused = true; g.camTo = null; input.enable(false, true); const p = cams.camera.position, dx = p.x - st.pos[0], dy = p.y - st.pos[1] - 0.62, dz = p.z - st.pos[2]; Object.assign(cams.orbit, { yaw: Math.atan2(dx, dz), dist: Math.max(2.6, Math.hypot(dx, dy, dz)), pitch: Math.atan2(dy, Math.hypot(dx, dz)), fov: 45, shift: 0, auto: 0, roll: 0, vYaw: 0, vPitch: 0 });
    g.photo = { fov: 45, focus: +cams.orbit.dist.toFixed(1), aperture: 2.8, exposure: 0, tilt: 0 }; applyPhoto(); ui.setScreen('photo', { ...g.photo });
  }
  function applyPhoto() { const p = g.photo; if (!p) return; cams.orbit.fov = p.fov; cams.orbit.roll = p.tilt * Math.PI / 180; const S = engine.post.settings; S.dof = { focus: p.focus, aperture: 2.2 / Math.max(p.aperture, 1) }; S.exposure = light(g.cond) * Math.pow(2, p.exposure); }
  async function savePhoto() { audio.oneShot('shutter'); g.saveNext = true; }

  function onAction(name, p = {}) {
    if (name === 'start') { audio.resume?.(); g.music('menu'); g.want = 'menu'; cut(() => atHome(g.want)); }
    else if (name === 'screen') { if (g.mode === 'menu') { g.want = p.name; if (p.name === 'title') cut(onBridge); else if (!g.bridge) menuCam(p.name, true); } else if (p.name === 'garage') menuCam('garage'); }
    else if (name === 'play') play(p); else if (name === 'pause') pause(); else if (name === 'resume') resume();
    else if (name === 'join') join(p); else if (name === 'race') { resume(); online.start(p.mode); }
    else if (name === 'restart' && online.on) play({ mode: 'free', conditions: g.cond });
    else if (name === 'restart') play({ mode: g.kind, route: g.race?.route.id, conditions: g.cond }); else if (name === 'reset') { resume(); resetCar(); }
    else if (name === 'quit') toMenu(p.to); else if (name === 'settings') applySettings();
    else if (name === 'garage') applyGarage(p); else if (name === 'conditions') { if (g.cond !== p.id) setConditions(p.id); }
    else if (name === 'photo') { if (p.open === true) openPhoto(); else if (p.open === false) { g.photo = null; Object.assign(cams.orbit, { roll: 0, fov: 44 }); engine.post.settings.dof = null; engine.post.settings.exposure = light(g?.cond); ui.setScreen('pause', pauseInfo()); } else if (p.photo) { Object.assign(g.photo, p.photo); applyPhoto(); } }
    else if (name === 'photoSave') savePhoto(); else if (name === 'camera') onKey('camera');
    else if (name === 'sound') audio.oneShot(p.name);
    else if (name === 'touch') { Object.assign(input.touch, p, { active: true }); }
  }
  function applySettings() {
    const s = settings(); audio.setMix({ engine: s.volumeEngine / 100, world: s.volumeForest / 100, music: s.volumeMusic / 100, ui: 0.8 }); quality.apply(s); cams.distanceScale = { near: 0.88, mid: 1, far: 1.22 }[s.cameraDistance] ?? 1; g.shake = s.cameraShake / 50;
    engine.post.settings.motionBlur = (s.motionBlur / 100) * 0.48; const help = { off: 0, none: 0, light: 0.75, strong: 1, full: 1 }[s.steerHelp] ?? 0.75; vehicle.aids && Object.assign(vehicle.aids, help ? { countersteer: help, stability: 0.5 + help * 0.5, traction: 1 } : { countersteer: 0.25, stability: 0.25, traction: 0.9 }); // "Off" keeps a rest of help, without any the car cannot be held with keys
  }
  function applyGarage(p) { const id = carOf(p.car).id; if (model === null) { model = id; applyTune(id); vehicle.body.iy = applyTune.inertia(); } else if (id !== model) { swapCar(id); return; } const a = PAINTS.find(x => x.id === p.paint) || PAINTS[0], r = RIMS.find(x => x.id === p.rim) || RIMS[0]; car.setPaint(a); car.setRim(r.srgb); engine.post.reset = false; if (online.on) online.relook(); }

  // places and lanterns
  let zone = '', zoneT = 0;
  function explore(dt) {
    zoneT -= dt; if (zoneT <= 0) { zoneT = 0.5; const name = world.placeName?.(st.pos[0], st.pos[2]); if (false) { zone = name; if (g.kind === 'free') ui.toast(name, { kind: 'place' }); } }
    layout.lanterns.forEach((l, i) => { if (found.has(i)) return; const d = Math.hypot(l.x - st.pos[0], l.z - st.pos[2]); if (d < 7.5) { found.add(i); store.set('lanterns', [...found]); g.lit = { i, t: 0 }; ui.setLantern?.(i); audio.oneShot('lantern'); ui.toast(found.size >= layout.lanterns.length ? 'Every lantern is lit' : tr('Lantern found, {0} of {1}', found.size, layout.lanterns.length), { icon: 'lantern' }); } });
    if (g.lit) { g.lit.t += dt; world.props?.setLantern?.(g.lit.i, Math.min(1, g.lit.t / 1.6)); if (g.lit.t > 1.6) g.lit = null; }
  }

  const hud = { speed: 0, rpm: 0, rpmMax: 9000, redline: 8500, gear: 1, x: 0, z: 0, heading: 0, time: 0, delta: null, progress: 0, checkpoint: 0, countdown: null, wrongWay: false, drift: { score: 0, chain: 0, multiplier: 1, hold: 0 } };
  const snd = { rpm: 900, throttle: 0, gear: 1, speed: 0, wheels: st.wheels, impact: 0, airborne: false, cameraMode: 'chase', forest: 1, rain: 0, wind: 0.4, paused: false }; const gp = { x: 0, z: 0, heading: 0 };
  // Where the next checkpoint is in the picture, 0..1 from the top left
  const mp = new THREE.Vector3(); hud.mark = { on: false, x: 0, y: 0, foot: 0, dist: 0 };
  function marker(r) {
    const m = hud.mark, c = r && r.running !== false && r.route.checkpoints[r.next]; m.on = false; if (!c || g.photo) return; const y = layout.heightAt(c.x, c.z); m.dist = Math.hypot(c.x - st.pos[0], c.z - st.pos[2]); if (m.dist < 14) return;
    mp.set(c.x, y + 7.5, c.z).project(cams.camera); if (mp.z > 1 || Math.abs(mp.x) > .94) return; m.x = mp.x * .5 + .5; m.y = Math.max(.11, .5 - mp.y * .5); mp.set(c.x, y, c.z).project(cams.camera); m.foot = .5 - mp.y * .5; m.on = true;
  }
  const COLORS = Object.fromEntries(PAINTS.map(p => [p.id, p.srgb])); hud.tags = []; hud.dots = [];
  /** Names over the other cars, dots for the map, place in the race. */
  function friends() {
    hud.tags.length = hud.dots.length = 0; hud.rank = null; hud.room = online.on ? { code: online.room, count: online.players.size + 1, host: online.host === online.id, racing: !!online.race } : null; if (!online.on) return; hud.rank = online.rank(g.race ? g.race.total : 0, g.drift.state.score, g.kind === 'drift');
    for (const p of online.players.values()) { if (!p.ready) continue; const q = p.s.pos, d = Math.hypot(q[0] - st.pos[0], q[2] - st.pos[2]); hud.dots.push({ x: q[0], z: q[2], color: COLORS[p.look.paint] || '#fff' }); if (d > 220) continue; mp.set(q[0], q[1] + 1.75, q[2]).project(cams.camera); if (mp.z > 1 || Math.abs(mp.x) > 1.05 || Math.abs(mp.y) > 1.1) continue; hud.tags.push({ id: p.id, name: p.name, x: mp.x * .5 + .5, y: .5 - mp.y * .5, alpha: (p.away ? .45 : 1) * Math.min(1, (230 - d) / 60), size: Math.max(.72, Math.min(1.1, 16 / (d + 6))).toFixed(2) }); }
  }
  let wasGear = 1; g.fade = 0; g.fadeTo = 1;

  function frame(dt) {
    dt = Math.min(dt, 0.1); g.time += dt; const inp = input.poll(dt); inp.autoGears = settings().gears !== 'manual' || input.device === 'touch';
    const driving = g.mode === 'drive' && !g.paused; others.length = 0; world.props?.around?.(st.pos[0], st.pos[2], others); online.update(dt, others, { brake: inp.brake > .05 && driving, progress: g.race ? g.race.total : 0, score: g.drift.state.score, away: !driving && g.mode !== 'result' }); vehicle.others = driving || g.mode === 'result' ? others : [];
    if (driving || g.mode === 'result') {
      if (g.countdown !== null) { g.countdown -= dt; const c = Math.ceil(g.countdown); if (c !== g.lastCount) { g.lastCount = c; audio.oneShot(c > 0 ? 'countdown' : 'go'); } g.rev += (inp.throttle - g.rev) * Math.min(1, dt * 6); inp.throttle = 0; inp.brake = 0; inp.handbrake = 1; inp.steer = 0; if (g.countdown <= 0) { g.countdown = null; g.race.start(); } }
      if (g.mode === 'result') { inp.throttle = 0; inp.brake = 0.7; inp.steer = 0; inp.handbrake = Math.abs(st.speed) < 2 ? 1 : 0; }
      vehicle.step(dt, inp); const v = st;
      if (st.impact > 1.6 && st.impactKind === 'solid') { const [x, y, z] = st.impactPos, [nx, nz] = st.impactDir; if (g.time - (g.lastCrash || 0) > .09) { g.lastCrash = g.time; fx?.crash?.(x, y + .1, z, nx, nz, st.impact, st.vel); } if (st.impact > 2.4 && (nx || nz) && g.time - (g.lastDent || 0) > .12) { g.lastDent = g.time; const d = [...damage.local(st, x, y, z, nx, nz), +Math.min(.30, (st.impact - 1.6) * .021).toFixed(3)]; if (damage.dent(...d)) online.dent(d); } }
      if (damage.total.front > .55 && !g.paused) { const s = Math.sin(heading()), c = Math.cos(heading()); fx?.steam?.(st.pos[0] + s * 1.6, st.pos[1] + .85, st.pos[2] + c * 1.6, st.vel, (damage.total.front - .45) * 60 * dt * .55); }
      if (st.impact > 1.2) { cams.addShake(Math.min(1, st.impact * 0.09) * g.shake); input.rumble(st.impact * 0.12, st.impact * 0.08, 140); }
      if (vehicle.isStuck && driving && (g.stuckT = (g.stuckT || 0) + dt) > 2.5) { g.stuckT = 0; resetCar(); } else if (!vehicle.isStuck) g.stuckT = 0;
      if (st.gear !== wasGear) { if (st.gear > 0 && wasGear > 0) audio.oneShot('shift'); wasGear = st.gear; }
      if (driving && g.race && g.countdown === null) { const ev = g.race.update(dt, v.pos[0], v.pos[2], heading(), v.speed); if (ev === 'lap') { audio.oneShot('checkpoint'); ui.toast(g.race.lap + 1 === g.race.laps ? 'Last lap' : `Lap ${g.race.lap + 1} of ${g.race.laps}`); } if (ev === 'checkpoint') { audio.oneShot('checkpoint'); } if (ev === 'finish') finish(); else if (g.race.missed && g.race.off < 8 && g.missed !== g.race.next) { g.missed = g.race.next; ui.toast(input.device === 'keyboard' ? 'Gate missed. R puts you in front of it.' : 'Gate missed. Reset puts you in front of it.', { icon: 'reset' }); } }
      if (driving && g.kind === 'drift' && g.countdown === null) { if (g.drift.update(dt, st) === 'lost') audio.oneShot('impact'); } else if (driving && g.kind === 'free') g.drift.update(dt, st);
      if (driving) explore(dt);
    } else if (g.mode === 'menu') { vehicle.step(dt, { throttle: 0, brake: 1, steer: 0, handbrake: 1, gearUp: false, gearDown: false, autoGears: true }); }
    const target = inp.brake > 0.05 && driving ? 1 : 0; car.uniforms.uBrake.value += (target - car.uniforms.uBrake.value) * Math.min(1, dt * 18); if (driving) car.uniforms.uDirt.value = Math.max(0.12, Math.min(1, car.uniforms.uDirt.value + dt * (g.cond === 'rain' ? -0.012 : 0.0016) * Math.min(1, Math.abs(st.speed) / 12)));
    car.update(st);
    if (ghostCar) { const gh = g.race?.best?.ghost, on = driving && g.kind === 'time' && gh && g.countdown === null && ghostPose(gh, g.race.time, gp); ghostCar.root.visible = !!on; if (on) ghostCar.pose(gp, layout, dt); }

    if (daytime.on) { if (g.mode === 'drive' && g.kind === 'free') { g.t0 ||= performance.now(); daytime.set(wander()); } else if (g.race) daytime.set(g.race.total * 1.04); const l = daytime.update(g.paused && !online.on ? 0 : dt, cams.camera, g.mode === 'drive' || g.mode === 'result'); if (l) { if (!g.photo) engine.post.settings.exposure = l.light; car.headPower = l.head; car.tailPower = mix(1, .3, l.lamps); wetGrip = l.grip; g.rain = l.rain; g.mood = l.rain > .3 ? 'rain' : l.lamps > .7 ? 'moon' : daytime.p > .4 ? 'golden' : 'sun'; } }
    // camera
    const back = driving && input.held('look'); if (back !== g.back) { g.back = back; engine.post.reset = engine.shadows.force = true; }
    if (driving) cams.drive(dt, st, car.root, input.look, input.held('look'));
    else { if (g.camTo) { const o = cams.orbit, k = 1 - Math.exp(-2.6 * dt); let dy = g.camTo.yaw - o.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.yaw += dy * k; for (const n of ['pitch', 'dist', 'fov', 'shift']) o[n] += (g.camTo[n] - (o[n] || 0)) * k; o.auto = g.camTo.auto; if (Math.abs(dy) < 0.01) g.camTo = null; } cams.show(dt, car.root, input.look); if (g.photo) cams.orbit.fov = g.photo.fov; }
    car.driver.visible = !(driving && cams.state.view === 'cockpit');

    world.course.guide(!!(g.race && g.mode === 'drive'), g.race ? g.race.idx : 0, Math.abs(st.speed)); fx?.update(g.paused ? 0 : dt, cams.camera, st); world.update(cams.camera, dt, g.time);
    const rpm = g.countdown === null ? st.rpm : 950 + g.rev * 6900; snd.rpm = rpm; snd.throttle = g.countdown === null ? st.throttle : g.rev; snd.gear = st.gear; snd.speed = Math.abs(st.speed); snd.impact = st.impact; snd.airborne = st.airborne; snd.cameraMode = !driving ? 'cinematic' : cams.state.view === 'cockpit' || cams.state.view === 'bonnet' ? 'cockpit' : 'chase'; snd.condition = daytime.on ? g.mood || 'sun' : g.cond; snd.impactKind = st.impactKind; { const w = world.creekNear(st.pos[0], st.pos[2]), m = cams.camera.matrixWorld.elements; snd.water = w.near; const dx = w.x - m[12], dz = w.z - m[14]; snd.waterPan = (dx * m[0] + dz * m[2]) / Math.max(4, Math.hypot(dx, dz)); } snd.rain = daytime.on ? g.rain || 0 : g.cond === 'rain' ? 1 : 0; snd.wind = G.uWind.value.z; snd.paused = g.paused; snd.forest = world.forestAt?.(st.pos[0], st.pos[2]) ?? 0.8; audio.update(dt, snd);
    if (g.mode === 'drive' && !g.paused) {
      hud.speed = Math.abs(st.speed); hud.rpm = rpm; hud.gear = g.countdown === null ? st.gear : 1; hud.x = st.pos[0]; hud.z = st.pos[2]; hud.heading = heading(); const r = g.race; hud.time = r ? r.time : 0; hud.delta = r ? r.delta : null; hud.progress = r ? r.total : 0; hud.laps = r && r.laps > 1 ? [r.lap + 1, r.laps] : null; hud.checkpoint = r ? r.next : 0; hud.countdown = g.countdown === null ? null : Math.max(0, Math.ceil(g.countdown)); hud.wrongWay = r ? r.wrongWay : false; const d = g.drift.state; hud.drift.score = d.score; hud.drift.chain = d.chain; hud.drift.multiplier = d.multiplier; hud.drift.hold = d.hold; marker(r); friends(); hud.target = g.target; hud.launch = g.countdown !== null && g.rev > .3; hud.tcr = st.tractionCut > .04 && Math.abs(st.speed) > 1; hud.abs = inp.brake > .6 && Math.abs(st.speed) > 6 && st.wheels.some(w => (w.slideSpeed || 0) > 1.2); ui.update(hud);
    }
    // fades run on real time
    g.fade += Math.sign(g.fadeTo - g.fade) * Math.min(Math.abs(g.fadeTo - g.fade), dt * 3.4); engine.post.final.u.uFade.value = g.fade * g.fade * (3 - 2 * g.fade); if (g.fade <= 0 && g.onBlack) { const f = g.onBlack; g.onBlack = null; f(); }
    const p = car.root.position; engine.sight(p.x, p.y + 0.75, p.z, (g.mode === 'drive' && !g.photo && (cams.state.view === 'cockpit' || cams.state.view === 'bonnet')) ? 0 : 1);
    engine.render(cams.camera, g.paused && !g.photo ? 1e-4 : dt);
    if (g.saveNext) { g.saveNext = false; try { canvas.toBlob(b => { if (!b) return ui.toast('Saving did not work'); savePicture(b).then(() => ui.toast('Picture saved', { icon: 'camera' }), () => ui.toast('Saving did not work')); }, 'image/png'); } catch { ui.toast('Saving did not work'); } }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  onBridge();
  return { join, online, daytime, damage: () => damage, frame, onAction, vehicle, cams, input, state: g, play, toMenu, setConditions, applySettings, applyGarage, place, found };
}
