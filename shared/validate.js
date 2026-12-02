// Input validation for the forms. The same rules run in the browser (to show errors early) and
// on the server (which never trusts the browser). Returns { ok, value, errors } instead of throwing.

import { isTrade, PROPERTY_TYPES, SIZE_BANDS, URGENCY } from './trades.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?\d[\d\s().-]{6,18}\d$/;
const values = (list) => new Set(list.map((o) => o.value));
const PROPERTY = values(PROPERTY_TYPES);
const SIZE = values(SIZE_BANDS);
const URG = values(URGENCY);

function str(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function validateJobRequest(input) {
  const errors = {};
  const src = input ?? {};
  const trades = Array.isArray(src.trades) ? [...new Set(src.trades)] : [];
  const value = {
    trades,
    localityId: str(src.localityId, 40),
    propertyType: str(src.propertyType, 20),
    sizeBand: str(src.sizeBand, 20),
    urgency: str(src.urgency, 20) || 'flexible',
    title: str(src.title, 120),
    description: str(src.description, 2000),
    budget: str(src.budget, 60),
    name: str(src.name, 80),
    email: str(src.email, 200).toLowerCase(),
    phone: str(src.phone, 30),
    proSlug: str(src.proSlug, 80) || null,
  };

  if (trades.length === 0) errors.trades = 'Choose at least one type of work.';
  else if (trades.length > 6) errors.trades = 'Choose at most 6 types of work.';
  else if (!trades.every(isTrade)) errors.trades = 'Unknown type of work.';
  if (!value.localityId) errors.localityId = 'Choose a locality.';
  if (!PROPERTY.has(value.propertyType)) errors.propertyType = 'Choose the property type.';
  if (!SIZE.has(value.sizeBand)) errors.sizeBand = 'Choose the approximate size.';
  if (!URG.has(value.urgency)) errors.urgency = 'Choose when the work should start.';
  if (!value.name) errors.name = 'Enter your name.';
  if (!EMAIL_RE.test(value.email)) errors.email = 'Enter a valid email address.';
  if (!PHONE_RE.test(value.phone)) errors.phone = 'Enter a valid phone number.';
  if (src.consent !== true) errors.consent = 'You must agree that professionals can contact you.';
  // Honeypot field: people never see it, simple bots fill it in.
  if (typeof src.company === 'string' && src.company.length > 0) errors.company = 'Rejected.';

  return { ok: Object.keys(errors).length === 0, value, errors };
}

export function validateProfilePatch(input) {
  const errors = {};
  const src = input ?? {};
  const value = {};
  if ('displayName' in src) {
    value.displayName = str(src.displayName, 80);
    if (value.displayName.length < 2) errors.displayName = 'Enter a name of at least 2 characters.';
  }
  if ('bio' in src) value.bio = str(src.bio, 1000);
  if ('phone' in src) {
    value.phone = str(src.phone, 30);
    if (value.phone && !PHONE_RE.test(value.phone)) errors.phone = 'Enter a valid phone number.';
  }
  if ('trades' in src) {
    value.trades = Array.isArray(src.trades) ? [...new Set(src.trades)] : [];
    if (value.trades.length === 0 || value.trades.length > 5 || !value.trades.every(isTrade)) {
      errors.trades = 'Choose between 1 and 5 trades.';
    }
  }
  if ('serviceRadiusKm' in src) {
    value.serviceRadiusKm = Number(src.serviceRadiusKm);
    if (!Number.isFinite(value.serviceRadiusKm) || value.serviceRadiusKm < 1 || value.serviceRadiusKm > 200) {
      errors.serviceRadiusKm = 'The service radius must be between 1 and 200 km.';
    }
  }
  if ('dailyLeadCap' in src) {
    value.dailyLeadCap = Number(src.dailyLeadCap);
    if (!Number.isInteger(value.dailyLeadCap) || value.dailyLeadCap < 0 || value.dailyLeadCap > 50) {
      errors.dailyLeadCap = 'The daily lead limit must be a whole number between 0 and 50.';
    }
  }
  if ('acceptingLeads' in src) value.acceptingLeads = src.acceptingLeads === true;
  return { ok: Object.keys(errors).length === 0, value, errors };
}
