// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
// PLAN-1: every catalogue entry is an implementation plan. A model drafts ONE plan as JSON (this file builds the prompt); this file is the quality gate and
// refuses a draft that lacks named actors for supply, distribution and service, who pays at what unit cost, the law or policy that must change and who
// changes it, who already does it, and dated first steps with an owner. Effect figures must appear in the abstract of the source they name. Operating facts
// (who, how much, which law) that no abstract carries are allowed only when marked basis "knowledge"; the page then says "from model knowledge, confirm",
// never presents them as checked. Pure: `fetch` and the model are arguments of tools/growplan.mjs.
export const nums = t => [...new Set(String(t).match(/\d+(?:[.,]\d+)?/g) || [])];
const DESIGNS = ['review', 'trial', 'observational', 'guidance'], VERDICTS = ['works', 'mixed', 'limited'], STATUS = ['scaled', 'piloting', 'proposed'];
const SCALE_RE = /(scale[- ]?up|scaled|national|nationwide|programme|program\b|routine|implementation|rollout|roll-out)/i;
// A name must identify an organisation, programme, law or office; a category of actor is not a name.
export const GENERIC = /^(the |a |an |all |various |relevant |local |national |regional |international |concerned |appropriate |respective |public |private |governmental )*(governments?|ministr(y|ies)|authorit(y|ies)|stakeholders?|policy ?makers?|ngos?|non-?governmental organi[sz]ations?|donors?|partners?|communit(y|ies)|private sector|health( care|care)? (workers?|providers?|facilit(y|ies)|systems?)|organi[sz]ations?|agenc(y|ies)|institutions?|sector|bod(y|ies)|manufacturers?|suppliers?|distributors?|companies|firms|businesses|providers?|officials?|leaders?|experts?|researchers?|schools?|hospitals?|clinics?)$/i;
// Padding that carries no action. Matched anywhere in the plan's own words.
export const FLUFF = /\b(red[- ]team|how would it feel|synerg\w*|holistic\w*|multi-?stakeholder|stakeholder (engagement|buy-in|consultation)|capacity[- ]building|raise awareness|awareness[- ]raising|ensure sustainability|paradigm|game[- ]chang\w*|foster collaboration|leverag\w+ (the )?(power|potential)|empower\w* communities)\b/i;
export const bucket = usd => usd <= 20 ? 'low' : usd <= 200 ? 'medium' : 'high';
const str = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;
const arr = (v, min) => Array.isArray(v) && v.length >= min;

export function buildCandidatePrompt(problem) {
  return `You are choosing what to propose for a catalogue of practical solutions. Problem: "${problem.title}" (domain: ${problem.domain || 'unspecified'}${problem.unit ? '; measured as ' + problem.unit : ''}${problem.lower === true ? '; lower is better' : problem.lower === false ? '; higher is better' : ''}).
If this is only a statistic with no intervention that could move it (for example a count of people in a category, or an accounting aggregate), say so. Otherwise name up to 3 concrete interventions that real programmes have delivered, best-evidenced and most implementable first.
Answer with one JSON object and nothing else:
{"tractable":true|false,"why_not":"if not tractable, one sentence","candidates":[{"intervention":"specific named intervention","search":"4 to 8 words an academic search would match: intervention + outcome, no punctuation"}]}`;
}

const EXAMPLE = `{"id":"subsidised-handsets-for-women","title":"Make a first phone affordable for low-income women through operator-financed handset credit","problem_id":"internet","claim":"One sentence naming the change and its size, with a figure only if a source states it.","design":"trial","verdict":"mixed",
"evidence":[{"source":0,"finding":"what the source found, with its own figures"}],"works_where":"where the evidence comes from",
"delivery_channel":"the existing channel that carries it, for example operator agent shops",
"plan":{"makers":[{"name":"Samsung Electronics","role":"manufactures entry-level Android handsets","where":"Vietnam and India factories, shipped to East Africa","status":"scaled","basis":"knowledge"}],
"distributors":[{"name":"Safaricom retail and agent network","role":"sells and registers handsets and SIMs in shops and kiosks","where":"Kenya","status":"scaled","basis":"knowledge"}],
"service":[{"name":"Safaricom customer care and M-Pesa agents","role":"activation, data plans, repair referrals, mobile-money set-up","where":"Kenya","status":"scaled","basis":"knowledge"}],
"payers":[{"payer":"the operator, recouped from airtime","share":"handset cost spread over 12 months","mechanism":"device financing against airtime top-ups"},{"payer":"a national universal service fund","share":"deposit for the poorest households","mechanism":"output-based subsidy paid on verified activation"}],
"unit_cost":{"usd":45,"per":"per woman reached, handset plus first year of data","basis":"estimate: 30 USD entry handset + 15 USD data over a year","year":2024},
"law_policy":[{"change":"Cut import duty and excise on entry-level smartphones","authority":"the finance ministry, through the annual finance act, with the revenue authority","instrument":"finance act amendment","status":"needed"},{"change":"Allow a basic digital ID or community attestation for SIM registration","authority":"the communications regulator","instrument":"SIM registration regulation","status":"needed"}],
"already_doing":[{"name":"GSMA Connected Women","where":"operators in 30+ countries","what":"commitment programme to close the mobile gender gap","source":null}],
"steps":[{"when":"months 0-3","action":"Ask the regulator to confirm the universal service fund may subsidise handsets","owner":"operator regulatory team"},{"when":"months 3-9","action":"Pilot handset credit in 40 agent shops in two counties, women only, repayment through airtime","owner":"operator product team"},{"when":"months 9-18","action":"Compare 12-month ownership and use against matched shops; extend where retention beats 60%","owner":"independent evaluator"}]},
"first_test":"a small first test","limits":"what the evidence does not show"}`;

