import { h } from '../dom.js';
import { api } from '../api.js';
import { href } from '../router.js';
import { tradeLabel } from '/shared/trades.js';

export async function render({ route }) {
  const pro = await api.get(`/api/pros/${encodeURIComponent(route.parts[1] ?? '')}`);
  return h(
    'section',
    {},
    h('div', { class: 'row spread' }, h('h1', {}, pro.displayName), pro.premium ? h('span', { class: 'badge pro' }, 'PRO') : null),
    h(
      'div',
      { class: 'panel stack' },
      h('div', {}, pro.trades.map(tradeLabel).join(' · ')),
      h('div', { class: 'muted' }, pro.locality ? `Based in ${pro.locality.name}, ${pro.locality.region} · works up to ${pro.serviceRadiusKm} km away` : ''),
      h('div', {}, pro.rating ? `★ ${pro.rating} from ${pro.ratingCount} reviews` : 'No reviews yet'),
      h('p', {}, pro.bio),
      h('div', { class: 'muted small' }, `Phone: ${pro.phone}`),
      h('div', {}, h('a', { class: 'button primary', href: href('/request', { trade: pro.trades[0], pro: pro.slug, locality: pro.locality?.id }) }, 'Request a quote')),
    ),
  );
}
