// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
// BENEFIT-1: the human-benefit screen scores in batches, respects its call cap and rate-limit stop, and low scores drop out of the ranking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { screen, parse, passes } from '../ps/benefit.js';
import { rank } from '../ps/problemscan.js';

const mk = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, title: 'Indicator ' + i, published: '2026-01-01', m: { pace: 0.1 - i * 0.01 } }));
const fakeLlm = scores => async ({ prompt }) => ({ ok: true, route: 'github-models', model: 'm', text: JSON.stringify([...prompt.matchAll(/"id":"(p\d+)"/g)].map(x => ({ id: x[1], s: scores[x[1]] ?? 2, why: 'x' }))) });

test('parse keeps only asked-for ids with integer scores 0-3', () => {
  const m = parse('noise [{"id":"a","s":3,"why":"w"},{"id":"zz","s":1},{"id":"b","s":9}] tail', new Set(['a', 'b']));
  assert.deepEqual([...m.keys()], ['a']);
  assert.equal(parse('not json', new Set(['a'])).size, 0);
});
test('screen scores entries, demotes low scores from the ranking, and caps calls', async () => {
  const es = mk(60); let slept = 0;
  const rep = await screen({ entries: es, llm: fakeLlm({ p1: 0, p2: 1 }), sleep: async () => { slept++; }, limits: { batch: 25, max_calls: 2 } });
  assert.equal(rep.calls, 2); assert.equal(rep.screened, 50); assert.equal(rep.demoted, 2); assert.equal(slept, 1);
  assert.equal(passes(es[1]), false); assert.equal(passes(es[55]), true);
  const r = rank(es), byId = Object.fromEntries(r.map(x => [x.id, x.rank]));
  assert.equal(byId.p1, null); assert.equal(byId.p2, null); assert.equal(byId.p0, 1);
});
test('a failed route stops the run and changes nothing', async () => {
  const es = mk(30), rep = await screen({ entries: es, llm: async () => ({ ok: false, tried: ['github-models HTTP 429'] }), sleep: async () => {} });
  assert.equal(rep.calls, 1); assert.match(rep.stopped, /429/); assert.ok(es.every(e => !e.b));
});
