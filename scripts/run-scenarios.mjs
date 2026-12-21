/**
 * Runs every scenario in examples/scenarios and prints what the code decided.
 *
 *   node scripts/run-scenarios.mjs            summary table
 *   node scripts/run-scenarios.mjs 06         detail for scenarios whose file starts with 06
 */

import { loadScenarios, runScenario, TIER_LABELS } from '../src/index.js';

const filter = process.argv[2];
const scenarios = loadScenarios().filter((s) => !filter || s.file.startsWith(filter));
if (!scenarios.length) {
  console.error(`No scenario matches ${filter}`);
  process.exit(1);
}

let mismatches = 0;
for (const s of scenarios) {
  const { init, steps } = runScenario(s);
  const e = s.expected ?? {};
  const okStatus = !e.status || e.status === init?.status;
  const okTier = !e.tier || e.tier === init?.tier;
  if (!okStatus || !okTier) mismatches += 1;
  const mark = okStatus && okTier ? 'ok  ' : 'DIFF';
  console.log(`${mark} ${s.file.padEnd(40)} ${String(init?.id ?? '-').padEnd(14)} ${String(TIER_LABELS[init?.tier] ?? init?.tier ?? '-').padEnd(26)} ${String(init?.status ?? '-').padEnd(26)} flags ${init?.flags.length ?? 0}`);
  if (filter) {
    console.log(`  Fault: ${s.fault ?? 'none'}`);
    console.log(`  Score ${init?.policy.score}, floors: ${(init?.policy.floorsApplied ?? []).map((f) => f.code).join(', ') || 'none'}`);
    for (const h of init?.hardStops ?? []) console.log(`  Hard stop: ${h.code} (${h.clause}) ${h.message}`);
    for (const f of init?.flags ?? []) console.log(`  Flag: ${f.code} (${f.clause}) ${f.message}`);
    for (const st of steps) {
      const errs = (st.errors ?? []).map((x) => (typeof x === 'string' ? x : x.code ?? JSON.stringify(x))).join(', ');
      console.log(`  ${st.ok ? 'done   ' : 'refused'} ${st.action}${errs ? `: ${errs}` : ''}${st.blocked?.length ? ` blocked ${st.blocked.map((b) => b.address).join(', ')}` : ''}`);
    }
    if (init?.needsPerson?.length) console.log(`  Stopped for a person: ${init.needsPerson.join(', ')}`);
  }
}
console.log(`\n${scenarios.length} scenario(s), ${mismatches} differing from expected status or tier.`);
process.exit(mismatches ? 1 : 0);
