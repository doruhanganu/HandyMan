// Pieces used by several views.

import { h } from '../dom.js';
import { api } from '../api.js';
import { href } from '../router.js';
import { tradeLabel } from '/shared/trades.js';

/**
 * Locality picker: a text input with suggestions from the server. The chosen id is kept in a
 * hidden input named `name`.
 */
export function localityPicker({ name = 'localityId', selected = null, label = 'Locality' }) {
  const hidden = h('input', { type: 'hidden', name, value: selected?.id ?? '' });
  const listId = `loc-list-${Math.random().toString(36).slice(2, 8)}`;
  const list = h('datalist', { id: listId });
  const byLabel = new Map();
  const input = h('input', {
    type: 'text',
    list: listId,
    autocomplete: 'off',
    placeholder: 'Start typing a place name',
    value: selected ? `${selected.name}, ${selected.region}` : '',
  });
  let timer;
  input.addEventListener('input', () => {
    const exact = byLabel.get(input.value);
    hidden.value = exact ?? '';
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const items = await api.get(`/api/localities?q=${encodeURIComponent(input.value)}`);
      list.replaceChildren(
        ...items.map((l) => {
          const text = `${l.name}, ${l.region}`;
          byLabel.set(text, l.id);
          return h('option', { value: text });
        }),
      );
      const match = byLabel.get(input.value);
      if (match) hidden.value = match;
    }, 150);
  });
  return h('label', { 'data-field': name }, label, input, list, hidden);
}

export function proCard(pro) {
  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'row spread' },
      h('h3', {}, h('a', { href: `#/pro/${pro.slug}` }, pro.displayName)),
      pro.premium ? h('span', { class: 'badge pro' }, 'PRO') : null,
    ),
    h('div', { class: 'muted small' }, pro.trades.map(tradeLabel).join(' · ')),
    h(
      'div',
      { class: 'row small' },
      h('span', {}, pro.locality ? `${pro.locality.name}, ${pro.locality.region}` : ''),
      pro.km !== undefined ? h('span', { class: 'muted' }, `${pro.km} km away`) : null,
      h('span', {}, pro.rating ? `★ ${pro.rating} (${pro.ratingCount})` : 'No reviews yet'),
    ),
    h('div', { class: 'row' }, h('a', { class: 'button', href: href('/request', { trade: pro.trades[0], pro: pro.slug, locality: pro.locality?.id }) }, 'Request a quote')),
  );
}

export function statusBadge(status) {
  return h('span', { class: `badge ${status}` }, status);
}
