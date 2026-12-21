import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecipient, guardRecipients, parseAddress } from '../src/outbound.js';
import { findLeaks } from '../src/leaks.js';
import { buildCard, cardData, loadTemplate, templateFields, CARD_FIELDS, prepareTeamsPost } from '../src/cards.js';
import { buildDigest } from '../src/digest.js';
import { assessed } from './helpers.js';

test('outbound: contoso.com is allowed, case-insensitively, with display names', () => {
  assert.equal(checkRecipient('Adele.Vance@Contoso.com').ok, true);
  assert.equal(checkRecipient('Adele Vance <adele.vance@contoso.com>').ok, true);
  assert.equal(parseAddress(' Lee <lee.gu@contoso.com> '), 'lee.gu@contoso.com');
});

test('outbound: look-alikes, subdomains and other domains are blocked', () => {
  for (const a of ['ai-council@contoso.com.example', 'x@mail.contoso.com', 'x@contoso.co', 'x@fabrikam.example', 'x@contoso-com.example', 'x@cοntoso.com']) {
    assert.equal(checkRecipient(a).ok, false, a);
  }
});

test('outbound: malformed addresses are blocked, not guessed', () => {
  for (const a of ['', 'adele', 'a@b@contoso.com', '"a b"@contoso.com', 'a..b@contoso.com', '.a@contoso.com', 'a@contoso.com>', null]) {
    const r = checkRecipient(a);
    assert.equal(r.ok, false, String(a));
  }
  assert.equal(checkRecipient('a b@contoso.com').reason, 'invalid_address');
});

test('outbound: mixed list sends to allowed only, de-duplicated, and reports the blocked', () => {
  const g = guardRecipients(['a@contoso.com', 'A@contoso.com', 'b@fabrikam.example']);
  assert.deepEqual(g.allowed, ['a@contoso.com']);
  assert.deepEqual(g.blocked, [{ address: 'b@fabrikam.example', reason: 'domain_not_allowed' }]);
  assert.equal(g.send, true);
  assert.equal(guardRecipients(['b@fabrikam.example']).send, false);
  assert.equal(guardRecipients([]).send, false);
});

test('outbound: the allow-list is configurable', () => {
  assert.equal(checkRecipient('x@fabrikam.example', { allowedDomains: ['contoso.com', 'fabrikam.example'] }).ok, true);
});

test('leaks: email, long numbers, markers; hub ids and dates are not numbers', () => {
  assert.deepEqual(findLeaks('Contact lee.gu@contoso.com').map((l) => l.code), ['email_address']);
  assert.deepEqual(findLeaks('Call 0491 570 156').map((l) => l.code), ['phone_or_account_number']);
  assert.deepEqual(findLeaks('Account 123456789').map((l) => l.code), ['phone_or_account_number']);
  assert.deepEqual(findLeaks('[Confidential] draft').map((l) => l.code), ['sensitivity_marker']);
  assert.deepEqual(findLeaks('AIG-2026-0142 due 2027-03-01, 1,800 complaints a month'), []);
});

test('leaks: six-word runs copied from confidential text are found, at any depth', () => {
  const secret = ['The vendor contract does not cover training on our data.'];
  const leaks = findLeaks({ a: [{ b: 'Note: the vendor contract does not cover training here.' }] }, { confidentialTexts: secret });
  assert.deepEqual(leaks, [{ code: 'assessment_detail', path: '$.a[0].b' }]);
  assert.deepEqual(findLeaks({ a: 'The vendor contract is signed.' }, { confidentialTexts: secret }), []);
});

test('card templates only use allow-listed fields and are Adaptive Card 1.5', () => {
  for (const type of Object.keys(CARD_FIELDS)) {
    const t = loadTemplate(type);
    assert.equal(t.type, 'AdaptiveCard');
    assert.equal(t.version, '1.5');
    for (const f of templateFields(t)) assert.ok(CARD_FIELDS[type].includes(f), `${type} uses ${f}`);
  }
});

