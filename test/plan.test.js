// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPlan, order, GENERIC, FLUFF, bucket, sectionOf, applyRepair, parseJson, mendEvidence, buildRepairPrompt, SHAPES } from '../ps/plan.js';
import { buildCatalog } from '../worker/src/catalog.js';
import { SOLUTIONS } from '../worker/src/solutions.js';
import { solutionPage } from '../worker/src/pages.js';
const hits = [{ title: 'Trial of X', year: 2021, url: 'https://doi.org/10.1/x', abstract: 'Women given a handset spent 20% more; 34% still held it after 13 months. Programme scaled nationally.' }];
const a = (name, role = 'does the named job in the chain', where = 'Kenya', status = 'scaled') => ({ name, role, where, status, basis: 'knowledge' });
const good = over => JSON.stringify({ id: 'handset-credit', title: 'Finance a first handset for low-income women', claim: 'Handsets financed through airtime credit keep women connected.', design: 'trial', verdict: 'mixed', evidence: [{ source: 0, finding: 'Women given a handset spent 20% more; 34% still held it.' }], works_where: 'Tanzania households', delivery_channel: 'operator retail shops', first_test: 'Forty shops for twelve months', limits: 'One trial in one country',
  plan: { makers: [a('Transsion Holdings')], distributors: [a('Safaricom retail network')], service: [a('M-Pesa agents')], payers: [{ payer: 'Safaricom', share: '80% of handset cost', mechanism: 'device credit repaid through airtime' }],
    unit_cost: { usd: 55, per: 'per woman reached', basis: 'estimate: 40 USD handset + 15 USD data', year: 2024 }, law_policy: [{ change: 'Lower import duty on entry smartphones', authority: 'Kenya Revenue Authority and the National Treasury', instrument: 'Finance Act', status: 'needed' }],
    already_doing: [{ name: 'GSMA Connected Women', where: 'many countries', what: 'operator commitments on the gender gap', source: null }],
    steps: [{ when: 'months 0-3', action: 'Ask the regulator to confirm the fund may pay handset subsidies', owner: 'Safaricom regulatory team' }, { when: 'months 3-9', action: 'Pilot device credit in forty shops in two counties', owner: 'Safaricom product team' }, { when: 'months 9-18', action: 'Compare retention with matched shops and publish', owner: 'independent evaluator' }] }, ...over });
