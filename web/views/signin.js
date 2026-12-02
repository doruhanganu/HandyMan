// Demo sign-in: pick one of the invented accounts. There are no passwords in this local demo.

import { h, toast } from '../dom.js';
import { api } from '../api.js';
import { go } from '../router.js';
import { tradeLabel } from '/shared/trades.js';

export async function render({ refreshSession }) {
  const { clients, pros } = await api.get('/api/demo-accounts');
  const signIn = (account) => async () => {
    await api.post('/api/session', { userId: account.id });
    await refreshSession();
    toast(`Signed in as ${account.name}.`);
    go(account.role === 'pro' ? '/dashboard' : '/my-requests');
  };
  const button = (account, extra) =>
    h('button', { class: 'card', onclick: signIn(account) }, h('strong', {}, account.name), extra ? h('div', { class: 'muted small' }, extra) : null);

  return h(
    'section',
    {},
    h('h1', {}, 'Sign in'),
    h('p', { class: 'muted' }, 'This is a local demo with invented accounts. Choose one to continue.'),
    h('h2', {}, 'Clients'),
    h('div', { class: 'grid' }, clients.map((c) => button(c))),
    h('h2', {}, 'Professionals'),
    h('div', { class: 'grid' }, pros.map((p) => button(p, p.trades.map(tradeLabel).join(', ')))),
  );
}
