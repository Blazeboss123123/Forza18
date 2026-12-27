// Garage: paint and rim colours. Every step is applied to the live car at once.
import { h } from '../dom.js';
import { t } from '../lang.js';
import { PAINTS, RIMS } from '../data.js';
import { CARS } from '../../game/cars.js';
import { hints } from '../widgets.js';

export function garage(ctx) {
  const now = ctx.garage(), title = h('h1'), about = h('p.sub'), facts = h('dl.facts'), describe = c => { title.textContent = c.name; about.textContent = c.text; facts.replaceChildren(...c.specs.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))); };
  function shelf(title, all, key) {
    const name = h('b'), line = h('span.line');
    const chips = all.map(c => {
      const el = h('button.chip', { type: 'button', role: 'radio', 'data-f': true, 'data-noh': true, 'data-group': key, 'data-id': c.id, 'aria-label': c.name, style: `--c:${c.srgb};--f:${c.flake || c.srgb}`, onclick: () => pick(c) }, h('i'));
      el._focus = () => pick(c);
      return el;
    });
    function pick(c, first) {
      if (key === 'car') describe(c); name.textContent = t(c.name); line.textContent = t(c.text || '');
      chips.forEach(e => e.setAttribute('aria-checked', e.dataset.id === c.id));
      if (first || now[key] === c.id) return;
      now[key] = c.id;
      ctx.store.set('garage', { ...now });
      ctx.emit('garage', { car: now.car, paint: now.paint, rim: now.rim, changed: key });
    }
    pick(all.find(c => c.id === now[key]) || all[0], true);
    return h('div.shelf', { role: 'radiogroup', 'aria-label': title }, h('p.pick', {}, h('span', {}, title), name, line), h('div.chips', { 'data-n': all.length }, chips));
  }
  const cars = shelf('Car', CARS, 'car'), paint = shelf('Paint', PAINTS, 'paint'), rim = shelf('Rims', RIMS, 'rim'); cars.classList.add('cars'); cars.querySelectorAll('.chip').forEach((e, i) => { e.textContent = CARS[i].name; });
  const el = h('section.screen.s-garage', { 'aria-label': 'Garage' },
    h('header', {}, title, about, facts),
    h('div.shelves', {}, cars, paint, rim), hints(['change', 'Change'], ['back', 'Done']));
  return { el, first: cars.querySelector('[aria-checked=true]'), back: () => ctx.go('menu', { focus: 4 }) };
}
