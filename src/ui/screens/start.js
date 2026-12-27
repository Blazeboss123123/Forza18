// Loading, title, main menu and pause.
import { h } from '../dom.js';
import { t } from '../lang.js';
import { wordmark } from '../brand.js';
import { MODES, TIPS, MAPS } from '../data.js';
import { entry, hints } from '../widgets.js';
import { createLeaves } from '../leaves.js';

/** data: { progress, label, tip }. A label that ends like a sentence means that loading has stopped, it is then shown as a message. */
export function loading(ctx, { progress = 0, label = '', tip } = {}) {
  const canvas = h('canvas.leaves'), bar = h('i'), text = h('span', {}, label), num = h('span.num');
  // The tip changes with every start without needing randomness.
  const tips = TIPS.filter(tip => !tip.keys || ctx.input() !== 'touch').map(tip => tip.text || tip), n = (ctx.store.get('starts') || 0) % tips.length;
  ctx.store.set('starts', n + 1);
  const track = h('div.bar', { role: 'progressbar', 'aria-label': 'Loading progress' }, bar);
  const box = h('div.load', {}, h('div.word', { html: wordmark() }), track, h('p.state', {}, text, num), h('p.tip', {}, tip || tips[n]));
  const el = h('section.screen.s-loading', { 'aria-label': 'Loading' }, canvas, box);
  const leaves = createLeaves(canvas);
  const set = (p, l) => {
    bar.style.transform = `scaleX(${p})`;
    num.textContent = Math.round(p * 100) + ' %';
    track.setAttribute('aria-valuenow', Math.round(p * 100));
    if (l != null) { text.textContent = t(l); box.classList.toggle('is-stopped', /[.!]$/.test(l)); }
    leaves.set(p);
  };
  set(progress, label);
  return { el, progress: set, jump: leaves.jump, dispose: leaves.destroy };
}

export function title(ctx) {
  const el = h('section.screen.s-title', { 'aria-label': 'Title' },
    h('div.word', { html: wordmark() }),
    h('p.press', {}, h('span.no-touch', {}, 'Press any key'), h('span.for-touch', {}, 'Tap to start')));
  return { el, any: key => { if (key === 'Escape' || key === 'Tab') return false; ctx.emit('start'); ctx.go('menu'); return true; } };
}

function list(items, line) {
  return h('nav.list', {}, items.map(([label, fn, text]) => entry(label, fn, { focus: () => { if (line) line.textContent = t(text); } })));
}

/** data: { focus: index of the entry that gets the focus } */
export function menu(ctx, { focus = 0 } = {}) {
  const ROUTE = ctx.map().routes[0]?.id, here = ctx.store.get('map') || 'city', there = here === 'city' ? 'ridge' : 'city';
  const line = h('p.line');
  const nav = list([
    ['Play with friends', () => ctx.go('online'), 'Open a room and send the link. Up to eight cars.'],
    [MODES.drift.name, () => ctx.go('conditions', { mode: 'drift', route: ROUTE }), t(MODES.drift.text) + '.'],
    [MODES.time.name, () => ctx.go('conditions', { mode: 'time', route: ROUTE }), t(MODES.time.text) + '.'],
    [MODES.free.name, () => ctx.go('conditions', { mode: 'free' }), t(MODES.free.text) + '.'],
    ['Garage', () => ctx.go('garage'), 'Four cars, paint and rims.'],
    ['Map: ' + MAPS[here], () => { ctx.store.set('map', there); location.search = '?map=' + there; }, t('Switch to {0}. The game loads again.', MAPS[there])],
    ['Settings', () => ctx.go('settings'), 'Graphics, camera, sound and controls.'],
  ], line);
  const el = h('section.screen.s-menu', { 'aria-label': 'Main menu' }, h('div.word', { html: wordmark() }), h('div.foot', {}, nav, line), hints(['ok', 'Select']));
  return { el, first: nav.children[focus], back: () => ctx.go('title') };
}

/** data: { mode, name } name = route or place shown under the title */
export function pause(ctx, { mode = 'free', name = '', online = null } = {}) {
  const invite = async b => { const url = `${location.origin}/?room=${online.room}&map=${ctx.store.get('map') || 'city'}`; try { await navigator.clipboard.writeText(url); b.firstChild.textContent = 'Link copied'; } catch { prompt('Send this link to your friends', url); } };
  const items = online ? [
    ['Resume', () => ctx.emit('resume')], ['Copy invite link', e => invite(e.currentTarget)],
    online.host && !online.racing && ['Start race', () => ctx.emit('race', { mode: 'time' })], online.host && !online.racing && ['Start drift battle', () => ctx.emit('race', { mode: 'drift' })],
    ['Repair and back to the road', () => ctx.emit('reset')], ['Settings', () => ctx.go('settings', { from: 'pause' })], ['Leave room', () => { ctx.emit('quit', { to: 'menu' }); ctx.go('menu'); }],
  ].filter(Boolean) : [
    ['Resume', () => ctx.emit('resume')],
    mode === 'free' ? ['Weather and light', () => ctx.go('conditions', { mode, from: 'pause' })] : ['Restart', () => ctx.send('restart')],
    ['Back to the road', () => ctx.emit('reset')],
    ['Photo mode', () => ctx.emit('photo', { open: true })],
    ['Settings', () => ctx.go('settings', { from: 'pause' })],
    ['To the main menu', () => { ctx.emit('quit', { to: 'menu' }); ctx.go('menu'); }],
  ].filter(Boolean);
  const next = null;
  const el = h('section.screen.s-pause', { 'aria-label': 'Pause' },
    h('header', {}, h('h1', {}, online ? 'Room ' + online.room : 'Pause'), h('p.sub', {}, online ? online.names.join(', ') : name || MODES[mode].name), next && h('p.hint-line', {}, t('Next lantern: {0}', t(next)))), h('div.foot', {}, list(items)), hints(['ok', 'Select'], ['back', 'Resume']));
  return { el, back: () => ctx.emit('resume') };
}
