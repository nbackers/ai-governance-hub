/**
 * Runs a synthetic scenario end to end: submit, assess, then each step in order. Used by the
 * tests, the CLI and the demo data build, so all three see the same behaviour.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { submitInitiative, assess, confirmAssessment, assignReviewer, completeReview, decide, attachRegisterDraft, goLive, digestRows, confidentialTexts } from './hub.js';
import { loadPolicyIndex } from './policyIndex.js';
import { buildCard, cardData, prepareTeamsPost } from './cards.js';
import { buildDigest } from './digest.js';
import { openItemsSummary } from './golive.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SCENARIO_DIR = join(ROOT, 'examples', 'scenarios');

export const loadDirectory = () => JSON.parse(readFileSync(join(ROOT, 'data', 'directory.json'), 'utf8'));

export function loadScenarios(dir = SCENARIO_DIR) {
  return readdirSync(dir)
    .filter((f) => /^\d{2}-.*\.json$/.test(f))
    .sort()
    .map((f) => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
}

export function runScenario(scenario, { directory = loadDirectory(), policyIndex = loadPolicyIndex() } = {}) {
  const steps = [];
  const sub = submitInitiative(scenario.submission, { caller: scenario.submittedBy, at: scenario.submittedAt, directory });
  steps.push({ action: 'submit', ...sub.result });
  if (!sub.init) return { init: null, steps };
  let init = sub.init;

  const a = assess(init, { documents: scenario.documents ?? [], attempts: scenario.assessorAttempts ?? [], policyIndex, at: scenario.assessedAt ?? scenario.submittedAt }, directory);
  init = a.init;
  steps.push({ action: 'assess', ...a.result });

  for (const s of scenario.steps ?? []) {
    let r;
    switch (s.action) {
      case 'confirmAssessment':
        r = confirmAssessment(init, s, directory);
        break;
      case 'assignReviewer':
        r = assignReviewer(init, s, directory);
        break;
      case 'completeReview':
        r = completeReview(init, s, directory);
        break;
      case 'decide':
        r = decide(init, s, directory);
        break;
      case 'registerDraft':
        r = attachRegisterDraft(init, s, directory);
        break;
      case 'goLive':
        r = goLive(init, s, directory);
        break;
      case 'card': {
        const extras = { ...(s.extras ?? {}) };
        if (s.type === 'go-live-reminder') extras.openItems = openItemsSummary(init);
        const data = { ...cardData(s.type, init, extras), ...(s.inject ?? {}) };
        const built = buildCard(s.type, data, { confidentialTexts: confidentialTexts(init) });
        const post = built.ok ? prepareTeamsPost(built.card, s.recipients) : null;
        r = { init, result: { ok: built.ok && post.send, errors: built.errors, card: built.card ?? null, data, to: post?.allowed ?? [], blocked: post?.blocked ?? [] } };
        break;
      }
      case 'digest': {
        const d = buildDigest({ decisions: digestRows(init), recipients: s.recipients, weekEnding: s.weekEnding, confidentialTexts: confidentialTexts(init) });
        r = { init, result: { ok: d.ok && d.send, errors: d.errors, to: d.to, blocked: d.blocked, subject: d.subject, html: d.html, text: d.text, rows: d.rows } };
        break;
      }
      default:
        throw new Error(`Unknown step action ${s.action}`);
    }
    init = r.init;
    steps.push({ action: s.action, ...r.result });
  }
  return { init, steps };
}
