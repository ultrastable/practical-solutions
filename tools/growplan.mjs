#!/usr/bin/env node
// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
// PLAN-1 generation loop. Each run (1) writes a plan for entries that have none (the backfill), then (2) proposes a plan for problems that have no solution at all,
// in the order ps/plan.js `order` gives. A model names the candidate interventions, real sources are searched for each (Europe PMC, DOI resolved at Crossref), a model
// drafts the plan, and ps/plan.js refuses any draft that lacks named actors, a unit cost, the law to change, who already does it or dated steps. One refusal reason is
// fed back for one retry. Writes data/plans.json (what the site reads) and ledger/plans.json (attempts, declines). Tests run before anything is kept.
// Usage: node tools/growplan.mjs [--max N] [--seconds S] [--problem ID] [--backfill-only] [--dry]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SOLUTIONS } from '../worker/src/solutions.js';
import { SCAN } from '../worker/src/problem-scan.gen.js';
import { PROBLEMS } from '../worker/src/problems.js';
import { complete } from '../ps/llm.js';
import { buildCandidatePrompt, buildPlanPrompt, checkPlan, order, sectionOf, buildRepairPrompt, applyRepair, parseJson, mendEvidence } from '../ps/plan.js';
const root = new URL('..', import.meta.url).pathname, env = process.env, args = process.argv.slice(2), flag = n => args.includes(n), val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const MAX = Number(val('--max', 3)), SECONDS = Number(val('--seconds', 420)), dry = flag('--dry'), started = Date.now();
// a refused problem is retried after COOL_H hours, at most MAX_FAILS times in a row; each success clears its count
const COOL_H = 6, MAX_FAILS = 6;
const DATA = root + 'data/plans.json', LEDGER = root + 'ledger/plans.json';
const data = JSON.parse(readFileSync(DATA, 'utf8')); data.plans ||= {}; data.solutions ||= []; data.impl ||= {};
const led = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : { schema: 'ps-plans-ledger/1', failed: {}, declined: {}, added: [], backfilled: [] };
const secrets = { GITHUB_MODELS_TOKEN: env.GITHUB_TOKEN, PS_LLM_URL: env.PS_LLM_URL, ACTIONS_ID_TOKEN_REQUEST_URL: env.ACTIONS_ID_TOKEN_REQUEST_URL, ACTIONS_ID_TOKEN_REQUEST_TOKEN: env.ACTIONS_ID_TOKEN_REQUEST_TOKEN, ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY };
const sh = (c, a) => execFileSync(c, a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const save = () => { led.at = new Date().toISOString(); writeFileSync(LEDGER, JSON.stringify(led, null, 1) + '\n'); if (!dry) writeFileSync(DATA, JSON.stringify(data, null, 1) + '\n'); };
const left = () => Date.now() - started < SECONDS * 1000;
const fail = (id, why) => { const f = led.failed[id] || { n: 0 }; led.failed[id] = { n: f.n + 1, at: new Date().toISOString(), why: String(why).slice(0, 400) }; console.log(JSON.stringify({ plan: 'failed', id, why })); };
const clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const J = async (url, f = fetch) => { try { const r = await f(url, { headers: { accept: 'application/json', 'user-agent': 'practical-solutions plan loop (public reader)' } }); return r.ok ? await r.json() : null; } catch { return null; } };

// Real papers for one intervention: Europe PMC with abstract, DOI resolved at Crossref. Reviews and trials first (sorted by citations).
export async function sources(q) {
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`(${q}) AND HAS_ABSTRACT:y AND (FIRST_PDATE:[2008-01-01 TO 2026-12-31])`)}&resultType=core&pageSize=10&format=json&sort=CITED desc`;
  const res = ((await J(url)) || {}).resultList?.result || [], hits = [];
  for (const x of res) {
    if (hits.length >= 3) break;
    const abstract = clean(x.abstractText), doi = x.doi && String(x.doi).trim(); if (!doi || !abstract || !x.title) continue;
    if (!(await J(`https://api.crossref.org/works/${encodeURIComponent(doi)}`))) continue;
    hits.push({ title: clean(x.title).replace(/\.$/, ''), year: Number(x.pubYear) || null, doi, url: `https://doi.org/${doi}`, abstract: abstract.slice(0, 900) });
  }
  return hits;
}
const ask = async (prompt, maxTokens) => { const r = await complete({ secrets, prompt, maxTokens }); return r.ok ? r : null; };
// One full draft, then the refused part is mended by a small call and the whole draft is judged again by the same gate (ps/plan.js), up to REPAIRS times.
const REPAIRS = 6;
async function draft(problem, cand, hits, ids, backfill = false) {
  let j, model, why = 'no model route answered';
  for (let i = 0; i < 2 && !j; i++) { const a = await ask(buildPlanPrompt(problem, cand, hits, backfill), 3500); if (!a) return { ok: false, why }; model = a.model; const v = parseJson(a.text); if (v && typeof v === 'object' && !Array.isArray(v)) j = v; else why = 'the answer was not JSON'; }
  if (!j) return { ok: false, why };
  const seen = {};
  for (let i = 0; i <= REPAIRS; i++) {
    if (!backfill) mendEvidence(j, hits); else mendEvidence({ ...j, evidence: [] }, hits);
    if (!backfill && ids.includes(j.id)) j.id = `${j.id}-${problem.id}`.slice(0, 48).replace(/-$/, '');
    const r = checkPlan(JSON.stringify(j), { problem, hits, ids, backfill }); if (r.ok) return { ...r, model, repairs: i };
    why = r.why; const sec = sectionOf(why); if (!sec || i === REPAIRS || !left() || (seen[sec] = (seen[sec] || 0) + 1) > 3) break;
    const a = await ask(buildRepairPrompt(problem, cand, sec, sec.startsWith('plan.') ? (j.plan || {})[sec.slice(5)] : j[sec], why), 1200); if (!a) break;
    if (!applyRepair(j, sec, parseJson(a.text), a.text)) break;
  }
  return { ok: false, why };
}
const ids = new Set([...SOLUTIONS.map(s => s.id), ...data.solutions.map(s => s.id)]);
const probOf = id => PROBLEMS.find(p => p.id === id) || SCAN.entries.find(e => e.id === id);
let done = 0;
const results = [];

