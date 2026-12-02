import { h, formatDate } from '../dom.js';
import { api } from '../api.js';
import { href } from '../router.js';
import { tradeLabel } from '/shared/trades.js';
import { statusBadge } from './shared.js';

export async function render({ user }) {
  if (user?.role !== 'client') return h('section', {}, h('h1', {}, 'My requests'), h('p', {}, h('a', { href: '#/signin' }, 'Sign in as a client'), ' to see your requests.'));
  const items = await api.get('/api/me/requests');
  return h(
    'section',
    {},
    h('div', { class: 'row spread' }, h('h1', {}, 'My requests'), h('a', { class: 'button primary', href: href('/request') }, 'New request')),
    items.length === 0
      ? h('p', { class: 'muted' }, 'No requests yet.')
      : h(
          'div',
          { class: 'cards' },
          items.map((r) =>
            h(
              'article',
              { class: 'card stack' },
              h('div', { class: 'row spread' }, h('h3', {}, r.title || r.trades.map(tradeLabel).join(', ')), statusBadge(r.status)),
              h('div', { class: 'muted small' }, `${r.locality} · ${formatDate(r.createdAt)} · sent to ${r.sentTo}`),
              r.accepted.length
                ? h('div', {}, h('strong', {}, 'Accepted by: '), r.accepted.map((p, i) => [i ? ', ' : '', h('a', { href: `#/pro/${p.slug}` }, p.displayName), ` (${p.phone})`]))
                : h('div', { class: 'muted small' }, 'Nobody has accepted yet.'),
            ),
          ),
        ),
  );
}
