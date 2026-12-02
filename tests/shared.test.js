import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, boundingBox, inBox } from '../shared/geo.js';
import { foldText, slugify, uniqueSlug } from '../shared/text.js';
import { seededRandom, sample } from '../shared/random.js';
import { validateJobRequest, validateProfilePatch } from '../shared/validate.js';

test('distanceKm: known distance and symmetry', () => {
  const a = { lat: 0, lon: 0 };
  const b = { lat: 0, lon: 1 };
  assert.ok(Math.abs(distanceKm(a, b) - 111.19) < 0.1);
  assert.equal(distanceKm(a, b), distanceKm(b, a));
  assert.equal(distanceKm(a, a), 0);
});

test('boundingBox always contains every point inside the radius', () => {
  const rand = seededRandom(7);
  for (let i = 0; i < 2000; i++) {
    const c = { lat: 40 + rand() * 10, lon: 20 + rand() * 10 };
    const p = { lat: c.lat + (rand() - 0.5), lon: c.lon + (rand() - 0.5) };
    const r = 5 + rand() * 60;
    if (distanceKm(c, p) <= r) assert.ok(inBox(p, boundingBox(c, r)), `point ${i} inside radius but outside box`);
  }
});

test('text helpers', () => {
  assert.equal(foldText('  Șură   Mare '), 'sura mare');
  assert.equal(slugify('Brightline Electric & Co.'), 'brightline-electric-and-co');
  assert.equal(uniqueSlug('Oak Works', new Set(['oak-works', 'oak-works-2'])), 'oak-works-3');
});

test('seeded random is deterministic', () => {
  const a = seededRandom(1);
  const b = seededRandom(1);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
  assert.deepEqual(sample(seededRandom(3), [1, 2, 3, 4, 5], 3), sample(seededRandom(3), [1, 2, 3, 4, 5], 3));
});

const goodRequest = {
  trades: ['plumber'],
  localityId: 'loc_0001',
  propertyType: 'apartment',
  sizeBand: '31-50',
  urgency: 'week',
  name: 'Test Person',
  email: 'Person@Example.com',
  phone: '+1 555-0100',
  consent: true,
};

test('validateJobRequest accepts a good request and normalises it', () => {
  const r = validateJobRequest(goodRequest);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.value.email, 'person@example.com');
});

test('validateJobRequest reports each bad field', () => {
  const r = validateJobRequest({ ...goodRequest, trades: [], email: 'nope', phone: '12', consent: false, propertyType: 'castle' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['consent', 'email', 'phone', 'propertyType', 'trades']);
  assert.equal(validateJobRequest({ ...goodRequest, trades: ['plumber', 'nonsense'] }).errors.trades, 'Unknown type of work.');
  assert.ok(validateJobRequest({ ...goodRequest, company: 'bot' }).errors.company);
  assert.ok(validateJobRequest(null).errors.trades);
});

test('validateProfilePatch checks only the fields it gets', () => {
  assert.equal(validateProfilePatch({ bio: 'x' }).ok, true);
  const r = validateProfilePatch({ serviceRadiusKm: 0, dailyLeadCap: 2.5, trades: [] });
  assert.deepEqual(Object.keys(r.errors).sort(), ['dailyLeadCap', 'serviceRadiusKm', 'trades']);
});
