/**
 * Outbound allow-list (AIP-03 3.3). Every email, Teams post and digest the hub's automations send
 * passes its recipients through this guard first. By default only @contoso.com mailboxes are allowed.
 *
 * Deterministic and strict: exact domain match (no subdomains unless listed), ASCII only, one @,
 * no quoted local parts. Anything it cannot parse is blocked, not guessed.
 */

export const DEFAULT_ALLOWED_DOMAINS = Object.freeze(['contoso.com']);

const LOCAL = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

/** Extract the address from "Display Name <addr>" or a bare address. */
export function parseAddress(raw) {
  const s = String(raw ?? '').trim();
  const angle = /^[^<>]*<([^<>]+)>$/.exec(s);
  return (angle ? angle[1] : s).trim();
}

export function checkRecipient(raw, { allowedDomains = DEFAULT_ALLOWED_DOMAINS } = {}) {
  const address = parseAddress(raw);
  // eslint-disable-next-line no-control-regex
  if (!/^[\x21-\x7e]+$/.test(address)) return { address, ok: false, reason: 'invalid_address' };
  const lower = address.toLowerCase();
  const parts = lower.split('@');
  if (parts.length !== 2) return { address, ok: false, reason: 'invalid_address' };
  const [local, domain] = parts;
  if (!LOCAL.test(local) || local.includes('..') || !DOMAIN.test(domain)) return { address, ok: false, reason: 'invalid_address' };
  const allowed = allowedDomains.map((d) => String(d).toLowerCase());
  if (!allowed.includes(domain)) return { address: lower, ok: false, reason: 'domain_not_allowed' };
  return { address: lower, ok: true };
}

/**
 * @param {string[]} recipients
 * @returns {{ allowed: string[], blocked: Array<{ address: string, reason: string }>, send: boolean }}
 */
export function guardRecipients(recipients, opts = {}) {
  const allowed = [];
  const blocked = [];
  for (const r of recipients ?? []) {
    const c = checkRecipient(r, opts);
    if (c.ok) {
      if (!allowed.includes(c.address)) allowed.push(c.address);
    } else {
      blocked.push({ address: c.address, reason: c.reason });
    }
  }
  return { allowed, blocked, send: allowed.length > 0 };
}
