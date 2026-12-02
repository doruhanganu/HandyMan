import { h } from '../dom.js';
import { api } from '../api.js';
import { href } from '../router.js';
import { tradeLabel } from '/shared/trades.js';
import { proCard } from './shared.js';

export async function render({ route }) {
  const { trade = '', locality = '', radius = '25' } = route.params;
  const page = Math.max(1, Number(route.params.page) || 1);
  const qs = new URLSearchParams({ trade, locality, radius, page: String(page) });
  const data = await api.get(`/api/pros?${qs}`);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const link = (p) => href('/search', { trade, locality, radius, page: p });

  return h(
    'section',
    {},
    h('h1', {}, `${trade ? tradeLabel(trade) : 'Professionals'} near ${data.center.name}`),
    h('p', { class: 'muted' }, `${data.total} found within ${data.radiusKm} km of ${data.center.name}, ${data.center.region}. PRO members are shown first.`),
    data.items.length
      ? h('div', { class: 'cards' }, data.items.map(proCard))
      : h(
          'div',
          { class: 'panel' },
          h('p', {}, 'Nobody matches this search yet.'),
          h('a', { class: 'button primary', href: href('/request', { trade, locality }) }, 'Post the job anyway'),
        ),
    pages > 1
      ? h(
          'div',
          { class: 'pager' },
          page > 1 ? h('a', { class: 'button', href: link(page - 1) }, 'Previous') : null,
          h('span', { class: 'muted' }, `Page ${page} of ${pages}`),
          page < pages ? h('a', { class: 'button', href: link(page + 1) }, 'Next') : null,
        )
      : null,
  );
}