// (1) backfill: an existing entry with evidence but no plan. Its own cited findings are source material beside whatever the search adds.
const pending = SOLUTIONS.filter(s => !s.plan && !data.plans[s.id]).filter(s => (led.failed[s.id] || { n: 0 }).n < MAX_FAILS && !(led.failed[s.id] && Date.now() - Date.parse(led.failed[s.id].at) < COOL_H * 36e5));
for (const s of val('--problem', null) ? [] : pending) {
  if (done >= (flag('--backfill-only') ? MAX : Math.max(1, MAX - 1)) || !left()) break;   // one slot per run stays free for a problem with no solution, so the homepage count of solutions moves while the backfill runs
  const pr = probOf((s.problem_ids || [])[0]) || { id: (s.problem_ids || ['x'])[0], title: s.problem, domain: '' };
  const own = (s.evidence || []).map(e => ({ title: e.src, year: null, url: (/https?:\/\/\S+/.exec(e.src) || [''])[0] || 'https://europepmc.org/search?query=' + encodeURIComponent(String(e.src).slice(0, 100)), abstract: e.finding }));
  const found = await sources(String(s.title).replace(/\([^)]*\)/g, ' ').replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 7).join(' '));
  const hits = [...found, ...own].slice(0, 5);
  const r = await draft({ ...pr, id: pr.id }, { intervention: s.title }, hits, [], true);
  if (!r.ok) { fail(s.id, 'backfill refused: ' + r.why); continue; }
  data.plans[s.id] = { plan: r.entry.plan, plan_sources: r.entry.plan_sources };
  led.backfilled.push({ id: s.id, at: new Date().toISOString(), model: r.model }); delete led.failed[s.id]; done++; results.push({ backfilled: s.id });
}

