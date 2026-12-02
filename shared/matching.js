// Directory search and lead routing, version 1.
//
// These are the simple, obviously-correct versions: they scan every profile. They stay in the
// code base as the reference ("oracle") that the fast engine planned in ROADMAP.md is tested
// against, so keep them readable rather than fast.

import { distanceKm, roundKm } from './geo.js';
import { entitlement } from './membership.js';

/** Bayesian average: pulls ratings with few reviews towards the global mean. */
export function ratingScore(pro, priorMean = 4.2, priorWeight = 5) {
  const count = pro.ratingCount ?? 0;
  const sum = pro.ratingSum ?? 0;
  return (sum + priorMean * priorWeight) / (count + priorWeight);
}

/**
 * Directory search: professionals offering `trade` whose base locality is within `radiusKm`
 * of the searched locality. Premium (trial/pro) first, then by rating, then by distance,
 * then by id so the order is stable.
 */
export function searchPros({ pros, localitiesById, trade, center, radiusKm, now }) {
  const results = [];
  for (const pro of pros) {
    if (trade && !pro.trades.includes(trade)) continue;
    const loc = localitiesById.get(pro.localityId);
    if (!loc) continue;
    const km = distanceKm(center, loc);
    if (km > radiusKm) continue;
    const premium = entitlement(pro.membership, now).premium;
    results.push({ pro, km: roundKm(km), exactKm: km, premium, rating: ratingScore(pro) });
  }
  results.sort(
    (a, b) =>
      Number(b.premium) - Number(a.premium) ||
      b.rating - a.rating ||
      a.exactKm - b.exactKm ||
      (a.pro.id < b.pro.id ? -1 : 1),
  );
  return results;
}

/**
 * Chooses which professionals receive a new job request.
 *
 * Eligible: offers one of the requested trades, accepts leads, the job is inside the pro's own
 * service radius, and the pro is below the daily lead cap. A pro named on the request
 * (requested from their profile page) is always included first if eligible.
 * Order: premium first, then distance, then rating. Takes `limit` pros.
 *
 * `leadsToday` maps pro id -> number of leads already received today.
 */
export function routeLead({ pros, localitiesById, request, now, leadsToday, limit = 5 }) {
  const site = localitiesById.get(request.localityId);
  if (!site) return [];
  const eligible = [];
  for (const pro of pros) {
    if (!pro.acceptingLeads) continue;
    if (!pro.trades.some((t) => request.trades.includes(t))) continue;
    const base = localitiesById.get(pro.localityId);
    if (!base) continue;
    const km = distanceKm(base, site);
    if (km > pro.serviceRadiusKm) continue;
    if ((leadsToday.get(pro.id) ?? 0) >= pro.dailyLeadCap) continue;
    eligible.push({ pro, km, premium: entitlement(pro.membership, now).premium, rating: ratingScore(pro) });
  }
  eligible.sort(
    (a, b) =>
      Number(b.pro.slug === request.proSlug) - Number(a.pro.slug === request.proSlug) ||
      Number(b.premium) - Number(a.premium) ||
      a.km - b.km ||
      b.rating - a.rating ||
      (a.pro.id < b.pro.id ? -1 : 1),
  );
  return eligible.slice(0, limit).map((e) => ({ proId: e.pro.id, km: roundKm(e.km), premium: e.premium }));
}
