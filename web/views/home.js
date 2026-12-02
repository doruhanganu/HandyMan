import { h, options } from '../dom.js';
import { meta } from '../api.js';
import { go, href } from '../router.js';
import { localityPicker } from './shared.js';

export async function render() {
  const { trades } = await meta();
  const picker = localityPicker({ label: 'Where' });
  const form = h(
    'form',
    {
      class: 'panel search-bar',
      onsubmit: (e) => {
        e.preventDefault();
        const data = new FormData(form);
        if (!data.get('localityId')) {
          picker.querySelector('input[type="text"]').focus();
          return;
        }
        go('/search', { trade: data.get('trade'), locality: data.get('localityId'), radius: data.get('radius') });
      },
    },
    h('label', {}, 'What do you need', h('select', { name: 'trade' }, options(trades.map((t) => ({ value: t.slug, label: t.label })), '', 'Any trade'))),
    picker,
    h('label', {}, 'Within', h('select', { name: 'radius' }, options([10, 25, 50, 100].map((v) => ({ value: String(v), label: `${v} km` })), '25'))),
    h('button', { class: 'primary', type: 'submit' }, 'Search'),
  );

  return h(
    'section',
    {},
    h('h1', {}, 'Find a local professional'),
    h('p', { class: 'muted' }, 'Search the directory, or describe the job once and up to 5 matching professionals get it.'),
    form,
    h('h2', {}, 'Popular trades'),
    h(
      'div',
      { class: 'grid' },
      trades.map((t) => h('a', { class: 'card', href: href('/request', { trade: t.slug }) }, t.label)),
    ),
  );
}
