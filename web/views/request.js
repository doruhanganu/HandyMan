import { h, options, showErrors, toast } from '../dom.js';
import { api, meta, ApiError } from '../api.js';
import { href } from '../router.js';
import { validateJobRequest } from '/shared/validate.js';
import { localityPicker } from './shared.js';

export async function render({ route, user }) {
  const { trades, propertyTypes, sizeBands, urgency } = await meta();
  const { trade = '', locality = '', pro = '' } = route.params;
  const selectedLocality = locality ? await api.get(`/api/localities/${encodeURIComponent(locality)}`).catch(() => null) : null;
  const proInfo = pro ? await api.get(`/api/pros/${encodeURIComponent(pro)}`).catch(() => null) : null;

  const tradeChecks = h(
    'div',
    { class: 'checks' },
    trades.map((t) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', name: 'trades', value: t.slug, checked: t.slug === trade }), t.label)),
  );

  const form = h(
    'form',
    { class: 'panel stack', novalidate: true },
    proInfo ? h('p', {}, `${proInfo.displayName} will get this request first, together with up to 4 other matching professionals.`) : null,
    h('fieldset', { 'data-field': 'trades' }, h('legend', {}, 'Type of work (up to 6)'), tradeChecks),
    localityPicker({ selected: selectedLocality, label: 'Where is the job' }),
    h('label', { 'data-field': 'propertyType' }, 'Property', h('select', { name: 'propertyType' }, options(propertyTypes, '', 'Choose'))),
    h('label', { 'data-field': 'sizeBand' }, 'Approximate size', h('select', { name: 'sizeBand' }, options(sizeBands, '', 'Choose'))),
    h('label', { 'data-field': 'urgency' }, 'When', h('select', { name: 'urgency' }, options(urgency, 'flexible'))),
    h('label', {}, 'Short title (optional)', h('input', { name: 'title', maxlength: 120 })),
    h('label', {}, 'Describe the job (optional)', h('textarea', { name: 'description', maxlength: 2000 })),
    h('label', {}, 'Budget (optional)', h('input', { name: 'budget', maxlength: 60 })),
    h('label', { 'data-field': 'name' }, 'Your name', h('input', { name: 'name', value: user?.role === 'client' ? user.name : '' })),
    h('label', { 'data-field': 'email' }, 'Email', h('input', { name: 'email', type: 'email', placeholder: 'you@example.com' })),
    h('label', { 'data-field': 'phone' }, 'Phone', h('input', { name: 'phone', type: 'tel', placeholder: '+1 555-0100' })),
    h('label', { class: 'hidden-field', 'aria-hidden': 'true' }, 'Company', h('input', { name: 'company', tabindex: '-1', autocomplete: 'off' })),
    h('label', { class: 'inline', 'data-field': 'consent' }, h('input', { type: 'checkbox', name: 'consent' }), 'Matching professionals may contact me about this job.'),
    h('div', {}, h('button', { class: 'primary', type: 'submit' }, 'Send request')),
  );

  const result = h('div');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const body = {
      trades: data.getAll('trades'),
      localityId: data.get('localityId'),
      propertyType: data.get('propertyType'),
      sizeBand: data.get('sizeBand'),
      urgency: data.get('urgency'),
      title: data.get('title'),
      description: data.get('description'),
      budget: data.get('budget'),
      name: data.get('name'),
      email: data.get('email'),
      phone: data.get('phone'),
      company: data.get('company'),
      consent: data.get('consent') === 'on',
      proSlug: pro || null,
    };
    const check = validateJobRequest(body);
    showErrors(form, check.errors);
    if (!check.ok) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const res = await api.post('/api/job-requests', body);
      form.remove();
      result.replaceChildren(
        h(
          'div',
          { class: 'panel stack' },
          h('h2', {}, 'Request sent'),
          res.sentTo
            ? h('p', {}, `${res.sentTo} matching professional${res.sentTo === 1 ? '' : 's'} got your request. You will hear from the ones who accept it.`)
            : h('p', {}, 'Nobody near this place offers this work right now. Your request is saved and stays open.'),
          user?.role === 'client' ? h('a', { href: '#/my-requests' }, 'See my requests') : h('a', { href: href('/') }, 'Back to the start page'),
        ),
      );
      toast('Request sent.');
    } catch (err) {
      if (err instanceof ApiError && err.details) showErrors(form, err.details);
      toast(err.message);
      button.disabled = false;
    }
  });

  return h('section', {}, h('h1', {}, 'Request a quote'), form, result);
}
