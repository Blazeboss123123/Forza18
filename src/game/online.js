// Playing with friends. The server only passes messages on, every player simulates their own car. Other cars are drawn a little ahead of
// their last message, and a crash is worked out by whoever notices it first, who then tells the other one how hard it was.
import { createDamage } from './damage.js';
import { CARS } from './cars.js';
import { CAR } from '../assets/car/spec.js';
const RATE = 1 / 20, f = (v, n = 3) => +v.toFixed(n), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), num = Number.isFinite;

export const canPlay = () => location.protocol.startsWith('http');
export function createOnline({ makeCar, dropCar, vehicle, props, map, onEvent, look }) {
  let ws = null, acc = 0, seq = 0; const players = new Map(), st = vehicle.state;
  const api = {
    room: null, id: null, host: null, race: null, players, get on() { return !!api.room; }, results: [], ping: 0,
    connect({ room, name, conditions }) {
      return new Promise((done, fail) => {
        if (!canPlay()) return fail(new Error('Online play needs the game server. Open the game from your Render address.'));
        api.leave(); const s = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`), late = setTimeout(() => { s.close(); fail(new Error('No answer from the server. It may still be waking up, try again in a minute.')); }, 45000);
        s.onopen = () => send({ t: 'join', room: room || null, name, map, conditions, ...look() }); s.onerror = () => { clearTimeout(late); fail(new Error('Could not reach the game server.')); };
        s.onclose = () => { clearTimeout(late); if (ws !== s) return; const was = api.room; clear(); if (was) onEvent('lost'); };
        s.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'welcome') { clearTimeout(late); if (m.map !== map) { onEvent('map', m); return; } Object.assign(api, { room: m.room, id: m.id, host: m.host }); m.players.forEach(add); done(m); } else if (m.t === 'no') { clearTimeout(late); fail(new Error(m.why)); s.close(); } else take(m); };
      });
    },
    leave() { const s = ws; ws = null; clear(); if (s) { s.onclose = null; try { s.close(); } catch { /* gone */ } } },
    start(mode) { send({ t: 'start', mode }); }, finish(time, score) { send({ t: 'fin', time: f(time), score: Math.round(score) }); }, relook() { send({ t: 'look', ...look() }); }, dent(d) { send({ t: 'dent', d }); }, repair() { send({ t: 'fix' }); }, prop(o) { send({ t: 'prop', d: [o.id, f(o.x), f(o.z), f(o.yaw), f(o.vx), f(o.vz), f(o.w)] }); },
    /** Moves the other cars and fills the list of bodies for the physics. */
    update(dt, out, me) {
      if (!api.room) return; acc += dt; if (acc >= RATE) { acc %= RATE; if (ws?.readyState === 1 && ws.bufferedAmount < 20000) { const q = st.quat; send({ t: 's', d: [++seq, ...st.pos.map(v => f(v)), ...q.map(v => f(v, 4)), ...st.vel.map(v => f(v, 2)), f(st.angVel[1]), f(st.wheels[0].steer), f(st.wheels[2].spinVel, 1), Math.round(st.rpm), me.brake ? 1 : 0, f(me.progress), Math.round(me.score), me.away ? 1 : 0] }); } }
      for (const p of players.values()) {
        const s = p.s; if (!p.car || !p.ready) continue; p.age += dt; const ahead = Math.min(p.age + .05, .30), k = 1 - Math.exp(-9 * dt), dk = Math.exp(-2.6 * dt);
        p.kx *= dk; p.kz *= dk; p.kw *= dk; p.ox = (p.ox + p.kx * dt) * Math.exp(-3 * dt); p.oz = (p.oz + p.kz * dt) * Math.exp(-3 * dt); p.oy = (p.oy + p.kw * dt) * Math.exp(-3 * dt);
        const tx = p.net[1] + p.net[8] * ahead + p.ox, ty = p.net[2] + p.net[9] * ahead * .5, tz = p.net[3] + p.net[10] * ahead + p.oz; s.pos[0] += p.net[8] * dt; s.pos[2] += p.net[10] * dt; if (Math.hypot(tx - s.pos[0], tz - s.pos[2]) > 9) { s.pos[0] = tx; s.pos[1] = ty; s.pos[2] = tz; } s.pos[0] += (tx - s.pos[0]) * k; s.pos[1] += (ty - s.pos[1]) * (1 - Math.exp(-14 * dt)); s.pos[2] += (tz - s.pos[2]) * k;
        const a = (p.net[11] * ahead + p.oy) / 2, qy = Math.sin(a), qw = Math.cos(a), [x, y, z, w] = p.net.slice(4, 8), Q = [qw * x + qy * z, qw * y + qy * w, qw * z - qy * x, qw * w - qy * y]; let dot = 0; for (let i = 0; i < 4; i++) dot += Q[i] * s.quat[i]; const sg = dot < 0 ? -1 : 1, kq = 1 - Math.exp(-13 * dt); let l = 0; for (let i = 0; i < 4; i++) { s.quat[i] += (Q[i] * sg - s.quat[i]) * kq; l += s.quat[i] ** 2; } l = Math.sqrt(l); for (let i = 0; i < 4; i++) s.quat[i] /= l;
        s.vel[0] = p.net[8]; s.vel[1] = p.net[9]; s.vel[2] = p.net[10]; for (let i = 0; i < 4; i++) { s.wheels[i].spin += p.net[13] * dt; s.wheels[i].steer = i < 2 ? p.net[12] : 0; } s.brake = p.net[15];
        const yaw = Math.atan2(2 * (s.quat[0] * s.quat[2] + s.quat[3] * s.quat[1]), 1 - 2 * (s.quat[0] ** 2 + s.quat[1] ** 2)), b = p.body; b.yaw = yaw; b.x = s.pos[0] + Math.sin(yaw) * .03; b.z = s.pos[2] + Math.cos(yaw) * .03; b.y = s.pos[1]; b.vx = p.net[8] + p.kx; b.vz = p.net[10] + p.kz; b.w = p.net[11] + p.kw; b.moved = false; p.yaw = yaw; p.cool -= dt; p.progress = p.net[16]; p.score = p.net[17]; p.away = !!p.net[18];
        p.car.root.visible = true; if (!p.away && p.age < 1.5 && Math.hypot(b.x - st.pos[0], b.z - st.pos[2]) < 12) out.push(b); p.car.uniforms.uBrake.value += (s.brake - p.car.uniforms.uBrake.value) * Math.min(1, dt * 18); p.car.update(s);
      }
    },
  };
  const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  function clear() { for (const p of players.values()) if (p.car) dropCar(p.car); players.clear(); api.room = api.id = api.host = api.race = null; api.results = []; }
  function add(m) {
    if (m.id === api.id || players.has(m.id)) return; const im = 1 / 1460, p = { id: m.id, name: m.name, look: m, car: null, ready: false, net: new Array(19).fill(0), age: 9, ox: 0, oz: 0, oy: 0, kx: 0, kz: 0, kw: 0, cool: 0, progress: 0, score: 0, s: { pos: [0, -50, 0], quat: [0, 0, 0, 1], vel: [0, 0, 0], wheels: [0, 1, 2, 3].map(() => ({ compression: 0, steer: 0, spin: 0 })), driftAngle: 0, brake: 0 } }; p.net[7] = 1;
    p.body = { im, ii: 1 / 2255, x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, w: 0, hl: (CAR.noseZ - CAR.tailZ) / 2, hw: CAR.width / 2, player: p,
      push(jx, jz, ox, oz, x, z, j) { const w = (oz * jx - ox * jz) / 2255; p.kx += jx * im; p.kz += jz * im; p.kw += w; this.vx += jx * im; this.vz += jz * im; this.w += w; if (p.cool <= 0) { p.sum = [0, 0]; p.cool = .12; const at = [x, z]; setTimeout(() => { send({ t: 'hit', to: p.id, d: [f(p.sum[0], 1), f(p.sum[1], 1), f(at[0]), f(at[1])] }); }, 25); } p.sum[0] += jx; p.sum[1] += jz; p.mine = performance.now(); } };
    players.set(m.id, p); build(p); (m.dents || []).forEach(d => p.damage?.dent(...d)); onEvent('in', p);
  }
  async function build(p) { const old = p.car, tag = p.tag = {}; const car = await makeCar(p.look); if (!players.has(p.id) || p.tag !== tag) return dropCar(car); if (old) dropCar(old); p.car = car; p.damage = createDamage(car); (p.look.dents || []).forEach(d => p.damage.dent(...d)); car.root.visible = p.ready; }
  function take(m) {
    const p = players.get(m.i);
    if (m.t === 's' && p) { const d = m.d; if (!Array.isArray(d) || d.length < 19 || !d.every(num) || d[0] <= p.net[0] && p.net[0] - d[0] < 1000) return; p.net = d; p.age = 0; if (!p.ready) { p.ready = true; p.s.pos = d.slice(1, 4); p.s.quat = d.slice(4, 8); } }
    else if (m.t === 'in') add(m.p); else if (m.t === 'out' && p) { players.delete(m.i); if (p.car) dropCar(p.car); onEvent('out', p); if (m.host) api.host = m.host; }
    else if (m.t === 'hit' && p) { const [jx, jz, x, z] = m.d; if (![jx, jz, x, z].every(num)) return; if (performance.now() - (p.mine || 0) < 260) return; /* both noticed it: my own game has already pushed me */ vehicle.strike(jx, jz, x, z); }
    else if (m.t === 'dent' && p) { p.damage?.dent(...m.d); (p.look.dents ||= []).push(m.d); } else if (m.t === 'fix' && p) { p.damage?.repair(); p.look.dents = []; } else if (m.t === 'prop' && Array.isArray(m.d)) props?.set(...m.d);
    else if (m.t === 'look' && p) { Object.assign(p.look, m.p, { dents: [] }); build(p); } else if (m.t === 'race') { api.race = m; api.results = []; onEvent('race', m); } else if (m.t === 'fin') { api.results = m.list; onEvent('fin', m); } else if (m.t === 'free') { api.race = null; onEvent('free', m); }
  }
  /** Place in the race: finished ones first, then who is furthest. */
  api.rank = (progress, score, drift) => { const done = api.results.findIndex(r => r.id === api.id); let n = 1; for (const p of players.values()) { const fin = api.results.findIndex(r => r.id === p.id); if (drift ? p.score > score : fin >= 0 ? done < 0 || fin < done : done < 0 && p.progress > progress) n++; } return [n, players.size + 1]; };
  void wrap; void CARS; return api;
}
