// App shell: navigation, session, routing to views.

import { h, clear, toast } from './dom.js';
import { api } from './api.js';
import { parseHash, href, go } from './router.js';

const VIEWS = {
  '': () => import('./views/home.js'),
  search: () => import('./views/search.js'),
  pro: () => import('./views/pro.js'),
  request: () => import('./views/request.js'),
  signin: () => import('./views/signin.js'),
  dashboard: () => import('./views/dashboard.js'),
  'my-requests': () => import('./views/myRequests.js'),
};

const state = { user: null };

async function refreshSession() {
  state.user = (await api.get('/api/session')).user;
  renderNav();
}

function renderNav() {
  const nav = clear(document.getElementById('nav'));
  nav.append(h('a', { href: '#/' }, 'Find a professional'), h('a', { href: href('/request') }, 'Request a quote'));
  if (!state.user) {
    nav.append(h('a', { href: '#/signin' }, 'Sign in'));
    return;
  }
  if (state.user.role === 'pro') nav.append(h('a', { href: '#/dashboard' }, 'My dashboard'));
  if (state.user.role === 'client') nav.append(h('a', { href: '#/my-requests' }, 'My requests'));
  nav.append(
    h('span', { class: 'muted small' }, state.user.name),
    h('button', {
      class: 'link-button',
      onclick: async () => {
        await api.del('/api/session');
        await refreshSession();
        toast('Signed out.');
        go('/');
      },
    }, 'Sign out'),
  );
}

let renderToken = 0;
async function render() {
  const token = ++renderToken;
  const route = parseHash(location.hash);
  const load = VIEWS[route.parts[0] ?? ''];
  const main = document.getElementById('view');
  if (!load) {
    clear(main).append(h('h1', {}, 'Page not found'), h('a', { href: '#/' }, 'Back to the start page'));
    return;
  }
  try {
    const mod = await load();
    const node = await mod.render({ route, user: state.user, refreshSession, rerender: render });
    if (token !== renderToken) return; // a newer navigation started meanwhile
    clear(main).append(node);
    main.focus();
  } catch (err) {
    if (token !== renderToken) return;
    clear(main).append(h('h1', {}, 'Something went wrong'), h('p', { class: 'error' }, err.message));
  }
}

window.addEventListener('hashchange', render);
await refreshSession();
await render();
