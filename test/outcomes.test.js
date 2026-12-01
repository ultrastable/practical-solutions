// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog } from '../worker/src/catalog.js';
import { SOLUTIONS } from '../worker/src/solutions.js';
import { problemCounts } from '../worker/src/catalogue-pages.js';
import { outcomes } from '../worker/src/outcomes.js';
import { displayed } from '../ps/countclaims.js';
import { home } from '../worker/src/pages.js';
const c = buildCatalog({ problems: null, solutions: SOLUTIONS });
test('the feed equals what the home page displays', () => {
  const f = outcomes(c, 0), m = Object.fromEntries(f.metrics.map(x => [x.id, x.value])), pc = problemCounts(c);
  const r = home(c, 'https://x.test'), shown = displayed(typeof r === 'string' ? r : r.body || r.html || JSON.stringify(r));
  assert.equal(m.solutions, c.sols.length);
  assert.equal(m.problems_seeking_solution, shown['problems still seeking a solution'].value);
  assert.equal(m.problems_with_evidence_entry, shown['problems with a full evidence entry'].value);
  assert.equal(m.problems_seeking_solution, pc.sought);
});
test('every metric has a numeric value and a direction core can judge', () => {
  for (const x of outcomes(c).metrics) { assert.equal(typeof x.value, 'number'); assert.ok(['up', 'down'].includes(x.direction)); }
});
