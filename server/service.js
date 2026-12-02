// Business logic on top of the store. HTTP handlers in app.js stay thin and call these.

import { randomUUID } from 'node:crypto';
import { searchPros, routeLead, ratingScore } from '../shared/matching.js';
import { entitlement, applyBillingAction, MembershipError } from '../shared/membership.js';
import { validateJobRequest, validateProfilePatch } from '../shared/validate.js';
import { isTrade } from '../shared/trades.js';
import { foldText } from '../shared/text.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function newId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

const sameUtcDay = (a, b) => a.slice(0, 10) === b.slice(0, 10);

export function createService(store, clock = () => new Date()) {
  const localitiesById = () => new Map(store.all('localities').map((l) => [l.id, l]));

  function publicPro(pro, extra = {}) {
    const ent = entitlement(pro.membership, clock());
    const loc = store.get('localities', pro.localityId);
    return {
      id: pro.id,
      slug: pro.slug,
      displayName: pro.displayName,
      trades: pro.trades,
      locality: loc ? { id: loc.id, name: loc.name, region: loc.region } : null,
      serviceRadiusKm: pro.serviceRadiusKm,
      bio: pro.bio,
      phone: pro.phone,
      rating: pro.ratingCount ? Math.round((pro.ratingSum / pro.ratingCount) * 10) / 10 : null,
      ratingCount: pro.ratingCount,
      score: Math.round(ratingScore(pro) * 100) / 100,
      premium: ent.premium,
      ...extra,
    };
  }

  function requirePro(user) {
    if (!user || user.role !== 'pro') throw new HttpError(403, 'Sign in as a professional.');
    const pro = store.find('pros', (p) => p.userId === user.id)[0];
    if (!pro) throw new HttpError(404, 'No profile for this account.');
    return pro;
  }

  function leadsToday(now) {
    const iso = now.toISOString();
    const counts = new Map();
    for (const lead of store.all('leads')) {
      if (sameUtcDay(lead.createdAt, iso)) counts.set(lead.proId, (counts.get(lead.proId) ?? 0) + 1);
    }
    return counts;
  }

  return {
    searchLocalities(query, limit = 10) {
      const q = foldText(query);
      const all = store.all('localities');
      const matches = q ? all.filter((l) => foldText(l.name).startsWith(q) || foldText(`${l.name} ${l.region}`).includes(q)) : all;
      // Names that start with the query come first, then bigger places.
      const starts = (l) => (q && foldText(l.name).startsWith(q) ? 0 : 1);
      return matches
        .sort((a, b) => starts(a) - starts(b) || b.population - a.population || a.name.localeCompare(b.name))
        .slice(0, limit)
        .map((l) => ({ id: l.id, name: l.name, region: l.region }));
    },

    localityById(id) {
      const l = store.get('localities', id);
      if (!l) throw new HttpError(404, 'Locality not found.');
      return { id: l.id, name: l.name, region: l.region };
    },

    search({ trade, localityId, radiusKm = 25, page = 1, pageSize = 20 }) {
      if (trade && !isTrade(trade)) throw new HttpError(400, 'Unknown trade.');
      const center = store.get('localities', localityId);
      if (!center) throw new HttpError(400, 'Choose a locality.');
      const radius = Math.min(200, Math.max(1, Number(radiusKm) || 25));
      const results = searchPros({ pros: store.all('pros'), localitiesById: localitiesById(), trade, center, radiusKm: radius, now: clock() });
      const start = (Math.max(1, page) - 1) * pageSize;
      return {
        total: results.length,
        page,
        pageSize,
        center: { id: center.id, name: center.name, region: center.region },
        radiusKm: radius,
        items: results.slice(start, start + pageSize).map((r) => publicPro(r.pro, { km: r.km })),
      };
    },

    proBySlug(slug) {
      const pro = store.find('pros', (p) => p.slug === slug)[0];
      if (!pro) throw new HttpError(404, 'Professional not found.');
      return publicPro(pro);
    },

    createJobRequest(input, user) {
      const { ok, value, errors } = validateJobRequest(input);
      if (!ok) throw new HttpError(422, 'Please check the form.', errors);
      if (!store.get('localities', value.localityId)) throw new HttpError(422, 'Please check the form.', { localityId: 'Unknown locality.' });
      const now = clock();
      const at = now.toISOString();
      const request = {
        id: newId('req'),
        clientId: user?.role === 'client' ? user.id : null,
        trades: value.trades,
        localityId: value.localityId,
        propertyType: value.propertyType,
        sizeBand: value.sizeBand,
        urgency: value.urgency,
        title: value.title,
        description: value.description,
        budget: value.budget,
        contact: { name: value.name, email: value.email, phone: value.phone },
        proSlug: value.proSlug,
        createdAt: at,
      };
      return store.transaction((tx) => {
        const picks = routeLead({ pros: store.all('pros'), localitiesById: localitiesById(), request, now, leadsToday: leadsToday(now) });
        const leads = picks.map((p) => ({ id: newId('lead'), requestId: request.id, proId: p.proId, km: p.km, status: 'pending', createdAt: at, respondedAt: null }));
        for (const lead of leads) tx.put('leads', lead);
        tx.put('requests', { ...request, status: leads.length ? 'open' : 'unmatched', leadIds: leads.map((l) => l.id) });
        return { id: request.id, sentTo: leads.length };
      });
    },

    leadsFor(user) {
      const pro = requirePro(user);
      return store
        .find('leads', (l) => l.proId === pro.id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((lead) => {
          const req = store.get('requests', lead.requestId);
          const loc = req && store.get('localities', req.localityId);
          return {
            ...lead,
            request: req && {
              trades: req.trades,
              locality: loc ? `${loc.name}, ${loc.region}` : '',
              propertyType: req.propertyType,
              sizeBand: req.sizeBand,
              urgency: req.urgency,
              title: req.title,
              description: req.description,
              budget: req.budget,
              // Contact details are shown only after the professional accepts the lead.
              contact: lead.status === 'accepted' ? req.contact : null,
            },
          };
        });
    },

    respondToLead(user, leadId, action) {
      const pro = requirePro(user);
      if (action !== 'accept' && action !== 'decline') throw new HttpError(400, 'Unknown action.');
      return store.transaction((tx) => {
        const lead = tx.get('leads', leadId);
        if (!lead || lead.proId !== pro.id) throw new HttpError(404, 'Lead not found.');
        if (lead.status !== 'pending') throw new HttpError(409, `This lead was already ${lead.status}.`);
        const updated = { ...lead, status: action === 'accept' ? 'accepted' : 'declined', respondedAt: clock().toISOString() };
        tx.put('leads', updated);
        const req = tx.get('requests', lead.requestId);
        if (req && action === 'accept' && req.status !== 'matched') tx.put('requests', { ...req, status: 'matched' });
        return updated;
      });
    },

    requestsFor(user) {
      if (!user || user.role !== 'client') throw new HttpError(403, 'Sign in as a client.');
      return store
        .find('requests', (r) => r.clientId === user.id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((r) => {
          const loc = store.get('localities', r.localityId);
          const leads = r.leadIds.map((id) => store.get('leads', id)).filter(Boolean);
          return {
            id: r.id,
            trades: r.trades,
            title: r.title,
            locality: loc ? `${loc.name}, ${loc.region}` : '',
            status: r.status,
            createdAt: r.createdAt,
            sentTo: leads.length,
            accepted: leads
              .filter((l) => l.status === 'accepted')
              .map((l) => {
                const p = store.get('pros', l.proId);
                return { displayName: p.displayName, slug: p.slug, phone: p.phone };
              }),
          };
        });
    },

    myProfile(user) {
      const pro = requirePro(user);
      return { ...publicPro(pro), acceptingLeads: pro.acceptingLeads, dailyLeadCap: pro.dailyLeadCap, localityId: pro.localityId };
    },

    updateProfile(user, patch) {
      const pro = requirePro(user);
      const { ok, value, errors } = validateProfilePatch(patch);
      if (!ok) throw new HttpError(422, 'Please check the form.', errors);
      store.put('pros', { ...pro, ...value });
      return this.myProfile(user);
    },

    billing(user) {
      const pro = requirePro(user);
      return { membership: pro.membership, entitlement: entitlement(pro.membership, clock()) };
    },

    billingAction(user, action) {
      const pro = requirePro(user);
      try {
        const membership = applyBillingAction(pro.membership, action, clock());
        store.put('pros', { ...pro, membership });
      } catch (err) {
        if (err instanceof MembershipError) throw new HttpError(409, err.message);
        throw err;
      }
      return this.billing(user);
    },
  };
}
