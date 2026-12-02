// Demo data generator. Everything is invented: region and locality names are built from
// syllables, businesses get made-up names, emails use the .example domain and phone numbers
// use the 555-01xx range reserved for fiction. Same seed, same data.

import { seededRandom, pick, intBetween, sample } from '../shared/random.js';
import { TRADES } from '../shared/trades.js';
import { uniqueSlug } from '../shared/text.js';
import { freeMembership, TRIAL_DAYS, PERIOD_DAYS } from '../shared/membership.js';

const SYL_A = ['Al', 'Bran', 'Cor', 'Dal', 'El', 'Fen', 'Gar', 'Hol', 'Ivo', 'Kel', 'Lor', 'Mar', 'Nor', 'Os', 'Pel', 'Ros', 'Sel', 'Tor', 'Val', 'Wes'];
const SYL_B = ['a', 'e', 'i', 'o', 'u', 'ar', 'en', 'ir', 'on', 'ul'];
const SYL_C = ['by', 'dale', 'field', 'ford', 'ham', 'holm', 'mere', 'mont', 'stead', 'ton', 'vale', 'wick'];
const BIZ_A = ['Bright', 'Solid', 'True', 'Swift', 'North', 'Oak', 'Blue', 'Clear', 'Prime', 'Steady', 'Red', 'Green'];
const BIZ_B = ['line', 'stone', 'craft', 'works', 'point', 'field', 'side', 'way', 'hand', 'build'];
const FIRST = ['Alex', 'Sam', 'Robin', 'Jordan', 'Casey', 'Morgan', 'Taylor', 'Jamie', 'Riley', 'Avery', 'Quinn', 'Drew'];
const LAST = ['Marsh', 'Holt', 'Reed', 'Lane', 'Frost', 'Hale', 'Brook', 'Pike', 'Wells', 'Croft', 'Vane', 'Stone'];

const DAY = 86_400_000;

function placeName(rand) {
  return pick(rand, SYL_A) + pick(rand, SYL_B) + pick(rand, SYL_C);
}

function phone(n) {
  return `+1 555-01${String(n % 100).padStart(2, '0')}`;
}

/**
 * Returns { localities, users, pros } as plain documents.
 * counts: regions (default 8), localitiesPerRegion (default 30), pros (default 400).
 */
export function generateDemo({ seed = 42, regions = 8, localitiesPerRegion = 30, pros: proCount = 400, now = new Date('2026-12-01T09:00:00Z') } = {}) {
  const rand = seededRandom(seed);
  const t = +now;
  const created = new Date(t - 400 * DAY).toISOString();

  const localities = [];
  const takenLoc = new Set();
  for (let r = 0; r < regions; r++) {
    const region = `${placeName(rand)} County`;
    // Region centres spread over a made-up area roughly 500 x 400 km.
    const cLat = 44.2 + rand() * 3.6;
    const cLon = 21.5 + rand() * 6.5;
    for (let i = 0; i < localitiesPerRegion; i++) {
      let name = placeName(rand);
      while (takenLoc.has(`${region}/${name}`)) name = placeName(rand);
      takenLoc.add(`${region}/${name}`);
      localities.push({
        id: `loc_${String(localities.length + 1).padStart(4, '0')}`,
        name,
        region,
        lat: +(cLat + (rand() - 0.5) * 0.9).toFixed(5),
        lon: +(cLon + (rand() - 0.5) * 1.2).toFixed(5),
        population: Math.round(500 + rand() ** 3 * 200000),
      });
    }
  }
  // Bigger places get more professionals.
  const weighted = [];
  for (const loc of localities) {
    const w = Math.max(1, Math.round(Math.log10(loc.population) - 2));
    for (let i = 0; i < w; i++) weighted.push(loc);
  }

  const users = [];
  const pros = [];
  const slugs = new Set();
  for (let i = 0; i < proCount; i++) {
    const n = i + 1;
    const owner = `${pick(rand, FIRST)} ${pick(rand, LAST)}`;
    const trades = sample(rand, TRADES.filter((x) => x.slug !== 'other'), intBetween(rand, 1, 3)).map((x) => x.slug);
    const loc = pick(rand, weighted);
    const displayName = rand() < 0.5 ? `${pick(rand, BIZ_A)}${pick(rand, BIZ_B)} ${TRADES.find((x) => x.slug === trades[0]).label.split(' ')[0]}` : owner;
    const slug = uniqueSlug(displayName, slugs);
    slugs.add(slug);
    const userId = `usr_pro_${String(n).padStart(4, '0')}`;
    users.push({ id: userId, role: 'pro', name: owner, email: `pro${n}@handyman.example`, createdAt: created });

    const membership = freeMembership();
    const roll = rand();
    if (roll < 0.12) {
      Object.assign(membership, { plan: 'pro', trialUsed: true, renewsAt: new Date(t + intBetween(rand, 1, PERIOD_DAYS) * DAY).toISOString() });
    } else if (roll < 0.2) {
      Object.assign(membership, { plan: 'trial', trialUsed: true, trialEndsAt: new Date(t + intBetween(rand, 1, TRIAL_DAYS) * DAY).toISOString() });
    }
    const ratingCount = rand() < 0.25 ? 0 : intBetween(rand, 1, 60);
    const avg = 3.2 + rand() * 1.8;
    pros.push({
      id: `pro_${String(n).padStart(4, '0')}`,
      slug,
      userId,
      displayName,
      trades,
      localityId: loc.id,
      serviceRadiusKm: pick(rand, [10, 15, 25, 25, 40, 60]),
      bio: `${owner} has worked as a ${TRADES.find((x) => x.slug === trades[0]).label.toLowerCase()} for ${intBetween(rand, 2, 30)} years. Free quotes, clean work, tidy site.`,
      phone: phone(n),
      ratingSum: Math.round(avg * ratingCount * 10) / 10,
      ratingCount,
      membership,
      acceptingLeads: rand() > 0.08,
      dailyLeadCap: pick(rand, [3, 5, 5, 10, 20]),
      createdAt: created,
    });
  }

  const clients = [
    ['usr_client_01', 'Jamie Client'],
    ['usr_client_02', 'Robin Client'],
    ['usr_client_03', 'Casey Client'],
  ];
  for (const [id, name] of clients) {
    users.push({ id, role: 'client', name, email: `${id.slice(4)}@handyman.example`, createdAt: created });
  }

  return { localities, users, pros };
}

/** Writes generated data into an empty store in one transaction. */
export function seedStore(store, data) {
  store.transaction((tx) => {
    for (const doc of data.localities) tx.put('localities', doc);
    for (const doc of data.users) tx.put('users', doc);
    for (const doc of data.pros) tx.put('pros', doc);
  });
}
