// End-to-end tests of the HTTP API against a real server on a random local port.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { generateDemo, seedStore } from '../server/seed.js';
import { createApp } from '../server/app.js';

let server;
let base;
let now = new Date('2026-12-01T09:00:00Z');
const store = openStore(null);
seedStore(store, generateDemo({ seed: 11, regions: 2, localitiesPerRegion: 10, pros: 120, now }));

before(async () => {
  server = createApp({ store, clock: () => now }).server();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function call(method, path, body, cookie) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null), cookie: res.headers.get('set-cookie')?.split(';')[0], headers: res.headers };
}

async function signIn(userId) {
  const r = await call('POST', '/api/session', { userId });
  assert.equal(r.status, 200);
  return r.cookie;
}

test('static files are served with a strict CSP, and nothing outside the public folders', async () => {
  const index = await fetch(base + '/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(base + '/shared/trades.js')).status, 200);
  assert.equal((await fetch(base + '/%2e%2e/package.json')).status, 404);
  assert.equal((await fetch(base + '/../server/store.js')).status, 404);
});

test('search returns professionals near a locality', async () => {
  const loc = store.all('localities')[0];
  const r = await call('GET', `/api/pros?locality=${loc.id}&radius=100`);
  assert.equal(r.status, 200);
  assert.ok(r.data.total > 0);
  assert.equal(r.data.items[0].km !== undefined, true);
  assert.equal((await call('GET', '/api/pros?locality=nope')).status, 400);
  assert.equal((await call('GET', `/api/pros?locality=${loc.id}&trade=astronaut`)).status, 400);
});

test('a job request is routed, accepted, and the contact is revealed only after accepting', async () => {
  const pro = store.all('pros').find((p) => p.acceptingLeads && p.dailyLeadCap > 0);
  const client = await signIn('usr_client_01');
  const created = await call(
    'POST',
    '/api/job-requests',
    {
      trades: [pro.trades[0]],
      localityId: pro.localityId,
      propertyType: 'house',
      sizeBand: '51-100',
      urgency: 'week',
      name: 'Jamie Client',
      email: 'jamie@example.com',
      phone: '+1 555-0142',
      consent: true,
      proSlug: pro.slug,
    },
    client,
  );
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.ok(created.data.sentTo >= 1);

  const proCookie = await signIn(pro.userId);
  const leads = (await call('GET', '/api/me/leads', null, proCookie)).data;
  const lead = leads.find((l) => l.requestId === created.data.id);
  assert.ok(lead, 'the named pro got the lead');
  assert.equal(lead.request.contact, null);

  const accepted = await call('POST', `/api/me/leads/${lead.id}`, { action: 'accept' }, proCookie);
  assert.equal(accepted.status, 200);
  const after = (await call('GET', '/api/me/leads', null, proCookie)).data.find((l) => l.id === lead.id);
  assert.equal(after.request.contact.phone, '+1 555-0142');
  assert.equal((await call('POST', `/api/me/leads/${lead.id}`, { action: 'decline' }, proCookie)).status, 409);

  const mine = (await call('GET', '/api/me/requests', null, client)).data;
  const req = mine.find((r) => r.id === created.data.id);
  assert.equal(req.status, 'matched');
  assert.equal(req.accepted[0].slug, pro.slug);
});

test('invalid requests get field errors', async () => {
  const r = await call('POST', '/api/job-requests', { trades: [], consent: false });
  assert.equal(r.status, 422);
  assert.ok(r.data.details.trades && r.data.details.email && r.data.details.consent);
});

test('pro-only endpoints refuse clients and anonymous users', async () => {
  assert.equal((await call('GET', '/api/me/leads')).status, 403);
  const client = await signIn('usr_client_02');
  assert.equal((await call('GET', '/api/me/leads', null, client)).status, 403);
});

test('a pro cannot answer another pro\'s lead', async () => {
  const lead = store.all('leads')[0];
  const other = store.all('pros').find((p) => p.id !== lead.proId);
  const cookie = await signIn(other.userId);
  assert.equal((await call('POST', `/api/me/leads/${lead.id}`, { action: 'accept' }, cookie)).status, 404);
});

test('simulated billing follows the membership rules', async () => {
  const pro = store.all('pros').find((p) => p.membership.plan === 'free' && !p.membership.trialUsed);
  const cookie = await signIn(pro.userId);
  let r = await call('POST', '/api/me/billing', { action: 'start-trial' }, cookie);
  assert.equal(r.data.entitlement.tier, 'trial');
  r = await call('POST', '/api/me/billing', { action: 'start-trial' }, cookie);
  assert.equal(r.status, 409);
  now = new Date(now.getTime() + 31 * 86_400_000);
  r = await call('GET', '/api/me/billing', null, cookie);
  assert.equal(r.data.entitlement.tier, 'free');
});

test('profile updates are validated', async () => {
  const pro = store.all('pros')[5];
  const cookie = await signIn(pro.userId);
  assert.equal((await call('PATCH', '/api/me/profile', { serviceRadiusKm: 999 }, cookie)).status, 422);
  const ok = await call('PATCH', '/api/me/profile', { serviceRadiusKm: 30, acceptingLeads: false }, cookie);
  assert.equal(ok.data.serviceRadiusKm, 30);
  assert.equal(store.get('pros', pro.id).acceptingLeads, false);
});

test('bodies must be JSON and not too large', async () => {
  const res = await fetch(base + '/api/job-requests', { method: 'POST', body: 'x', headers: { 'Content-Type': 'text/plain' } });
  assert.equal(res.status, 415);
  const big = await call('POST', '/api/job-requests', { description: 'x'.repeat(70_000) });
  assert.equal(big.status, 413);
});
