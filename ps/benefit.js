// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
// BENEFIT-1: the human-benefit quality filter. A model reads each published problem and scores whether it names a real loss or deprivation of
// human wellbeing that a practical solution could reduce (0 none, 1 weak, 2 clear, 3 severe). A problem scoring below MIN_SCORE keeps its entry
// but loses its rank, so it leaves the triage queue and the advocate queue. Free tier only: the model port in ps/llm.js (GitHub Models first),
// a hard cap on calls per run, a pause between calls, and a stop at the first rate-limit answer. Unscreened entries keep their rank until screened.
import { complete } from './llm.js';

export const MIN_SCORE = 2, SCREEN_VERSION = 'b1';
export const LIMITS = { batch: 25, max_calls: 12, pause_ms: 5000, max_tokens: 1200 };

export const passes = e => !e.b || e.b.s >= MIN_SCORE;

export function promptFor(batch) {
  return `You screen indicators from public statistics for a catalogue of practical solutions to pressing human problems.
For each indicator decide: does it name a real loss or deprivation of human wellbeing (life, health, nutrition, education, safety, income, dignity, a livable climate) that a practical intervention could reduce?
Score s: 0 = no (an accounting, administrative, demographic or statistical artefact, a count of institutions or a breakdown with no wellbeing at stake), 1 = weak or indirect, 2 = clear, 3 = severe and widespread.
Answer with only a JSON array, one object per indicator, in this form: [{"id":"<id>","s":0,"why":"<at most 12 words>"}]

${batch.map(e => JSON.stringify({ id: e.id, title: e.title, domain: e.domain || null })).join('\n')}`;
}

// Reads the model's answer; returns a Map id -> {s, why} for ids that were asked about, ignoring anything else.
export function parse(text, ids) {
  const out = new Map(), m = /\[[\s\S]*\]/.exec(String(text || ''));
  if (!m) return out;
  let arr; try { arr = JSON.parse(m[0]); } catch { return out; }
  for (const x of Array.isArray(arr) ? arr : []) {
    const s = Number(x && x.s);
    if (x && ids.has(x.id) && Number.isInteger(s) && s >= 0 && s <= 3) out.set(x.id, { s, why: String(x.why || '').slice(0, 120) });
  }
  return out;
}

// Screens the oldest-screened-first slice of published entries; mutates entries (sets e.b) and returns a report. Never throws.
export async function screen({ entries, secrets, fetch, now = () => new Date().toISOString(), sleep = ms => new Promise(r => setTimeout(r, ms)), limits = {}, llm = complete }) {
  const L = { ...LIMITS, ...limits }, at = now();
  const due = entries.filter(e => e.published && (!e.b || e.b.v !== SCREEN_VERSION)).sort((a, b) => String(a.b?.at || '').localeCompare(String(b.b?.at || '')) || a.id.localeCompare(b.id));
  const rep = { due: due.length, screened: 0, demoted: 0, calls: 0, unparsed: 0, stopped: null };
  for (let i = 0; i < L.max_calls && i * L.batch < due.length; i++) {
    const batch = due.slice(i * L.batch, (i + 1) * L.batch), ids = new Set(batch.map(e => e.id));
    if (i) await sleep(L.pause_ms);
    const r = await llm({ fetch, secrets, prompt: promptFor(batch), maxTokens: L.max_tokens }); rep.calls++;
    if (!r.ok) { rep.stopped = (r.tried || []).join('; ') || 'no route'; break; }
    const got = parse(r.text, ids);
    if (!got.size) { rep.unparsed++; continue; }
    for (const e of batch) { const g = got.get(e.id); if (!g) continue; e.b = { ...g, v: SCREEN_VERSION, at, model: r.model, route: r.route }; rep.screened++; if (g.s < MIN_SCORE) rep.demoted++; }
  }
  return rep;
}
