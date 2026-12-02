// Professional dashboard: leads inbox, profile settings and the (simulated) membership.

import { h, options, showErrors, toast, formatDate } from '../dom.js';
import { api, meta, ApiError } from '../api.js';
import { tradeLabel, optionLabel } from '/shared/trades.js';
import { statusBadge } from './shared.js';

export async function render({ user, rerender }) {
  if (user?.role !== 'pro') return h('section', {}, h('h1', {}, 'Dashboard'), h('p', {}, h('a', { href: '#/signin' }, 'Sign in as a professional'), ' to see your leads.'));
  const [leads, profile, billing, m] = await Promise.all([api.get('/api/me/leads'), api.get('/api/me/profile'), api.get('/api/me/billing'), meta()]);

  return h(
    'section',
    {},
    h('h1', {}, profile.displayName),
    h('h2', {}, `Leads (${leads.filter((l) => l.status === 'pending').length} waiting)`),
    leadsList(leads, m, rerender),
    h('h2', {}, 'Membership'),
    billingPanel(billing, rerender),
    h('h2', {}, 'Profile and lead settings'),
    profileForm(profile, m),
  );
}

function leadsList(leads, m, rerender) {
  if (leads.length === 0) return h('p', { class: 'muted' }, 'No leads yet. Leads arrive when a client posts a job you can do, in your area.');
  const respond = (lead, action) => async () => {
    try {
      await api.post(`/api/me/leads/${lead.id}`, { action });
      toast(action === 'accept' ? 'Lead accepted. The contact details are now visible.' : 'Lead declined.');
      rerender();
    } catch (err) {
      toast(err.message);
    }
  };
  return h(
    'div',
    { class: 'cards' },
    leads.map((lead) => {
      const r = lead.request;
      return h(
        'article',
        { class: 'card stack' },
        h('div', { class: 'row spread' }, h('h3', {}, r.title || r.trades.map(tradeLabel).join(', ')), statusBadge(lead.status)),
        h('div', { class: 'muted small' }, `${r.locality} · ${lead.km} km from you · ${formatDate(lead.createdAt)}`),
        h('div', { class: 'small' }, `${optionLabel(m.propertyTypes, r.propertyType)}, ${optionLabel(m.sizeBands, r.sizeBand)}, ${optionLabel(m.urgency, r.urgency)}${r.budget ? `, budget ${r.budget}` : ''}`),
        r.description ? h('p', {}, r.description) : null,
        r.contact
          ? h('div', { class: 'panel small' }, h('strong', {}, r.contact.name), ` · ${r.contact.phone} · ${r.contact.email}`)
          : null,
        lead.status === 'pending'
          ? h('div', { class: 'row' }, h('button', { class: 'primary', onclick: respond(lead, 'accept') }, 'Accept'), h('button', { onclick: respond(lead, 'decline') }, 'Decline'))
          : null,
      );
    }),
  );
}

function billingPanel({ membership, entitlement }, rerender) {
  const act = (action) => async () => {
    try {
      await api.post('/api/me/billing', { action });
      toast('Membership updated. No payment was taken: payments are simulated.');
      rerender();
    } catch (err) {
      toast(err.message);
    }
  };
  const lines = {
    free: 'Free listing. PRO members are shown first in search and get leads first.',
    trial: `Free trial, ${entitlement.daysLeft} day(s) left (until ${formatDate(entitlement.endsAt)}).`,
    pro: entitlement.cancelAtPeriodEnd ? `PRO until ${formatDate(entitlement.endsAt)}, then free (cancelled).` : `PRO, renews on ${formatDate(entitlement.endsAt)}.`,
  };
  const buttons = [];
  if (entitlement.tier === 'free' && !membership.trialUsed) buttons.push(h('button', { onclick: act('start-trial') }, 'Start 30-day free trial'));
  if (entitlement.tier !== 'pro') buttons.push(h('button', { class: 'primary', onclick: act('subscribe') }, 'Subscribe to PRO (simulated)'));
  if (entitlement.tier === 'pro' && !entitlement.cancelAtPeriodEnd) buttons.push(h('button', { onclick: act('cancel') }, 'Cancel subscription'));
  if (entitlement.tier === 'pro' && entitlement.cancelAtPeriodEnd) buttons.push(h('button', { onclick: act('resume') }, 'Resume subscription'));
  return h('div', { class: 'panel stack' }, h('div', {}, lines[entitlement.tier]), h('div', { class: 'row' }, buttons));
}

function profileForm(profile, m) {
  const form = h(
    'form',
    { class: 'panel stack', novalidate: true },
    h('label', { 'data-field': 'displayName' }, 'Business name', h('input', { name: 'displayName', value: profile.displayName })),
    h(
      'fieldset',
      { 'data-field': 'trades' },
      h('legend', {}, 'Trades (1 to 5)'),
      h('div', { class: 'checks' }, m.trades.map((t) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', name: 'trades', value: t.slug, checked: profile.trades.includes(t.slug) }), t.label))),
    ),
    h('label', { 'data-field': 'bio' }, 'About', h('textarea', { name: 'bio', value: profile.bio })),
    h('label', { 'data-field': 'phone' }, 'Phone', h('input', { name: 'phone', value: profile.phone })),
    h('label', { 'data-field': 'serviceRadiusKm' }, 'I travel up to (km)', h('input', { name: 'serviceRadiusKm', type: 'number', min: 1, max: 200, value: profile.serviceRadiusKm })),
    h('label', { 'data-field': 'dailyLeadCap' }, 'Maximum new leads per day', h('select', { name: 'dailyLeadCap' }, options([0, 1, 3, 5, 10, 20, 50].map((v) => ({ value: String(v), label: String(v) })), String(profile.dailyLeadCap)))),
    h('label', { class: 'inline' }, h('input', { type: 'checkbox', name: 'acceptingLeads', checked: profile.acceptingLeads }), 'I am accepting new leads'),
    h('div', {}, h('button', { class: 'primary', type: 'submit' }, 'Save')),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    try {
      await api.patch('/api/me/profile', {
        displayName: data.get('displayName'),
        trades: data.getAll('trades'),
        bio: data.get('bio'),
        phone: data.get('phone'),
        serviceRadiusKm: Number(data.get('serviceRadiusKm')),
        dailyLeadCap: Number(data.get('dailyLeadCap')),
        acceptingLeads: data.get('acceptingLeads') === 'on',
      });
      showErrors(form, {});
      toast('Profile saved.');
    } catch (err) {
      if (err instanceof ApiError && err.details) showErrors(form, err.details);
      toast(err.message);
    }
  });
  return form;
}