export function buildPlanPrompt(problem, candidate, hits, backfill = false) {
  return `${backfill ? 'The entry already has its title, claim and evidence; write only its plan. Leave out id, title, claim, design, verdict, evidence, works_where, first_test and limits: answer {"delivery_channel":...,"plan":{...}}.\n' : ''}You write ONE implementation plan for a catalogue that implementers (governments, funders, operators, NGOs) will act on. Problem: "${problem.title}" (${problem.domain || 'unspecified'}). Intervention: "${candidate.intervention}".
An implementer must be able to see: who makes or supplies it, who distributes it, who provides the service, who pays and the unit cost in US dollars, which law or policy must change and which named office changes it, who already does this, and the first steps with an owner and a time.
Rules. Name real organisations, programmes, laws or offices; never a category such as "governments", "NGOs" or "stakeholders". Effect figures (deaths averted, percent change) may come ONLY from the SOURCES and must appear in the abstract of the source you name. Operating facts the sources do not carry (who manufactures, usual prices, which law) you may give from your own knowledge with "basis":"knowledge"; use "basis":N for a source index. If you do not know a real name, leave that list out rather than invent one. State a legal change as "needed", "in force somewhere" or "none needed" with the named authority. No padding: no awareness-raising, capacity-building, holistic or stakeholder-engagement sentences.
Required fields, all of them, every time: each actor {name, role, where, status: scaled|piloting|proposed, basis: "knowledge" or a source number}; each payer {payer, share, mechanism}; unit_cost {usd (a number), per, basis: either "source N" or "estimate: 40 USD handset + 15 USD data" with at least two numbers, year}; each law_policy {change, authority (a named office), instrument, status: needed|in force somewhere|none needed}; each already_doing {name, where, what, source: number or null}; at least three steps {when, action, owner (a named organisation)} with three different time windows. A category such as "local health workers" or "governments" is not a name: name the programme or organisation (for example a national community health worker programme by its name).
Answer with one JSON object and nothing else, in this shape (example, for a different problem):
${EXAMPLE}
SOURCES:
${hits.map((h, i) => `[${i}] ${h.title} (${h.year || 'n.d.'}) ${h.url}\nAbstract: ${h.abstract}`).join('\n')}`;
}

const actorErr = (a, k, hits) => {
  if (!a || !str(a.name, 3) || GENERIC.test(a.name.trim())) return `${k}: "${a && a.name}" is a category, not a named actor`;
  if (!str(a.role, 12)) return `${k}: ${a.name} has no role`;
  if (!str(a.where, 3)) return `${k}: ${a.name} has no place`;
  if (!STATUS.includes(a.status)) return `${k}: ${a.name} status must be one of ${STATUS.join('/')}`;
  if (!(a.basis === 'knowledge' || (Number.isInteger(a.basis) && hits[a.basis]))) return `${k}: ${a.name} basis must be "knowledge" or a source index`;
  return null;
};

