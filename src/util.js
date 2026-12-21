/**
 * Small shared helpers. No dependencies, no clock: every function that needs a date is given one.
 */

export const TIERS = Object.freeze(['minimal', 'limited', 'high', 'prohibited_pending_review']);

export const TIER_LABELS = Object.freeze({
  minimal: 'Minimal',
  limited: 'Limited',
  high: 'High',
  prohibited_pending_review: 'Prohibited pending review',
});

export const tierRank = (tier) => TIERS.indexOf(tier);

/** The higher of two tiers. An unknown tier never lowers anything. */
export function maxTier(a, b) {
  const ra = tierRank(a);
  const rb = tierRank(b);
  if (ra === -1) return b;
  if (rb === -1) return a;
  return ra >= rb ? a : b;
}

/** Stable identity for people: trimmed, lower case. Use a UPN or an Entra object id. */
export const personId = (v) => String(v ?? '').trim().toLowerCase();

export const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** YYYY-MM-DD plus whole months, clamped to the last day of the target month. */
export function addMonths(isoDate, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? ''));
  if (!m) throw new Error(`Not an ISO date: ${isoDate}`);
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1 + months;
  const d = Number(m[3]);
  const ty = y + Math.floor(mo / 12);
  const tm = ((mo % 12) + 12) % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const day = Math.min(d, last);
  return `${String(ty).padStart(4, '0')}-${String(tm + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const isoDay = (at) => String(at ?? '').slice(0, 10);

export const uniq = (xs) => [...new Set(xs)];
