// SPDX-License-Identifier: LicenseRef-Ultrastable-USL-1.0
// Copyright (c) 2026 Rowan Brad Quni-Gudzinas. Non-commercial use free; commercial use requires a license. See LICENSE.
// PLAN-1 view: the implementation plan is the first thing an entry shows. Built only from the kit. The gate that decides what may be shown is ps/plan.js.
import * as ui from './kit/index.js';
const { esc } = ui;
const check = a => `https://duckduckgo.com/?q=${encodeURIComponent(a.name + ' ' + (a.where || ''))}`;
const tone = st => st === 'scaled' ? 'ok' : st === 'piloting' ? 'info' : 'warn';
const who = (label, rows) => rows.map(a => [label, `<b>${esc(a.name)}</b>${a.basis === 'knowledge' ? ` <a class="m" href="${esc(check(a))}">confirm</a>` : ''}`, esc(a.role), esc(a.where), ui.badge(a.status, tone(a.status))]);
export const money = u => `USD ${u.usd >= 100 ? Math.round(u.usd).toLocaleString('en-US') : u.usd} ${u.per}`;

export function planBlock(s) {
  const p = s.plan;
  if (!p) return ui.callout({ tone: 'warn', title: 'No implementation plan yet', body: '<p>This entry has evidence but not yet a plan naming who makes, distributes and pays for it, and which law changes. The plan loop writes one and rejects any draft that lacks those names (gate: <code>ps/plan.js</code>).</p>' });
  const t = (caption, head, rows) => ui.table({ caption, head, rows });
  const people = t('Who does what', ['Part', 'Who', 'Does what', 'Where', 'Status'], [...who('Makes or supplies', p.makers), ...who('Distributes', p.distributors), ...who('Provides the service', p.service)]);
  const pay = t('Who pays', ['Payer', 'Share', 'How the money moves'], p.payers.map(x => [esc(x.payer), esc(x.share), esc(x.mechanism)])) + `<p><b>Unit cost:</b> ${esc(money(p.unit_cost))}${p.unit_cost.year ? ` (${esc(p.unit_cost.year)})` : ''}. <span class="m">${esc(p.unit_cost.basis)}</span></p>`;
  const law = t('Law and policy', ['What must change', 'Who changes it', 'Instrument', 'Status'], p.law_policy.map(l => [esc(l.change), esc(l.authority), esc(l.instrument), ui.badge(l.status, l.status === 'needed' ? 'warn' : 'ok')]));
  const doing = ui.list(p.already_doing.map(a => `<b>${esc(a.name)}</b>, ${esc(a.where)}: ${esc(a.what)}`));
  const steps = `<ol class="list">${p.steps.map(x => `<li><b>${esc(x.when)}</b>: ${esc(x.action)} <span class="m">Owner: ${esc(x.owner)}</span></li>`).join('')}</ol>`;
  const unconfirmed = [...p.makers, ...p.distributors, ...p.service].some(a => a.basis === 'knowledge');
  return `${people}${pay}${law}<h3>Already doing it</h3>${doing}<h3>First steps</h3>${steps}<p class="m s">Effect figures come from the cited sources and were checked against their abstracts. ${unconfirmed ? 'Names marked <i>confirm</i>, prices and legal status come from the drafting model\'s general knowledge, not from a source, and have not been checked; confirm before relying on them. ' : ''}${p.drafted_by ? `${esc(p.drafted_by)}. ` : ''}A draft lacking named actors for supply, distribution, service, financing and law is rejected by the gate.</p>`;
}

export const planKeys = s => !s.plan ? [] : [`<b>Who pays:</b> ${esc(s.plan.payers.map(x => x.payer).join('; '))}. Unit cost ${esc(money(s.plan.unit_cost))}.`,
  `<b>Law or policy to change:</b> ${esc(s.plan.law_policy[0].change)} (${esc(s.plan.law_policy[0].authority)}).`, `<b>First step:</b> ${esc(s.plan.steps[0].action)} (${esc(s.plan.steps[0].owner)}, ${esc(s.plan.steps[0].when)}).`];
