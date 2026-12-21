import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScenarios, runScenario, loadDirectory } from '../src/scenarios.js';
import { loadPolicyIndex } from '../src/policyIndex.js';

const directory = loadDirectory();
const policyIndex = loadPolicyIndex();
const scenarios = loadScenarios();

test('there are at least ten scenarios with unique initiative ids', () => {
  assert.ok(scenarios.length >= 10);
  const ids = scenarios.map((s) => s.submission.id);
  assert.equal(new Set(ids).size, ids.length);
});

for (const s of scenarios) {
  test(`scenario ${s.id}`, () => {
    const { init, steps } = runScenario(s, { directory, policyIndex });
    const e = s.expected;
    assert.ok(init, 'initiative created');
    assert.equal(init.policy.tier, e.policyTier, 'policy tier');
    if (e.score !== undefined) assert.equal(init.policy.score, e.score, 'score');
    assert.equal(init.tier, e.tier, 'final tier');
    assert.equal(init.status, e.status, 'status');
    assert.deepEqual(Object.keys(init.reviews).sort(), [...e.reviews].sort(), 'required reviews');
    assert.deepEqual(init.requiredApprovers, e.approvers, 'required approvers');
    assert.deepEqual(init.hardStops.map((h) => h.code).sort(), [...e.hardStops].sort(), 'hard stops');
    assert.deepEqual([...new Set(init.flags.map((f) => f.code))].sort(), [...e.flags].sort(), 'flag codes');
    for (const [code, n] of Object.entries(e.flagCount ?? {})) assert.equal(init.flags.filter((f) => f.code === code).length, n, `count of ${code}`);
    if (e.supportedFindings !== undefined) assert.equal(init.assessment.supportedFindings.length, e.supportedFindings, 'supported findings');
    if (e.rejectedFindings !== undefined) assert.equal(init.assessment.rejectedFindings.length, e.rejectedFindings, 'rejected findings');
    if (e.nextReview) assert.equal(init.nextReview, e.nextReview, 'next review');
    if (e.needsPerson) assert.deepEqual(init.needsPerson, e.needsPerson, 'needs person');
    if (e.statusAfterAssess) assert.equal(steps[1].status, e.statusAfterAssess, 'status after assessment');
    for (const r of e.stepResults ?? []) {
      const got = steps[r.step + 2];
      assert.ok(got, `step ${r.step} ran`);
      assert.equal(got.ok, r.ok, `step ${r.step} (${got.action}) ok: ${JSON.stringify(got.errors)}`);
      if (r.errors) assert.deepEqual([...got.errors].sort(), [...r.errors].sort(), `step ${r.step} errors`);
    }
    if (e.digest) {
      const d = steps.find((x) => x.action === 'digest');
      assert.deepEqual(d.to, e.digest.to);
      assert.deepEqual(d.blocked.map((b) => b.address), e.digest.blocked);
    }
    if (e.registerLeakCodes) {
      const r = steps.find((x) => x.action === 'registerDraft');
      assert.deepEqual([...new Set(r.attempts[0].leaks.map((l) => l.code))].sort(), [...e.registerLeakCodes].sort());
    }
  });
}

test('every card posted in a scenario carries no finding text or document text', () => {
  for (const s of scenarios) {
    const { init, steps } = runScenario(s, { directory, policyIndex });
    const secret = [...init.assessment.supportedFindings, ...init.assessment.rejectedFindings].map((f) => f.statement).concat((s.documents ?? []).map((d) => d.text));
    for (const c of steps.filter((x) => x.action === 'card' && x.card)) {
      const json = JSON.stringify(c.card);
      for (const t of secret) assert.ok(!json.includes(t), `${s.id} card leaked: ${t.slice(0, 40)}`);
    }
  }
});

test('every event in every scenario has a time, a type and a summary', () => {
  for (const s of scenarios) {
    const { init } = runScenario(s, { directory, policyIndex });
    for (const ev of init.events) {
      assert.match(ev.at, /^\d{4}-\d{2}-\d{2}T/);
      assert.ok(ev.type && ev.summary);
    }
  }
});

test('the submitter recorded is the authenticated caller', () => {
  for (const s of scenarios) {
    const { init } = runScenario(s, { directory, policyIndex });
    assert.equal(init.submittedBy, s.submittedBy.toLowerCase());
  }
});
