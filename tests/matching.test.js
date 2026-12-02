import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchPros, routeLead, ratingScore } from '../shared/matching.js';
import { generateDemo } from '../server/seed.js';
import { distanceKm } from '../shared/geo.js';
import { freeMembership } from '../shared/membership.js';

const NOW = new Date('2026-12-01T09:00:00Z');
const data = generateDemo({ seed: 5, regions: 3, localitiesPerRegion: 20, pros: 300, now: NOW });
const byId = new Map(data.localities.map((l) => [l.id, l]));

test('generateDemo is deterministic and uses invented contact data', () => {
  const again = generateDemo({ seed: 5, regions: 3, localitiesPerRegion: 20, pros: 300, now: NOW });
  assert.deepEqual(again, data);
  for (const u of data.users) assert.match(u.email, /@handyman\.example$/);
  for (const p of data.pros) assert.match(p.phone, /^\+1 555-01\d\d$/);
  assert.equal(new Set(data.pros.map((p) => p.slug)).size, data.pros.length);
});

test('ratingScore pulls small samples towards the prior', () => {
  assert.equal(ratingScore({ ratingSum: 0, ratingCount: 0 }), 4.2);
  assert.ok(ratingScore({ ratingSum: 5, ratingCount: 1 }) < ratingScore({ ratingSum: 490, ratingCount: 100 }));
});

test('searchPros returns exactly the pros within the radius, premium first', () => {
  const center = data.localities[0];
  const results = searchPros({ pros: data.pros, localitiesById: byId, trade: 'plumber', center, radiusKm: 40, now: NOW });
  const expected = data.pros.filter((p) => p.trades.includes('plumber') && distanceKm(center, byId.get(p.localityId)) <= 40);
  assert.deepEqual(new Set(results.map((r) => r.pro.id)), new Set(expected.map((p) => p.id)));
  const firstFree = results.findIndex((r) => !r.premium);
  if (firstFree > -1) assert.ok(results.slice(firstFree).every((r) => !r.premium));
});

test('routeLead respects trade, service radius, accepting flag and daily cap', () => {
  const request = { trades: ['electrician'], localityId: data.localities[3].id, proSlug: null };
  const site = byId.get(request.localityId);
  const leadsToday = new Map();
  const picks = routeLead({ pros: data.pros, localitiesById: byId, request, now: NOW, leadsToday, limit: 5 });
  assert.ok(picks.length <= 5);
  for (const pick of picks) {
    const pro = data.pros.find((p) => p.id === pick.proId);
    assert.ok(pro.acceptingLeads);
    assert.ok(pro.trades.includes('electrician'));
    assert.ok(distanceKm(byId.get(pro.localityId), site) <= pro.serviceRadiusKm);
  }
  // A pro at their cap is skipped.
  if (picks.length) {
    const capped = data.pros.find((p) => p.id === picks[0].proId);
    leadsToday.set(capped.id, capped.dailyLeadCap);
    const again = routeLead({ pros: data.pros, localitiesById: byId, request, now: NOW, leadsToday, limit: 5 });
    assert.ok(!again.some((p) => p.proId === capped.id));
  }
});

test('routeLead puts the requested pro first when eligible', () => {
  const pro = { ...data.pros[0], acceptingLeads: true, dailyLeadCap: 5, serviceRadiusKm: 50, membership: freeMembership() };
  const pros = [pro, ...data.pros.slice(1)];
  const request = { trades: [pro.trades[0]], localityId: pro.localityId, proSlug: pro.slug };
  const picks = routeLead({ pros, localitiesById: byId, request, now: NOW, leadsToday: new Map() });
  assert.equal(picks[0].proId, pro.id);
});
