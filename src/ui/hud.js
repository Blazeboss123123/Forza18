// Head-up display of the drift trial. update() runs every frame and touches the DOM only where a value changed.
import { h, icon, time, points, clamp } from './dom.js';
import { ICONS } from './brand.js';
import { t } from './lang.js';
import { createMinimap } from './map.js';
import { createTouch } from './touch.js';

const SMALL = matchMedia('(max-height: 580px), (max-width: 900px)');
const A0 = 215, A1 = -8, KMAX = 9; // dial: degrees at 0 and at 9 (thousand rpm), counted against the clock from the right
const at = (k, r) => { const a = (A0 + (A1 - A0) * k / KMAX) * Math.PI / 180; return [(100 + Math.cos(a) * r).toFixed(1), (100 - Math.sin(a) * r).toFixed(1)]; };
function dial(red) {
  const arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 ${(b - a) / KMAX * 223 > 180 ? 1 : 0} 1 ${at(b, r)}`; let s = `<path class="arc" d="${arc(0, KMAX, 88)}"/><path class="hot" d="${arc(red, KMAX, 86)}"/>`;
  for (let k = 0; k <= KMAX; k++) { s += `<path class="tick" d="M${at(k, 88)}L${at(k, 82)}"/>`; const [x, y] = at(k, 73); s += `<text class="${k >= red ? 'n hotn' : 'n'}" x="${x}" y="${y}">${k}</text>`; }
  return `<svg viewBox="0 0 200 175" aria-hidden="true"><g class="face">${s}</g><g class="needle"><path d="M100 26V52"/></g><circle class="ring" cx="100" cy="100" r="21"/></svg>`;
}

export function createHud({ emit, settings, onPause }) {
  const T = s => document.createTextNode(s), row = (k, v) => h('div', {}, h('span', {}, k), h('b', {}, v));
  // Top left: progress and the three numbers of the run
  const done = T('Complete'), pct = T('0%'), score = T('0'), togo = T('0'), third = T('0'), thirdName = T('Target'), firstName = T('Score');
  const card = h('div.card', { 'aria-hidden': 'true' }, h('p.pct', {}, h('b', {}, pct), h('span', {}, done)), h('div.rows', {}, h('div', {}, h('span', {}, firstName), h('b', {}, score)), row('To go', togo), h('div', {}, h('span', {}, thirdName), h('b', {}, third))));
  const T1 = T('1/1'), chip = h('div.room', { 'aria-hidden': 'true' }), tags = h('div.tags', { 'aria-hidden': 'true' }), pool = new Map();
  const pos = h('p.pos', { 'aria-hidden': 'true' }, h('span', {}, 'Position'), h('b', {}, T1));
  // Marker over the next checkpoint
  const far = T(''), mark = h('div.cp', { 'aria-hidden': 'true' }, h('b', {}, far), h('i.u'), h('span', {}, 'Checkpoint'), h('i.l'));
  // Dial
  const face = h('div.dial'), gear = T('1'), unit = T('MPH'), d = [T('0'), T('0'), T('0')], de = d.map(x => h('b', {}, x)), lamp = (c, s) => h('span.lamp.' + c, {}, s), lc = lamp('lc', 'LC'), tcr = lamp('tcr', 'TCR'), abs = lamp('abs', 'ABS');
  const speed = h('div.gauge', { 'aria-hidden': 'true' }, face, h('span.g', {}, gear), lc, tcr, abs, h('span.unit', {}, unit), h('p.num', {}, de));
  // Drift chain and calls
  const chain = T('0'), mult = T(''), word = T('Drift'), left = h('i'), drift = h('div.chainbox', { 'aria-hidden': 'true' }, h('p.word', {}, word), h('p.pts', {}, h('b', {}, chain), h('span', {}, mult)), h('div.hold', {}, left));
  const count = h('p.count', { 'aria-live': 'assertive' }, h('span')), wrong = h('p.wrong', {}, icon(ICONS.turn), h('span', {}, 'Wrong way'));
  const keys = h('div.keys.no-touch', { 'aria-hidden': 'true' }, h('span', {}, h('b', {}, 'C'), 'View'), h('span', {}, h('b', {}, 'R'), 'Reset'));
  const mini = createMinimap(184), pad = createTouch(emit, onPause);
  const el = h('div.hud', {}, h('i.shade'), mini.el, card, pos, chip, tags, mark, speed, drift, keys, count, wrong, pad.el);

  let kind = null, map = null, route = null, red = 0, needle = null, compact = null, carX = 0, carZ = 0, turn = false, last = {}, tShown = 0, countNow = null, best = 0;
  const set = (key, node, v) => { if (last[key] !== v) { last[key] = v; node.data = v; } }, flag = (key, node, c, v) => { if (last[key] !== v) { last[key] = v; node.classList.toggle(c, v); } };
  function setRed(r) { red = r; face.innerHTML = dial(r * KMAX); needle = face.querySelector('.needle'); last.rpm = -1; }
  setRed(0.88);
  function fit() { const small = SMALL.matches; if (small === compact) return; compact = small; mini.resize(small ? 104 : parseFloat(getComputedStyle(document.documentElement).fontSize) * 14.5); }
  const onResize = () => { compact = null; fit(); }; window.addEventListener('resize', onResize); fit();
  const dist = m => (settings.units === 'mph' ? (m / 1609.34).toFixed(2) + ' MI' : (m / 1000).toFixed(2) + ' KM');

  return {
    el, minimap: mini, setMap(m) { map = m; mini.setMap(m); }, resetTouch: pad.reset,
    /** kind: 'free' | 'time' | 'drift'. data: { route: id, target, best } */
    show(k, data = {}) {
      kind = k; el.dataset.kind = k || ''; route = map?.routes.find(r => r.id === data.route) || null; mini.setRoute(k === 'free' ? null : route?.id); last = {}; setRed(red); countNow = null; best = data.best;
      thirdName.data = t(k === 'time' ? 'Best' : 'Target'); firstName.data = t(k === 'time' ? 'Time' : 'Score'); third.data = k === 'time' ? (best ? time(best) : '--') : points(data.target ?? 3000);
      for (const [n, c] of [[drift, 'is-on'], [wrong, 'is-on'], [card, 'is-won'], [mark, 'is-on']]) n.classList.remove(c); count.getAnimations().forEach(a => a.cancel()); count.classList.remove('is-go');
    },
    update(s) {
      if (!kind) return; const now = performance.now(), mph = settings.units === 'mph'; turn = !turn;
      set('unit', unit, mph ? 'MPH' : 'KM/H'); const v = Math.round(Math.abs(s.speed) * (mph ? 2.23694 : 3.6)) || 0;
      if (v !== last.v && (now - tShown > 55 || v === 0 || last.v === undefined)) { tShown = now; last.v = v; const q = ('' + Math.min(v, 999)).padStart(3, '0'); let lead = true; for (let i = 0; i < 3; i++) { lead = lead && q[i] === '0' && i < 2; set('d' + i, d[i], q[i]); flag('l' + i, de[i], 'is-lead', lead); } }
      set('gear', gear, s.gear === 0 ? 'N' : s.gear < 0 ? 'R' : '' + s.gear);
      const r = (s.redline || 8500) / (KMAX * 1000); if (Math.abs(r - red) > 0.01) setRed(r); const a = Math.round((A0 - 90 + (A1 - A0) * clamp(s.rpm / (KMAX * 1000), 0, 1)) * -2) / 2; if (a !== last.rpm) { last.rpm = a; needle.setAttribute('transform', `rotate(${a} 100 100)`); }
      flag('lc', lc, 'is-on', !!s.launch); flag('tcr', tcr, 'is-on', !!s.tcr); flag('abs', abs, 'is-on', !!s.abs);
      carX = s.x; carZ = s.z; if (turn) mini.update(s.x, s.z, s.heading, clamp(Math.abs(s.speed) / 60, 0, 1), s.checkpoint || 0, s.dots);
      if (kind !== 'free') {
        set('pct', pct, Math.floor(clamp(s.progress || 0, 0, 1) * 100) + '%'); if (route) set('togo', togo, dist(route.length * (s.laps ? s.laps[1] : 1) * (1 - clamp(s.progress || 0, 0, 1))));
        if (kind === 'drift') { const n = Math.round(s.drift.score); if (n !== last.n) { last.n = n; score.data = points(n); } flag('won', card, 'is-won', n >= (s.target || 3000)); } else if (turn) set('time', score, time(s.time || 0));
        const m = s.mark; flag('cp', mark, 'is-on', !!m?.on); if (m?.on) { mark.style.transform = `translate(${(m.x * innerWidth).toFixed(1)}px, ${(m.y * innerHeight).toFixed(1)}px)`; set('far', far, mph ? Math.round(m.dist * 1.09361 / 10) * 10 + ' YD' : Math.round(m.dist / 10) * 10 + ' M'); const len = Math.max(20, (m.foot - m.y) * innerHeight - 50); mark.style.setProperty('--len', len.toFixed(0) + 'px'); }
      }
      const q = s.drift, on = kind !== 'time' && q.chain > 4; flag('chain', drift, 'is-on', on);
      if (on) { const c = Math.round(q.chain); if (c !== last.c) { last.c = c; chain.data = points(c); } set('mult', mult, q.multiplier > 1 ? 'x' + q.multiplier : ''); set('word', word, t(c > 1200 ? 'Ultimate drift' : c > 600 ? 'Awesome drift' : c > 250 ? 'Great drift' : 'Drift')); const k = Math.round(clamp(q.hold ?? 1, 0, 1) * 100) / 100; if (k !== last.hold) { last.hold = k; left.style.transform = `scaleX(${k})`; } }
      if (s.laps) set('lap', done, 'Lap ' + s.laps[0] + '/' + s.laps[1]); else set('lap', done, t('Complete')); set('rank', T1, s.rank ? s.rank[0] + '/' + s.rank[1] : '1/1'); const rm = s.room; const key = rm ? rm.code + rm.count + rm.host + rm.racing : ''; if (key !== last.room) { last.room = key; chip.replaceChildren(...(rm ? [h('b', {}, 'Room ' + rm.code), h('span', {}, rm.count + (rm.count === 1 ? ' driver' : ' drivers')), !rm.racing && h('span.do', {}, rm.host ? 'G race   T drift battle' : 'The host starts the race')].filter(Boolean) : [])); }
      const seen = new Set(); for (const g of s.tags || []) { seen.add(g.id); let e = pool.get(g.id); if (!e) { pool.set(g.id, e = h('span.tag', {}, h('b'), h('i'))); tags.append(e); } if (e.firstChild.textContent !== g.name) e.firstChild.textContent = g.name; e.style.opacity = g.alpha; e.style.transform = `translate(${(g.x * innerWidth).toFixed(1)}px, ${(g.y * innerHeight).toFixed(1)}px) translate(-50%, -100%) scale(${g.size})`; } for (const [id, e] of pool) if (!seen.has(id)) { e.remove(); pool.delete(id); }
      flag('wrong', wrong, 'is-on', !!s.wrongWay);
      const n = s.countdown == null ? null : Math.ceil(s.countdown);
      if (n !== countNow) {
        const go = n === 0 || (n === null && countNow > 0); countNow = n;
        if (go || (n > 0 && n <= 3)) {
          count.firstChild.textContent = go ? t('GO!') : n; count.getAnimations().forEach(a => a.cancel());
          count.animate([{ opacity: 0, transform: 'translateX(-50%) skewX(-12deg) scale(1.35)' }, { opacity: 1, transform: 'translateX(-50%) skewX(-12deg)' }], { duration: 170, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
          if (go) count.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1300, duration: 220, fill: 'forwards' });
        }
      }
    },
    nearestLantern() { let b = null, bd = Infinity; for (const l of map?.lanterns || []) { const d = (l.x + carX) ** 2 + (l.y + carZ) ** 2; if (!l.found && d < bd) { bd = d; b = l; } } return b; },
    destroy() { window.removeEventListener('resize', onResize); pad.destroy(); },
  };
}
