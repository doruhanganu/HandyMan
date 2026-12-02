// Membership of a professional: free, trial or pro. Payments are simulated; nothing is charged.
//
// State kept on the profile:
//   { plan: 'free' | 'trial' | 'pro', trialUsed: boolean, trialEndsAt: iso|null,
//     renewsAt: iso|null, cancelAtPeriodEnd: boolean }
//
// The effective tier is always computed from that state and the current time, so an expired
// trial or a cancelled subscription drops to free without a background job.

export const TRIAL_DAYS = 30;
export const PERIOD_DAYS = 30;
const DAY = 86_400_000;

export function freeMembership() {
  return { plan: 'free', trialUsed: false, trialEndsAt: null, renewsAt: null, cancelAtPeriodEnd: false };
}

/** Effective tier at `now` (a Date or ms). */
export function entitlement(m, now) {
  const t = +now;
  const state = m ?? freeMembership();
  if (state.plan === 'pro' && state.renewsAt) {
    const end = Date.parse(state.renewsAt);
    if (t < end) return { tier: 'pro', premium: true, endsAt: state.renewsAt, cancelAtPeriodEnd: state.cancelAtPeriodEnd };
    if (!state.cancelAtPeriodEnd) {
      // Auto-renewal is simulated: an active, not-cancelled subscription keeps renewing.
      return { tier: 'pro', premium: true, endsAt: nextRenewal(state.renewsAt, t), cancelAtPeriodEnd: false };
    }
  }
  if (state.plan === 'trial' && state.trialEndsAt && t < Date.parse(state.trialEndsAt)) {
    const daysLeft = Math.ceil((Date.parse(state.trialEndsAt) - t) / DAY);
    return { tier: 'trial', premium: true, endsAt: state.trialEndsAt, daysLeft };
  }
  return { tier: 'free', premium: false, endsAt: null };
}

function nextRenewal(renewsAt, t) {
  let end = Date.parse(renewsAt);
  while (end <= t) end += PERIOD_DAYS * DAY;
  return new Date(end).toISOString();
}

export class MembershipError extends Error {}

/**
 * Applies a billing action and returns the new state. Throws MembershipError when the action
 * is not allowed from the current state.
 * Actions: 'start-trial', 'subscribe', 'cancel', 'resume'.
 */
export function applyBillingAction(m, action, now) {
  const t = +now;
  const state = { ...freeMembership(), ...(m ?? {}) };
  const current = entitlement(state, t);
  const iso = (ms) => new Date(ms).toISOString();

  switch (action) {
    case 'start-trial':
      if (state.trialUsed) throw new MembershipError('The free trial was already used.');
      if (current.tier === 'pro') throw new MembershipError('Already subscribed.');
      return { ...state, plan: 'trial', trialUsed: true, trialEndsAt: iso(t + TRIAL_DAYS * DAY), renewsAt: null, cancelAtPeriodEnd: false };
    case 'subscribe':
      if (current.tier === 'pro' && !current.cancelAtPeriodEnd) throw new MembershipError('Already subscribed.');
      if (current.tier === 'pro') return { ...state, cancelAtPeriodEnd: false };
      // A subscription bought during a trial starts when the trial ends, so no paid day is lost.
      return {
        ...state,
        plan: 'pro',
        renewsAt: iso((current.tier === 'trial' ? Date.parse(state.trialEndsAt) : t) + PERIOD_DAYS * DAY),
        cancelAtPeriodEnd: false,
      };
    case 'cancel':
      if (current.tier !== 'pro') throw new MembershipError('There is no subscription to cancel.');
      if (current.cancelAtPeriodEnd) throw new MembershipError('The subscription is already cancelled.');
      return { ...state, renewsAt: current.endsAt, cancelAtPeriodEnd: true };
    case 'resume':
      if (current.tier !== 'pro' || !current.cancelAtPeriodEnd) throw new MembershipError('Nothing to resume.');
      return { ...state, cancelAtPeriodEnd: false };
    default:
      throw new MembershipError(`Unknown action: ${action}`);
  }
}
