/**
 * Leak checks for anything that leaves the assessment: register entries, Teams cards and digests
 * (AIP-06 4.1, AIP-02 4.2). These are metadata only, so the check is simple and strict: no email
 * addresses, no phone or account numbers, no sensitivity markers and no text lifted from the
 * confidential assessment.
 */

/** Nine or more digits in a run (phone, account or customer numbers), ignoring hub ids and ISO dates. */
function hasLongNumber(text) {
  const s = text.replace(/\b[A-Z]{3}-\d{4}-\d{2,4}\b/g, ' ').replace(/\b\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?\b/g, ' ');
  return (s.match(/\+?\d[\d ()-]{6,}\d/g) ?? []).some((m) => m.replace(/\D/g, '').length >= 9);
}

const CHECKS = [
  { code: 'email_address', test: (t) => /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(t) },
  { code: 'phone_or_account_number', test: hasLongNumber },
  { code: 'sensitivity_marker', test: (t) => /\[(?:highly )?confidential\]|\b(?:highly )?confidential:|\bnot for distribution\b/i.test(t) },
];

const words = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);

function shingles(s, n) {
  const w = words(s);
  const out = new Set();
  for (let i = 0; i + n <= w.length; i += 1) out.add(w.slice(i, i + n).join(' '));
  return out;
}

/** Every string in a nested value, with its path. */
export function strings(value, path = '$', out = []) {
  if (typeof value === 'string') out.push({ path, text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) strings(v, `${path}.${k}`, out);
  return out;
}

/**
 * @param {unknown} value anything: a string, a card, a register entry
 * @param {{ confidentialTexts?: string[], shingle?: number, ignorePaths?: RegExp }} [opts]
 *   confidentialTexts: assessment findings and document text that must not be copied out
 * @returns {Array<{ code: string, path: string }>}
 */
export function findLeaks(value, { confidentialTexts = [], shingle = 6, ignorePaths } = {}) {
  const leaks = [];
  const secret = new Set();
  for (const t of confidentialTexts) for (const s of shingles(t, shingle)) secret.add(s);
  for (const { path, text } of strings(value)) {
    if (ignorePaths && ignorePaths.test(path)) continue;
    for (const c of CHECKS) if (c.test(text)) leaks.push({ code: c.code, path });
    if (secret.size) {
      for (const s of shingles(text, shingle)) {
        if (secret.has(s)) {
          leaks.push({ code: 'assessment_detail', path });
          break;
        }
      }
    }
  }
  return leaks;
}