// (2) problems with no solution at all
if (!flag('--backfill-only') && done < MAX && left()) {
  const solved = new Set([...SOLUTIONS, ...data.solutions].flatMap(s => s.problem_ids || []));
  const failed = { ...led.failed }; for (const k of Object.keys(led.declined)) failed[k] = { n: 99, at: led.declined[k].at };
  const todo = val('--problem', null) ? [probOf(val('--problem'))].filter(Boolean) : order(SCAN.entries, { failed, solved, coolHours: COOL_H, maxFails: MAX_FAILS });
  for (const e of todo) {
    if (done >= MAX || !left()) break;
    const c = await ask(buildCandidatePrompt(e), 700); if (!c) { fail(e.id, 'no model route answered'); continue; }
    const j = parseJson(c.text); if (!j || typeof j !== 'object') { fail(e.id, 'candidate answer was not JSON'); continue; }
    if (j.tractable === false) { led.declined[e.id] = { at: new Date().toISOString(), why: String(j.why_not || 'not tractable').slice(0, 200) }; console.log(JSON.stringify({ plan: 'declined', id: e.id })); continue; }
    let ok = null, last = 'no candidate had usable sources';
    for (const cand of (j.candidates || []).slice(0, 3)) {
      if (!left()) break;
      const hits = await sources(String(cand.search || cand.intervention)); if (!hits.length) { last = `no usable source for "${cand.search}"`; continue; }
      const r = await draft(e, cand, hits, [...ids]); if (r.ok) { ok = r; break; } last = r.why;
    }
    if (!ok) { fail(e.id, last); continue; }
    data.solutions.push(ok.entry); data.impl[ok.entry.id] = ok.impl; ids.add(ok.entry.id);
    led.added.push({ id: ok.entry.id, problem: e.id, at: new Date().toISOString(), model: ok.model }); delete led.failed[e.id]; done++; results.push({ added: ok.entry.id, problem: e.id });
  }
}
save();
// The suite judges what the site would serve. If it fails with the whole run in place, each plan is tried on its own: those that pass are kept, the one
// that breaks a test is held back with the failing test's name, so one bad draft never costs the run's other plans.
const suite = () => { try { sh('node', ['--no-warnings', 'tools/content_dates.mjs']); sh('node', ['--no-warnings', 'tools/connections.mjs', '--links-only']); sh('npm', ['test']); return null; }
  catch (e) { const L = String(e.stdout || e.message).split('\n'); return L.flatMap((l, k) => /^not ok /.test(l) ? [l.trim(), ...L.slice(k + 1, k + 12).filter(x => /^\s+(error|message):/.test(x)).map(x => x.trim())] : []).slice(0, 6).join(' | ').slice(0, 500) || 'the suite failed with no test named'; } };
let kept = done;
if (!dry && done && suite()) {
  const full = JSON.parse(JSON.stringify(data)), base = JSON.parse(readFileSync(DATA, 'utf8'));
  sh('git', ['checkout', '--', 'data/plans.json', 'worker/src']); const good = JSON.parse(readFileSync(DATA, 'utf8'));
  for (const r of results) {
    const id = r.added || r.backfilled, trial = JSON.parse(JSON.stringify(good));
    if (r.added) { trial.solutions.push(full.solutions.find(x => x.id === id)); trial.impl[id] = full.impl[id]; } else trial.plans[id] = full.plans[id];
    writeFileSync(DATA, JSON.stringify(trial, null, 1) + '\n'); const why = suite();
    if (!why) { Object.assign(good, trial); continue; }
    kept--; r.held = why; fail(r.problem || id, 'held back by the test suite: ' + why);
    led.added = led.added.filter(a => a.id !== id); led.backfilled = led.backfilled.filter(a => a.id !== id);
  }
  writeFileSync(DATA, JSON.stringify(good, null, 1) + '\n'); const last = kept ? suite() : null;
  if (last) { sh('git', ['checkout', '--', 'data/plans.json', 'worker/src']); kept = 0; console.log(JSON.stringify({ plan: 'reverted', why: last })); }
  led.at = new Date().toISOString(); writeFileSync(LEDGER, JSON.stringify(led, null, 1) + '\n'); void base;
}
console.log(JSON.stringify({ plan: 'run', done, kept, results, failed: Object.keys(led.failed).length, pending_backfill: pending.length }));
if (!dry && done && !kept) process.exit(1);   // every plan of the run was held back: the run is red so the stall is visible to the watchers