const merge = (o) => JSON.stringify({ ...JSON.parse(good()), ...o });
const planWith = o => merge({ plan: { ...JSON.parse(good()).plan, ...o } });
const ctx = { problem: { id: 'internet', title: 'People offline' }, hits };
test('a plan with named actors, unit cost, law and dated steps is accepted and derives its implementability', () => {
  const r = checkPlan(good(), ctx); assert.ok(r.ok, r.why); assert.equal(r.impl.cost, 'medium'); assert.equal(r.impl.adoption, 'scaled'); assert.equal(r.entry.plan.steps.length, 3);
});
test('categories of actor are not names', () => {
  for (const n of ['governments', 'The relevant ministries', 'NGOs', 'local communities', 'private sector', 'health workers', 'Ministries of Education', 'host country government', 'National governments and international donors']) assert.match(n, GENERIC, n);
  for (const n of ['Safaricom', 'GSMA Connected Women', 'Kenya Revenue Authority', 'Ministry of Health of Rwanda', 'Tanzania Communications Regulatory Authority (TCRA)']) assert.doesNotMatch(n, GENERIC, n);
  const r = checkPlan(planWith({ makers: [a('manufacturers')] }), ctx); assert.equal(r.ok, false); assert.match(r.why, /category/);
});
test('each missing piece of the plan is refused by name', () => {
  for (const [o, re] of [[{ makers: [] }, /who makes/], [{ distributors: [] }, /distributes/], [{ service: [] }, /service/], [{ payers: [] }, /who pays/], [{ unit_cost: { usd: 0, per: 'x', basis: 'y' } }, /unit_cost/], [{ law_policy: [] }, /law_policy/], [{ already_doing: [] }, /already_doing/], [{ steps: [] }, /steps/],
    [{ unit_cost: { usd: 55, per: 'per woman reached', basis: 'because it is cheap' } }, /estimate/], [{ law_policy: [{ change: 'Lower import duty on entry smartphones', authority: 'governments', instrument: 'Act', status: 'needed' }] }, /named authority/]]) {
    const r = checkPlan(planWith(o), ctx); assert.equal(r.ok, false, JSON.stringify(o).slice(0, 60)); assert.match(r.why, re);
  }
});
test('a figure that is not in the source abstract, and padding, are refused', () => {
  assert.match(checkPlan(merge({ evidence: [{ source: 0, finding: 'Handsets raised spending by 57% in every trial.' }] }), ctx).why, /57/);
  assert.match(checkPlan(merge({ claim: 'A holistic approach with stakeholder engagement gives women phones.' }), ctx).why, /padding/);
  assert.match('how would it feel', FLUFF);
  assert.equal(checkPlan(good(), { ...ctx, ids: ['handset-credit'] }).ok, false);
});
test('cost buckets and the order of work', () => { assert.deepEqual([10, 100, 500].map(bucket), ['low', 'medium', 'high']);
  const e = (id, domain, status, rank, lower = true) => ({ id, domain, lower, rank, m: status ? { status } : null });
  const o = order([e('a', 'Water', 'improving', 1), e('b', 'Water', 'getting worse', 5), e('c', 'Food', 'getting worse', 9), e('d', 'Other', 'getting worse', 1), e('f', 'Food', 'getting worse', 2, null), e('g', 'Food', 'getting worse', 3)], { failed: { g: { n: 3, at: new Date().toISOString() } } }).map(x => x.id);
  assert.deepEqual(o, ['b', 'c', 'a']);   // worsening first, one domain at a time, no direction / Other / repeated failures
});
test('a solution page leads with the plan and keeps the red team out of the main view', () => {
  const cat = buildCatalog({ problems: null, solutions: SOLUTIONS }), s = cat.sols.find(x => x.id === 'smartphones-for-women');
  assert.ok(s.plan, 'the worked example has a plan');
  const html = solutionPage(s, cat, 'https://x.test');
  const text = html.replace(/<details[\s\S]*?<\/details>/g, '');
  assert.match(text, /Implementation plan/); assert.match(text, /Who pays/); assert.match(text, /Law and policy/); assert.match(text, /Unit cost/); assert.match(text, /First steps/);
  assert.ok(text.indexOf('Implementation plan') < text.indexOf('Where it works'));
  assert.doesNotMatch(text, /red team|What would change your mind|Common belief/i);
});
test('an entry with no plan says so instead of showing padding', () => {
  const cat = buildCatalog({ problems: null, solutions: SOLUTIONS }), s = cat.sols.find(x => !x.plan);
  assert.match(solutionPage(s, cat, 'https://x.test'), /No implementation plan yet/);
});
test('a backfill needs only the channel and the plan; design words are normalised, not refused', () => {
  const full = JSON.parse(good()), slim = JSON.stringify({ delivery_channel: full.delivery_channel, plan: full.plan });
  const r = checkPlan(slim, { ...ctx, backfill: true }); assert.ok(r.ok, r.why); assert.equal(r.entry.plan.steps.length, 3);
  assert.equal(checkPlan(JSON.stringify({ delivery_channel: full.delivery_channel, plan: { ...full.plan, steps: [] } }), { ...ctx, backfill: true }).ok, false);
  assert.ok(checkPlan(merge({ design: 'Randomised controlled trial', verdict: 'Works' }), ctx).ok);
});
test('a refused draft is mended one part at a time and judged again by the same gate', () => {
  const j = JSON.parse(planWith({ unit_cost: { usd: 0 }, service: [a('Local health workers')] }));
  let r = checkPlan(JSON.stringify(j), ctx); assert.equal(r.ok, false); assert.equal(sectionOf(r.why), 'plan.service');
  assert.match(buildRepairPrompt(ctx.problem, { intervention: 'x' }, 'plan.service', j.plan.service, r.why), /category/);
  assert.ok(applyRepair(j, 'plan.service', parseJson('Here you go: ```json\n{"service":[{"name":"M-Pesa agents","role":"activation and data bundles","where":"Kenya","status":"scaled","basis":"knowledge"}]}\n```')));
  r = checkPlan(JSON.stringify(j), ctx); assert.equal(sectionOf(r.why), 'plan.unit_cost');
  assert.ok(applyRepair(j, 'plan.unit_cost', parseJson('{"usd":55,"per":"per woman reached","basis":"estimate: 40 USD handset + 15 USD data","year":2024}')));
  assert.ok(checkPlan(JSON.stringify(j), ctx).ok);
  for (const [w, sec] of [['each payer needs a named payer, a share and a mechanism', 'plan.payers'], ['each law_policy entry needs a change', 'plan.law_policy'], ['plan.steps needs at least three dated steps', 'plan.steps'], ['field works_where is missing or too short', 'works_where'], ['padding phrase "holistic" carries no action', null]]) assert.equal(sectionOf(w), sec, w);
  for (const k of Object.keys(SHAPES)) assert.ok(SHAPES[k]);
  assert.equal(applyRepair(j, 'plan.steps', parseJson('sorry')), false);
});
test('evidence is mended in code: a figure the abstract lacks is dropped, and the abstract is quoted when nothing is left', () => {
  const j = mendEvidence({ evidence: [{ source: 0, finding: 'Spending rose by 57% everywhere.' }, { source: 4, finding: 'not a given source at all' }], plan: { already_doing: [{ source: 9 }], makers: [{ basis: 7 }] } }, hits);
  assert.equal(j.evidence.length, 1); assert.ok(hits[0].abstract.startsWith(j.evidence[0].finding)); assert.equal(j.plan.already_doing[0].source, null); assert.equal(j.plan.makers[0].basis, 'knowledge');
  assert.equal(mendEvidence({ evidence: [{ source: 0, finding: 'Women spent 20% more with a handset.' }] }, hits).evidence[0].finding, 'Women spent 20% more with a handset.');
});
