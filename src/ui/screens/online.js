// Rooms: open one or join one with four letters.
import { h } from '../dom.js';
import { MAPS } from '../data.js';
import { entry, hints } from '../widgets.js';

/** data: { error } */
export function online(ctx, { error = '' } = {}) {
  const note = h('p.note', { role: 'status' }, error), field = (label, props) => { const i = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', 'data-f': true, 'data-noh': true, 'aria-label': label, ...props }); return [h('label.field', {}, h('span', {}, label), i), i]; };
  const [nameRow, name] = field('Your name', { maxlength: 14, placeholder: 'Driver' }), [codeRow, code] = field('Room code', { maxlength: 4, placeholder: 'ABCD', class: 'code' }); name.value = ctx.store.get('name') || ''; name.addEventListener('change', () => ctx.store.set('name', name.value.trim())); code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  let busy = false; const go = room => { if (busy) return; if (room !== undefined && room.length !== 4) { note.textContent = 'A room code has four letters.'; code.focus(); return; } busy = true; ctx.store.set('name', name.value.trim()); note.textContent = 'Connecting. A sleeping server needs up to a minute.'; ctx.emit('join', { room, fail: text => { busy = false; note.textContent = text; } }); };
  const create = entry('Open a room', () => go()), join = entry('Join', () => go(code.value)); name._enter = () => create.focus(); code._enter = () => go(code.value);
  const el = h('section.screen.s-online', { 'aria-label': 'Play with friends' }, h('header', {}, h('h1', {}, 'Play with friends'), h('p.sub', {}, 'New rooms open in ' + MAPS[ctx.store.get('map') || 'city'] + '. Pick your car in the garage first.')), h('div.form', {}, nameRow, create, h('div.or', {}, codeRow, join), note), hints(['ok', 'Select'], ['back', 'Back']));
  return { el, first: name.value ? create : name, back: () => { if (!busy) ctx.go('menu', { focus: 0 }); } };
}
