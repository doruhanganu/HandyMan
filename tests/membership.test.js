import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entitlement, applyBillingAction, freeMembership, MembershipError, TRIAL_DAYS, PERIOD_DAYS } from '../shared/membership.js';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-01T00:00:00Z');

test('free by default', () => {
  assert.equal(entitlement(undefined, T0).tier, 'free');
  assert.equal(entitlement(freeMembership(), T0).premium, false);
});

test('trial lasts TRIAL_DAYS and can be used once', () => {
  const m = applyBillingAction(freeMembership(), 'start-trial', T0);
  assert.equal(entitlement(m, T0).tier, 'trial');
  assert.equal(entitlement(m, T0).daysLeft, TRIAL_DAYS);
  assert.equal(entitlement(m, T0 + TRIAL_DAYS * DAY - 1).tier, 'trial');
  assert.equal(entitlement(m, T0 + TRIAL_DAYS * DAY).tier, 'free');
  assert.throws(() => applyBillingAction(m, 'start-trial', T0 + 40 * DAY), MembershipError);
});

test('subscribing during a trial starts after the trial ends', () => {
  const trial = applyBillingAction(freeMembership(), 'start-trial', T0);
  const pro = applyBillingAction(trial, 'subscribe', T0 + 5 * DAY);
  assert.equal(Date.parse(pro.renewsAt), T0 + (TRIAL_DAYS + PERIOD_DAYS) * DAY);
  assert.equal(entitlement(pro, T0 + 5 * DAY).tier, 'pro');
});

test('an active subscription keeps renewing; a cancelled one ends at period end', () => {
  const pro = applyBillingAction(freeMembership(), 'subscribe', T0);
  assert.equal(entitlement(pro, T0 + 95 * DAY).tier, 'pro');
  assert.equal(Date.parse(entitlement(pro, T0 + 95 * DAY).endsAt), T0 + 120 * DAY);

  const cancelled = applyBillingAction(pro, 'cancel', T0 + 10 * DAY);
  assert.equal(entitlement(cancelled, T0 + 29 * DAY).tier, 'pro');
  assert.equal(entitlement(cancelled, T0 + 29 * DAY).cancelAtPeriodEnd, true);
  assert.equal(entitlement(cancelled, T0 + PERIOD_DAYS * DAY).tier, 'free');

  const resumed = applyBillingAction(cancelled, 'resume', T0 + 11 * DAY);
  assert.equal(entitlement(resumed, T0 + 45 * DAY).tier, 'pro');
});

test('invalid transitions are refused', () => {
  const pro = applyBillingAction(freeMembership(), 'subscribe', T0);
  assert.throws(() => applyBillingAction(pro, 'subscribe', T0), MembershipError);
  assert.throws(() => applyBillingAction(freeMembership(), 'cancel', T0), MembershipError);
  assert.throws(() => applyBillingAction(pro, 'resume', T0), MembershipError);
  assert.throws(() => applyBillingAction(pro, 'refund', T0), MembershipError);
});
