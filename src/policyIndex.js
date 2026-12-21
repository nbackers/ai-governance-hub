/**
 * The policy index: Contoso's synthetic AI policies in knowledge/, one entry per numbered clause.
 *
 * The same files are chunked by clause into Azure AI Search for the Impact Assessor agent. The citation
 * guard checks every citation the agent returns against this index, so a clause the agent did not
 * retrieve, or invented, cannot survive.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KNOWLEDGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'knowledge');

/** Parse one policy file into { policyId, title, clauses: Map<clause, text> }. */
export function parsePolicy(markdown) {
  const text = String(markdown ?? '').replace(/\r\n/g, '\n');
  const fm = /^---\n([\s\S]*?)\n---/.exec(text);
  const meta = {};
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const kv = /^(\w+):\s*(.*)$/.exec(line);
      if (kv) meta[kv[1]] = kv[2].trim();
    }
  }
  if (!meta.policy_id) throw new Error('Policy file has no policy_id');
  const clauses = new Map();
  let current = null;
  for (const line of text.slice(fm ? fm[0].length : 0).split('\n')) {
    const c = /^(\d+\.\d+)\s+(.*)$/.exec(line);
    if (c) {
      current = c[1];
      clauses.set(current, c[2].trim());
    } else if (current && line.trim() && !line.startsWith('#')) {
      clauses.set(current, `${clauses.get(current)} ${line.trim()}`);
    } else if (line.startsWith('#')) {
      current = null;
    }
  }
  return { policyId: meta.policy_id, title: meta.title ?? '', clauses };
}

/** Load every policy in a folder into a flat index keyed "AIP-02 3.1". */
export function loadPolicyIndex(dir = KNOWLEDGE_DIR) {
  const index = new Map();
  const policies = [];
  for (const f of readdirSync(dir).filter((n) => /^AIP-\d+.*\.md$/.test(n)).sort()) {
    const p = parsePolicy(readFileSync(join(dir, f), 'utf8'));
    policies.push({ policyId: p.policyId, title: p.title, file: f, clauseCount: p.clauses.size });
    for (const [clause, body] of p.clauses) index.set(`${p.policyId} ${clause}`, { policyId: p.policyId, clause, title: p.title, text: body });
  }
  return { index, policies, has: (policyId, clause) => index.has(`${policyId} ${clause}`), get: (policyId, clause) => index.get(`${policyId} ${clause}`) };
}

/** Clauses for an Azure AI Search index: one document per clause, keyed for citation. */
export function toSearchDocuments(policyIndex) {
  return [...policyIndex.index.values()].map((c) => ({
    id: `${c.policyId}-${c.clause.replace('.', '-')}`,
    policy_id: c.policyId,
    clause: c.clause,
    policy_title: c.title,
    content: c.text,
  }));
}
