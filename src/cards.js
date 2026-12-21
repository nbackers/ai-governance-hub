/**
 * Teams Adaptive Cards: metadata only (AIP-06 4.1).
 *
 * Templates live in flows/cards/. A card can only carry the fields on its allow-list, each value is
 * leak-checked (no email addresses, numbers, markers or assessment text), and the recipients go
 * through the outbound allow-list. The assessment itself stays in the hub, behind sign-in.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findLeaks } from './leaks.js';
import { guardRecipients } from './outbound.js';
import { REVIEW_LABELS, APPROVER_LABELS } from './rules.js';
import { TIER_LABELS } from './util.js';

export const CARDS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'flows', 'cards');

export const CARD_FIELDS = Object.freeze({
  'reviewer-assignment': ['initiativeId', 'title', 'businessUnit', 'tier', 'reviewType', 'dueBy', 'hubUrl'],
  'review-request': ['initiativeId', 'title', 'businessUnit', 'tier', 'reviewType', 'dueBy', 'hubUrl'],
  'approval-request': ['initiativeId', 'title', 'businessUnit', 'systemType', 'tier', 'approverRole', 'sponsorRole', 'reviewsSummary', 'flagsSummary', 'hubUrl'],
  'go-live-reminder': ['initiativeId', 'title', 'tier', 'openItems', 'hubUrl'],
});

export const DEFAULT_HUB_URL = 'https://aihub.contoso.com/initiatives';

export function loadTemplate(type) {
  return JSON.parse(readFileSync(join(CARDS_DIR, `${type}.json`), 'utf8'));
}

/** Every ${field} a template uses. */
export function templateFields(template) {
  const out = new Set();
  JSON.stringify(template).replace(/\$\{(\w+)\}/g, (_, f) => out.add(f));
  return [...out];
}

function fill(node, data) {
  if (typeof node === 'string') return node.replace(/\$\{(\w+)\}/g, (_, f) => data[f] ?? '');
  if (Array.isArray(node)) return node.map((n) => fill(n, data));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fill(v, data)]));
  return node;
}

export function reviewsSummary(init) {
  const all = Object.values(init.reviews ?? {});
  const done = all.filter((r) => r.status === 'complete').length;
  return all.length ? `${done} of ${all.length} required reviews complete` : 'No reviews required at this tier';
}

/** Card data derived from the initiative: metadata only, roles not people. */
export function cardData(type, init, extras = {}, { hubUrl = DEFAULT_HUB_URL } = {}) {
  const base = {
    initiativeId: init.id,
    title: init.title,
    businessUnit: init.businessUnit,
    systemType: init.systemType,
    tier: TIER_LABELS[init.tier] ?? init.tier,
    sponsorRole: init.sponsorRole,
    reviewsSummary: reviewsSummary(init),
    flagsSummary: (init.flags ?? []).length ? `${init.flags.length} guard flag(s) on the record. Open the hub to see them.` : 'No guard flags',
    hubUrl: `${hubUrl}/${init.id}`,
  };
  if (extras.reviewType) extras = { ...extras, reviewType: REVIEW_LABELS[extras.reviewType] ?? extras.reviewType };
  if (extras.approverRole) extras = { ...extras, approverRole: APPROVER_LABELS[extras.approverRole] ?? extras.approverRole };
  const all = { ...base, ...extras };
  return Object.fromEntries(CARD_FIELDS[type].filter((f) => all[f] !== undefined).map((f) => [f, String(all[f])]));
}

/**
 * Build a card from its template and data, refusing anything not on the allow-list or that leaks.
 * @returns {{ ok: boolean, card?: object, errors: string[] }}
 */
export function buildCard(type, data, { template = loadTemplate(type), confidentialTexts = [] } = {}) {
  const errors = [];
  const allowed = CARD_FIELDS[type];
  if (!allowed) return { ok: false, errors: [`unknown card type ${type}`] };
  for (const f of templateFields(template)) if (!allowed.includes(f)) errors.push(`template uses field "${f}" that is not on the allow-list`);
  for (const [k, v] of Object.entries(data ?? {})) {
    if (!allowed.includes(k)) errors.push(`field "${k}" is not allowed on a ${type} card`);
    if (typeof v !== 'string' || v.length > 200) errors.push(`field "${k}" must be a string of 200 characters or fewer`);
  }
  const leaks = findLeaks(data, { confidentialTexts, ignorePaths: /^\$\.hubUrl$/ });
  for (const l of leaks) errors.push(`leak: ${l.code} in ${l.path.replace('$.', '')}`);
  if (errors.length) return { ok: false, errors };
  return { ok: true, card: fill(template, data), errors: [] };
}

/** Outbound guard for a Teams post. */
export function prepareTeamsPost(card, recipients, opts) {
  const g = guardRecipients(recipients, opts);
  return { ...g, card: g.send ? card : null };
}