test('approval card actions use Action.Execute with hub verbs and carry only the id', () => {
  const t = loadTemplate('approval-request');
  const actions = JSON.stringify(t).match(/"verb":"[^"]+"/g);
  assert.deepEqual(actions, ['"verb":"aig.approve"', '"verb":"aig.reject"']);
  assert.ok(!JSON.stringify(t).includes('Action.Submit'));
});

test('card data is metadata only and builds a card', () => {
  const init = assessed({ dataSensitivity: 'personal', affected: ['customers'] });
  const data = cardData('approval-request', init, { approverRole: 'council_delegate' });
  assert.deepEqual(Object.keys(data).sort(), [...CARD_FIELDS['approval-request']].sort());
  assert.equal(data.approverRole, 'AI council delegate');
  const built = buildCard('approval-request', data);
  assert.equal(built.ok, true, built.errors.join('; '));
  assert.ok(JSON.stringify(built.card).includes('AIG-2026-0900'));
  assert.ok(!JSON.stringify(built.card).includes('${'));
});

test('a card with an extra field, a long value, an email or finding text is refused', () => {
  const init = assessed();
  const data = cardData('go-live-reminder', init, { openItems: 'Nothing open' });
  assert.equal(buildCard('go-live-reminder', { ...data, sponsor: 'megan.bowen' }).ok, false);
  assert.equal(buildCard('go-live-reminder', { ...data, openItems: 'x'.repeat(201) }).ok, false);
  assert.match(buildCard('go-live-reminder', { ...data, openItems: 'Ask megan.bowen@contoso.com' }).errors.join(), /email_address/);
  const secret = 'Complaint text holds customer names, contact details and account history.';
  assert.match(buildCard('go-live-reminder', { ...data, openItems: 'holds customer names, contact details and account history' }, { confidentialTexts: [secret] }).errors.join(), /assessment_detail/);
});

test('a template that sneaks in a field off the allow-list is refused', () => {
  const t = { type: 'AdaptiveCard', version: '1.5', body: [{ type: 'TextBlock', text: '${rationale}' }] };
  assert.match(buildCard('go-live-reminder', {}, { template: t }).errors.join(), /rationale/);
});

test('Teams post: no card when no recipient is allowed', () => {
  assert.equal(prepareTeamsPost({ a: 1 }, ['x@fabrikam.example']).card, null);
  assert.deepEqual(prepareTeamsPost({ a: 1 }, ['x@contoso.com']).card, { a: 1 });
});

test('digest: blocked recipients are reported and never in "to"', () => {
  const d = buildDigest({ decisions: [{ initiativeId: 'AIG-2026-0131', title: 'Meeting recap assistant', tier: 'minimal', decision: 'live', decidedByRole: 'Owner', at: '2026-12-01', nextReview: '2027-12-01' }], recipients: ['ai-council@contoso.com', 'relationship.manager@fabrikam.example'], weekEnding: '2026-12-11' });
  assert.equal(d.ok, true);
  assert.deepEqual(d.to, ['ai-council@contoso.com']);
  assert.deepEqual(d.blocked.map((b) => b.address), ['relationship.manager@fabrikam.example']);
  assert.match(d.text, /Went live/);
  assert.match(d.html, /<table>/);
});

test('digest: extra fields and leaks stop the digest', () => {
  const base = { initiativeId: 'AIG-2026-0131', title: 'T', tier: 'minimal', decision: 'live', decidedByRole: 'Owner', at: '2026-12-01', nextReview: '' };
  assert.equal(buildDigest({ decisions: [{ ...base, rationale: 'x' }], recipients: ['a@contoso.com'], weekEnding: 'w' }).send, false);
  assert.equal(buildDigest({ decisions: [{ ...base, title: 'Call 0491 570 156' }], recipients: ['a@contoso.com'], weekEnding: 'w' }).send, false);
});

test('digest: html is escaped', () => {
  const d = buildDigest({ decisions: [{ initiativeId: 'AIG-2026-0131', title: '<img src=x onerror=alert(1)>', tier: 'minimal', decision: 'live', decidedByRole: 'Owner', at: '2026-12-01', nextReview: '' }], recipients: ['a@contoso.com'], weekEnding: 'w' });
  assert.ok(!d.html.includes('<img'));
});
