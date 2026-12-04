// Acceptance tests for Juno – Issues Dashboard, plus regression checks on the two earlier prototypes.
// Usage: serve 02-prototype on :8000, 02-prototype-simplified on :8001 and 02-prototype-dashboard on :8002, then
//   node 02-prototype-dashboard/tests/acceptance.cjs
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ORIG = 'http://127.0.0.1:8000/juno-prototype.html';
const SIMP = 'http://127.0.0.1:8001/';
const DASH = 'http://127.0.0.1:8002/';
const KEY = 'juno-dashboard-v1';
const repo = path.resolve(__dirname, '../..');
const results = [];
const check = (id, name, pass, detail = '') => results.push({ id, name, pass: !!pass, detail });
const SEV = ['Critical', 'High', 'Medium', 'Low', 'Unscored', 'Opportunity'];

async function newPage(browser, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  return page;
}
const state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const issueOrder = p => p.locator('.issue').evaluateAll(els => els.map(e => ({ id: e.id, sev: e.dataset.sev })));

(async () => {
  const browser = await chromium.launch();

  /* ---------- Earlier prototypes are unchanged and still work ---------- */
  for (const [id, f] of [['R1', '02-prototype/juno-prototype.html'], ['R2', '02-prototype-simplified/index.html']]) {
    const same = fs.readFileSync(path.join(repo, f)).equals(execSync('git show HEAD:' + f, { cwd: repo }));
    check(id, f + ' is byte-identical to the committed version', same);
  }
  for (const [id, url, sel] of [['R3', ORIG + '#briefing', 'main h1'], ['R4', SIMP, '#openQs']]) {
    const q = await newPage(browser);
    await q.goto(url);
    await q.waitForTimeout(200);
    check(id, url + ' still loads without errors', (await q.locator(sel).count()) === 1 && q.errors.length === 0, q.errors.join('; '));
  }

  /* ---------- Dashboard structure ---------- */
  const p = await newPage(browser);
  await p.goto(DASH);
  await p.waitForTimeout(300);
  check('D01', 'Title is “Juno – Issues Dashboard”', (await p.title()) === 'Juno – Issues Dashboard');
  const st0 = await state(p);
  const order = await issueOrder(p);
  check('D02', 'One combined issue per insight (8 for the PM)', order.length === 8, order.map(o => o.id).join(', '));
  const ranks = order.map(o => SEV.indexOf(o.sev));
  check('D03', 'Issues are ordered by priority risk, Critical first', ranks.every((r, i) => i === 0 || ranks[i - 1] <= r) && order[0].sev === 'Critical', order.map(o => o.sev).join(' > '));
  const scores = await p.locator('.issue').evaluateAll(els => els.map(e => [e.dataset.sev, +(e.querySelector('.tag')?.textContent.match(/(\d+)\/25/)?.[1] || 0)]));
  check('D04', 'Within a severity, higher risk score comes first', scores.every((s, i) => i === 0 || scores[i - 1][0] !== s[0] || scores[i - 1][1] >= s[1]));
  const per = await p.locator('.issue').evaluateAll(els => els.map(e => ({
    id: e.id, insight: !!e.querySelector('.lbl') && /Synthesized insight/.test(e.textContent), cite: !!e.querySelector('.cite'),
    btn: e.querySelectorAll('.ifoot [data-act=gen]').length, oq: /Open questions and escalations/.test(e.textContent), notes: /Notes · overnight, routed automatically/.test(e.textContent),
    lastIsFoot: e.lastElementChild.classList.contains('ifoot'),
  })));
  check('D05', 'Every issue combines insight, open questions and overnight notes, with citations', per.every(x => x.insight && x.cite && x.oq && x.notes), JSON.stringify(per.filter(x => !(x.insight && x.cite && x.oq && x.notes))));
  check('D06', 'Every issue ends with its own optional “Draft specification” button', per.every(x => x.btn === 1 && x.lastIsFoot));

  // Every open question / escalation from the previous version appears inside an issue.
  const other = await p.locator('h2', { hasText: 'Other open questions' }).count();
  const sp = await newPage(browser);
  await sp.goto(SIMP);
  await sp.evaluate(() => localStorage.clear());
  await sp.reload();
  const simpleQ = await sp.locator('#openQs li').count();
  const dashQ = await p.locator('.issue ul.oq li').count();
  const dashQText = await p.locator('.issue ul.oq li').allTextContents();
  const simpleQText = await sp.locator('#openQs li').allTextContents();
  check('D07', 'All open questions and escalations are carried into the issues, each exactly once', dashQ === simpleQ && other === 0 && simpleQText.every(t => dashQText.filter(d => d === t).length === 1), `simplified ${simpleQ}, dashboard ${dashQ}`);
  const insightTitles = await sp.locator('.card').filter({ hasText: 'Synthesizing insights' }).locator('li b').allTextContents();
  const dashTitles = await p.locator('.issue h2').allTextContents();
  check('D08', 'Every synthesized insight from the previous version appears as an issue', insightTitles.every(t => dashTitles.includes(t)), insightTitles.join(' | '));

  // Overnight notes sit on the right issue.
  const nightOn = async id => p.locator('#iss-dup #ev-' + id).count();
  check('D09', 'Overnight routing notes attach to the matching issue',
    (await nightOn('SLK-1006')) === 1 && (await nightOn('SLK-1007')) === 1 && (await p.locator('#iss-export #ev-SLK-1050').count()) === 1 &&
    (await p.locator('#iss-export #ev-SEC-21').count()) === 1 && (await p.locator('#iss-mobile #ev-SLK-1012').count()) === 1 &&
    (await p.locator('#iss-launch .night', { hasText: 'No activity' }).count()) === 1);
  const body = await p.locator('body').innerText();
  check('D10', 'Previous separate cards are folded in (no duplicate pillar, overnight or next-steps sections)',
    !/Synthesizing insights|Drafting specifications|Prioritizing risks|Recommended Next Steps|Overnight, routed automatically\n/.test(await p.locator('main > .card h2, main > section > h2, main .grid h2').allInnerTexts().then(a => a.join('\n'))) && (await p.locator('#nextSteps, #openQs').count()) === 0);
  check('D11', 'Time-saved metric and role switch retained', /Estimated PM time saved/.test(body) && (await p.locator('#p-pm, #p-eng').count()) === 2);

  /* ---------- Filters ---------- */
  await p.locator('[data-act=sevFilter][data-id=Critical]').click();
  const crit = await issueOrder(p);
  await p.locator('[data-act=sevFilter][data-id=High]').click();
  const high = await issueOrder(p);
  await p.locator('[data-act=sevFilter][data-id=All]').click();
  await p.check('#nightOnly');
  const night = await p.locator('.issue').evaluateAll(els => els.map(e => e.querySelectorAll('.night li').length));
  await p.uncheck('#nightOnly');
  check('D12', 'Risk filters and “Overnight activity only” show just the matching issues',
    crit.length > 0 && crit.every(o => o.sev === 'Critical') && high.length > 0 && high.every(o => o.sev === 'High') && night.length > 0 && night.length < 8 && night.every(n => n > 0) && (await p.locator('.issue').count()) === 8,
    `critical ${crit.length}, high ${high.length}, overnight ${night.length}`);

  /* ---------- Draft specification ---------- */
  await p.locator('#iss-launch [data-act=gen]').click();
  let st = await state(p);
  const spec = st.specs.find(s => s.insightId === 'INS-launch');
  check('D13', '“Draft specification” creates a draft for that issue only, labelled pending PM approval',
    st.specs.length === 1 && spec && spec.status === 'draft' && (await p.locator('#iss-launch .ifoot', { hasText: 'DRAFT — PENDING PM APPROVAL' }).count()) === 1 && (await p.locator('[data-act=gen]').count()) === 7);
  const viewOpen = await p.locator('#iss-launch .specbox').count();
  await p.locator('#iss-launch [data-act=specView]').click();
  const viewClosed = await p.locator('#iss-launch .specbox').count();
  check('D14', 'Drafted spec can be viewed and hidden in place, with its conflict flagged', viewOpen === 1 && viewClosed === 0 && spec.questions.some(q => /launch-date conflicts/.test(q)));
  check('D15', 'Spec draft is recorded in the audit trail', st.audit.some(a => a.action === 'Generated spec draft' && a.target === spec.id));

  /* ---------- Overnight response inside the issue ---------- */
  check('D16', 'PM cannot respond to on-call alerts', (await p.locator('[data-act=respond]').count()) === 0);
  await p.click('#p-eng');
  check('D17', 'Engineer cannot draft specs (button replaced by a lock note)', (await p.locator('[data-act=gen]').count()) === 0 && (await p.locator('.ifoot .lock').count()) > 0);
  check('D18', 'Engineer does not see the restricted pricing issue', !(await p.locator('.issue h2').allTextContents()).includes('2027 pricing tiers'));
  const escBefore = await p.locator('#iss-dup li', { hasText: 'Unresolved critical after-hours alert' }).count();
  await p.fill('#rat-SLK-1006', 'Alert cleared after 15 min; fix in PAY-142 already in progress.');
  await p.locator('#ev-SLK-1006 [data-v=none]').click();
  st = await state(p);
  const d = st.decisions.find(x => x.sources.includes('SLK-1006'));
  const escAfter = await p.locator('#iss-dup li', { hasText: 'Unresolved critical after-hours alert' }).count();
  check('D19', 'Engineer response is recorded with rationale and timestamp, and clears the escalation', d && d.decision === 'No action' && d.decidedAt && escBefore === 1 && escAfter === 0);
  await p.click('#p-pm');

  /* ---------- Ask Juno and sources at the bottom, unchanged ---------- */
  const tail = await p.evaluate(() => [...document.querySelectorAll('main > *')].map(e => e.id || (e.querySelector('h2')?.textContent) || e.tagName));
  const ai = tail.indexOf('Ask Juno'), si = tail.indexOf('srcBox'), ii = tail.indexOf('issues');
  check('D20', 'Ask Juno then Supporting sources sit at the bottom, after the issues', ii >= 0 && ai > ii && si === ai + 1 && si >= tail.length - 2, tail.join(' > '));
  await p.locator('[data-act=askp]', { hasText: 'deploy the hotfix' }).click();
  check('D21', 'Ask Juno still refuses guardrail breaches', (await p.locator('.refuse', { hasText: 'HR10' }).count()) === 1);
  check('D22', 'Sources hidden by default', (await p.locator('.srcrec').count()) === 0);
  await p.locator('#iss-dup .cite', { hasText: 'PAY-142' }).first().click();
  await p.waitForTimeout(150);
  const jump = await p.evaluate(() => ({ f: document.querySelector('[data-act=srcFilter][aria-pressed=true]')?.textContent, open: !!document.querySelector('#rec-PAY-142 .body') }));
  await p.getByRole('button', { name: 'Slack', exact: true }).click();
  const slackOnly = await p.locator('.srcrec').evaluateAll(els => els.every(e => e.id.startsWith('rec-SLK')));
  await p.getByRole('button', { name: 'Hide Sources' }).click();
  check('D23', 'Citations open the matching source; filters and Hide Sources still work', jump.f === 'Jira' && jump.open && slackOnly && (await p.locator('.srcrec').count()) === 0);

  const citeIds = [...new Set(await p.locator('.cite').allTextContents())].filter(t => t !== 'Restricted');
  const bad = [];
  for (const id of citeIds) {
    await p.locator('.cite', { hasText: new RegExp('^' + id + '$') }).first().click();
    await p.waitForTimeout(30);
    if (!(await p.evaluate(i => !!document.getElementById('rec-' + i) || document.getElementById('drawer').classList.contains('on'), id))) bad.push(id);
    await p.keyboard.press('Escape');
  }
  check('D24', 'Every citation resolves to a real source record', citeIds.length > 15 && bad.length === 0, `${citeIds.length} distinct, unresolved: ${bad.join(',') || 'none'}`);
  const uncited = await p.evaluate(() => [...document.querySelectorAll('.issue li')].filter(li => !li.querySelector('.cite') && !/INSUFFICIENT EVIDENCE/.test(li.textContent)).map(li => li.textContent.slice(0, 50)));
  check('D25', 'All factual claims keep a citation (or say INSUFFICIENT EVIDENCE)', uncited.length === 0, uncited.join(' | '));
  check('D26', 'Uses its own storage, separate from the other prototypes', st0 && (await p.evaluate(() => localStorage.getItem('juno-simplified-v1'))) === null);

  const ph = await newPage(browser, 390);
  await ph.goto(DASH);
  const of = await ph.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('D27', 'No sideways scrolling at 1280px or 390px', of <= 0 && (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `phone ${of}px`);
  check('D28', 'No application errors', p.errors.length === 0 && ph.errors.length === 0, [...p.errors, ...ph.errors].join('; '));
  await browser.close();

  const failed = results.filter(r => !r.pass);
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(4)} ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