// Returns { ok, plan, why }. The plan is the cleaned object stored in data/plans.json.
export function checkPlan(text, { problem, hits, ids = [], backfill = false }) {
  let j; try { j = JSON.parse((/\{[\s\S]*\}/.exec(String(text).replace(/^```(?:json)?|```$/gm, '')) || [''])[0]); } catch { return { ok: false, why: 'the answer was not JSON' }; }
  const bad = why => ({ ok: false, why });
  // a backfill adds a plan to an entry that already has its title, claim, evidence, design and verdict: only the delivery channel and the plan are asked for
  if (!backfill) {
    const w = x => String(x || '').toLowerCase();
    j.design = /review|meta/.test(w(j.design)) ? 'review' : /trial|rct|random/.test(w(j.design)) ? 'trial' : /observ|cohort|case/.test(w(j.design)) ? 'observational' : /guid|expert|recommend/.test(w(j.design)) ? 'guidance' : w(j.design).trim();
    j.verdict = /^(works|effective|positive)/.test(w(j.verdict)) ? 'works' : /mixed|contested|uncertain/.test(w(j.verdict)) ? 'mixed' : /limited|weak|little|no effect/.test(w(j.verdict)) ? 'limited' : w(j.verdict).trim();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(j.id || '') || j.id.length > 48) return bad('id is not a short kebab-case slug');
    if (ids.includes(j.id)) return bad('id already in the catalogue');
    for (const k of ['title', 'claim', 'works_where', 'first_test', 'limits']) if (!str(j[k], 12)) return bad(`field ${k} is missing or too short`);
    if (!DESIGNS.includes(j.design) || !VERDICTS.includes(j.verdict)) return bad(`design (${j.design}) or verdict (${j.verdict}) is not one of review|trial|observational|guidance and works|mixed|limited`);
  }
  if (!str(j.delivery_channel, 12)) return bad('field delivery_channel is missing or too short');
  if (!backfill && !arr(j.evidence, 1)) return bad('no evidence');
  const evidence = [];
  for (const e of backfill ? [] : j.evidence) {
    const h = hits[Number(e && e.source)]; if (!h || !str(e.finding, 12)) return bad('evidence names a source that was not given');
    const miss = nums(e.finding).filter(n => !nums(h.abstract).includes(n)); if (miss.length) return bad(`figure(s) ${miss.join(', ')} are not in the abstract of source ${e.source}`);
    evidence.push({ src: `${h.title} (${h.year || 'n.d.'}), ${h.url}`, finding: e.finding.trim() });
  }
  const p = j.plan || {};
  for (const [k, label] of [['makers', 'who makes or supplies it'], ['distributors', 'who distributes it'], ['service', 'who provides the service']]) {
    if (!arr(p[k], 1)) return bad(`plan.${k} (${label}) needs at least one named actor`);
    for (const a of p[k]) { const e = actorErr(a, k, hits); if (e) return bad(e); }
  }
  if (!arr(p.payers, 1)) return bad('plan.payers (who pays) needs at least one payer');
  for (const x of p.payers) if (!str(x.payer, 4) || GENERIC.test(x.payer.trim()) || !str(x.mechanism, 12) || !str(x.share, 4)) return bad('each payer needs a named payer, a share and a mechanism');
  const u = p.unit_cost || {};
  if (!(Number(u.usd) > 0) || !str(u.per, 6) || !str(u.basis, 12)) return bad('unit_cost needs usd > 0, what it is per, and a basis');
  const src = /^source (\d+)/i.exec(u.basis);
  if (src) { const h = hits[Number(src[1])]; if (!h || !nums(h.abstract).includes(String(u.usd))) return bad(`unit cost ${u.usd} is not in the abstract of ${u.basis}`); }
  else if (!/^estimate/i.test(u.basis) || nums(u.basis).length < 2) return bad('a unit cost not taken from a source must be "estimate:" with the arithmetic (at least two numbers)');
  if (!arr(p.law_policy, 1)) return bad('plan.law_policy needs at least one entry (a change, or "none needed" with the authority)');
  for (const l of p.law_policy) {
    if (!str(l.change, 12) || !str(l.authority, 6) || GENERIC.test(String(l.authority).trim()) || !str(l.instrument, 4) || !['needed', 'in force somewhere', 'none needed'].includes(l.status)) return bad('each law_policy entry needs a change, a named authority, an instrument and a status of needed / in force somewhere / none needed');
  }
  if (!arr(p.already_doing, 1)) return bad('plan.already_doing needs at least one real programme or organisation already doing this');
  for (const a of p.already_doing) {
    if (!str(a.name, 3) || GENERIC.test(a.name.trim()) || !str(a.where, 3) || !str(a.what, 12)) return bad('already_doing entries need a name, a place and what they do');
    if (a.source != null && !hits[Number(a.source)]) return bad('already_doing names a source that was not given');
  }
  if (!arr(p.steps, 3)) return bad('plan.steps needs at least three dated steps');
  if (new Set(p.steps.map(s => s && s.when)).size < 3) return bad('steps need three different time windows');
  for (const s of p.steps) if (!str(s.when, 4) || !str(s.action, 20) || !str(s.owner, 4) || GENERIC.test(s.owner.trim())) return bad('each step needs a time window, an action and a named owner');
  const all = JSON.stringify([j.title, j.claim, p]);
  const f = FLUFF.exec(all); if (f) return bad(`padding phrase "${f[0]}" carries no action`);
  // implementability facts are derived here from the plan, never accepted from the model
  const scaledSrc = p.already_doing.some(a => a.source != null && SCALE_RE.test(hits[Number(a.source)].abstract));
  const scaled = [...p.makers, ...p.distributors, ...p.service].some(a => a.status === 'scaled') || scaledSrc;
  const piloting = [...p.makers, ...p.distributors, ...p.service].some(a => a.status === 'piloting');
  const adoption = scaled && (scaledSrc || p.already_doing.length) ? 'scaled' : piloting || p.already_doing.length ? 'piloted' : 'trial-only';
  const impl = { cost: bucket(Number(u.usd)), cost_note: `about USD ${u.usd} ${u.per}`, adoption, channel: j.delivery_channel.trim(), actors: [...new Set([...p.law_policy.map(l => l.authority), ...p.payers.map(x => x.payer)])].join('; ').slice(0, 300) };
  const names = a => a.map(x => ({ name: x.name.trim(), role: x.role.trim(), where: x.where.trim(), status: x.status, basis: x.basis }));
  const plan = { makers: names(p.makers), distributors: names(p.distributors), service: names(p.service),
    payers: p.payers.map(x => ({ payer: x.payer.trim(), share: x.share.trim(), mechanism: x.mechanism.trim() })),
    unit_cost: { usd: Number(u.usd), per: u.per.trim(), basis: u.basis.trim(), year: Number(u.year) || null },
    law_policy: p.law_policy.map(l => ({ change: l.change.trim(), authority: l.authority.trim(), instrument: l.instrument.trim(), status: l.status })),
    already_doing: p.already_doing.map(a => ({ name: a.name.trim(), where: a.where.trim(), what: a.what.trim(), source: a.source == null ? null : Number(a.source) })),
    steps: p.steps.map(s => ({ when: s.when.trim(), action: s.action.trim(), owner: s.owner.trim() })) };
  if (backfill) return { ok: true, plan, impl, entry: { plan, plan_sources: hits.filter(h => h.doi).map(h => ({ title: h.title, year: h.year, url: h.url })) } };
  const entry = { id: j.id, design: j.design, verdict: j.verdict, checks: [], problem_ids: [problem.id], verified: 'not yet checked against the source', problem: problem.title, domain: problem.domain || null, title: j.title.trim(), claim: j.claim.trim(),
    evidence, works_where: j.works_where.trim(), takes: plan.steps.map(s => `${s.when}: ${s.action}`).join(' '), who: [...new Set([...plan.law_policy.map(l => l.authority), ...plan.payers.map(x => x.payer)])].join('; '), first_test: j.first_test.trim(), limits: j.limits.trim(), plan, plan_sources: hits.map(h => ({ title: h.title, year: h.year, url: h.url })) };
  return { ok: true, entry, impl };
}

// Which problem to work on next. Not chosen by hand: an indicator with no direction or in the "Other" domain is skipped; the rest are ordered by
// a tractability reading (worsening beats improving, a world figure beats none), then by the scan's own rank, one per domain per round so one domain cannot crowd out the rest.
export function order(entries, { failed = {}, solved = new Set(), now = Date.now(), coolHours = 20, maxFails = 3 } = {}) {
  const ok = entries.filter(e => !solved.has(e.id) && e.lower !== null && e.domain !== 'Other' && !(failed[e.id] && (failed[e.id].n >= maxFails || now - Date.parse(failed[e.id].at) < coolHours * 36e5)));
  const w = e => (e.m && e.m.status === 'getting worse' ? 0 : e.m && e.m.status === 'stalled' ? 1 : e.m ? 2 : 3);
  const byDomain = new Map();
  for (const e of [...ok].sort((a, b) => w(a) - w(b) || (a.rank ?? 1e9) - (b.rank ?? 1e9))) { if (!byDomain.has(e.domain)) byDomain.set(e.domain, []); byDomain.get(e.domain).push(e); }
  const out = [], lists = [...byDomain.values()];
  for (let i = 0; lists.some(l => l[i]); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}
