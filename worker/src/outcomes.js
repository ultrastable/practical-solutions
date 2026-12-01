// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
// OUTCOMES-FEED-1: the tenant's own goals, served live for the core's program, project and portfolio managers (core foundation/outcomewatch.py).
// The numbers are computed from the same catalogue the home page renders, so the feed cannot say anything the page does not. Core judges movement over time.
import { problemCounts } from './catalogue-pages.js';

export function outcomes(c, now = Date.now()) {
  const pc = problemCounts(c);
  return {
    tenant: 'ps', at: new Date(now).toISOString(),
    metrics: [
      { id: 'solutions', value: c.sols.length, direction: 'up' },
      { id: 'ready_to_implement', value: c.sols.filter(s => s.impl && s.impl.score >= 7).length, direction: 'up' },
      { id: 'problems_with_evidence_entry', value: pc.curated, direction: 'up' },
      { id: 'problems_seeking_solution', value: pc.sought, direction: 'down', goal: 0 },
    ],
  };
}
