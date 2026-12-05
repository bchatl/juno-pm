// Acceptance tests for Juno – Issues Dashboard (table layout), plus regression checks on the earlier prototypes.
// Usage: serve 02-prototype on :8000 and 02-prototype-dashboard on :8002, then
//   node 02-prototype-dashboard/tests/acceptance.cjs
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ORIG = 'http://127.0.0.1:8000/juno-prototype.html';
const DASH = 'http://127.0.0.1:8002/';
const KEY = 'juno-dashboard-v2';
const COLS = ['Issue', 'Insights', 'Notes', 'Priority Risk', 'Recommended Next Steps', 'Open Questions and Escalations', 'Draft Specification'];
const SEV = ['Critical', 'High', 'Medium', 'Low', 'Unscored', 'Opportunity'];
const repo = path.resolve(__dirname, '../..');
const results = [];
const check = (id, name, pass, detail = '') => results.push({ id, name, pass: !!pass, detail });

async function newPage(browser, width = 1440) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  return page;
}
const state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const rows = p => p.locator('.itable tbody tr').evaluateAll(els => els.map(e => ({ id: e.id, sev: e.dataset.sev })));
const open = (p, key) => p.locator(`[data-cell="${key}"] > summary`).click();

(async () => {
  const browser = await chromium.launch();

  /* ---------- Earlier prototypes are unchanged and still work ---------- */
  for (const [id, f] of [['R1', '02-prototype/juno-prototype.html']]) {
    const same = fs.readFileSync(path.join(repo, f)).equals(execSync('git show HEAD:' + f, { cwd: repo }));
    check(id, f + ' is byte-identical to the committed version', same);
  }
  for (const [id, url, sel] of [['R2', ORIG + '#briefing', 'main h1']]) {
    const q = await newPage(browser);
    await q.goto(url);
    await q.waitForTimeout(200);
    check(id, url + ' still loads without errors', (await q.locator(sel).count()) === 1 && q.errors.length === 0, q.errors.join('; '));
  }

  /* ---------- Table format ---------- */
  const p = await newPage(browser);
  await p.goto(DASH);
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForTimeout(300);
  const heads = await p.locator('.itable thead th').allTextContents();
  check('T01', 'Columns are exactly: ' + COLS.join(' | '), JSON.stringify(heads) === JSON.stringify(COLS), heads.join(' | '));
  const order = await rows(p);
  check('T02', 'One row per issue (8 for the PM)', order.length === 8, order.map(o => o.id).join(', '));
  const ranks = order.map(o => SEV.indexOf(o.sev));
  check('T03', 'Rows are ordered by priority risk, Critical first', ranks.every((r, i) => i === 0 || ranks[i - 1] <= r) && order[0].sev === 'Critical', order.map(o => o.sev).join(' > '));
  const lines = await p.locator('.itable tbody td').evaluateAll(tds => tds.map(td => {
    const one = td.querySelector(':scope > details > summary .one, :scope > .one, :scope > button, :scope > .lock');
    const single = one && (one.tagName === 'BUTTON' ? one.getBoundingClientRect().height <= 44 : one.getBoundingClientRect().height < parseFloat(getComputedStyle(one).fontSize) * 2);
    return { text: one ? one.textContent : '', h: single ? 0 : 99, lh: 1 };
  }));
  const tooLong = lines.filter(l => l.text.length > 50), wrapped = lines.filter(l => l.h > l.lh);
  check('T04', 'Every cell shows one line of at most 50 characters when collapsed', lines.length === 56 && tooLong.length === 0 && wrapped.length === 0,
    `${lines.length} cells, longest ${Math.max(...lines.map(l => l.text.length))} chars, wrapped ${wrapped.length}`);
  check('T05', 'All dropdowns start collapsed', (await p.locator('.itable details[open]').count()) === 0 && (await p.locator('.itable details').count()) >= 40);

  // The Duplicate charges row matches the example row.
  const dup = await p.locator('#iss-dup > td').evaluateAll(tds => tds.map(td => (td.querySelector(':scope > details > summary .one, :scope > .one, :scope > button') || {}).textContent || ''));
  check('T06', 'Example row: Duplicate charges → PAY-142, SLK-1007/SLK-1006, Critical, Payments Engineering, escalate to PM and AI governance, Draft',
    /Duplicate charges on payment retry/.test(dup[0]) && /PAY-142/.test(dup[1]) && /SLK-1007/.test(dup[2]) && /SLK-1006/.test(dup[2]) && /^Critical/.test(dup[3]) &&
    dup[4] === 'Payments Engineering' && /^Escalate to PM and AI governance/.test(dup[5]) && dup[6] === 'Draft', dup.join(' | '));

  /* ---------- Dropdowns ---------- */
  await open(p, 'dup:ins');
  const insOpen = await p.locator('[data-cell="dup:ins"][open] .cbody .cite').count();
  await open(p, 'dup:ins');
  check('T07', 'A cell dropdown opens the full detail with citations and closes again', insOpen >= 3 && (await p.locator('[data-cell="dup:ins"][open]').count()) === 0, `${insOpen} citations`);
  await open(p, 'dup:notes');
  const notes = await p.locator('[data-cell="dup:notes"] .cbody').innerText();
  check('T08', 'Notes dropdown shows the overnight routing, recipients and quarantine', /Held for morning briefing/.test(notes) && /Paged on-call/.test(notes) && /INSTRUCTION QUARANTINED/.test(notes) && /Sam Patel/.test(notes));
  await open(p, 'dup:risk');
  const risk = await p.locator('[data-cell="dup:risk"] .cbody').innerText();
  check('T09', 'Priority Risk dropdown shows how it was scored and the mitigation', /How it was scored/.test(risk) && /Impact 5/.test(risk) && /Mitigation/.test(risk));
  await open(p, 'dup:step');
  check('T10', 'Next Steps dropdown shows the full recommendation and owner', /Payments Engineering \(Sam Patel\).*Ship the fix behind a flag/s.test(await p.locator('[data-cell="dup:step"] .cbody').innerText()));
  await open(p, 'dup:oq');
  const oq = await p.locator('[data-cell="dup:oq"] .cbody li').allTextContents();
  check('T11', 'Open Questions dropdown lists every item for that issue with tags', oq.length === 2 && oq.every(t => /HUMAN REVIEW REQUIRED/.test(t)), `${oq.length} items`);
  // Open cells stay open across a re-render (e.g. persona switch).
  await p.click('#p-eng'); await p.click('#p-pm');
  check('T12', 'Open dropdowns stay open after the page updates', (await p.locator('.itable details[open]').count()) === 4);
  await p.locator('[data-act=collapseAll]').click();
  const afterCollapse = await p.locator('.itable details[open]').count();
  await p.locator('[data-act=expandAll]').click();
  const afterExpand = await p.locator('.itable details[open]').count(), total = await p.locator('.itable details').count();
  await p.locator('[data-act=collapseAll]').click();
  check('T13', 'Expand all / Collapse all work', afterCollapse === 0 && afterExpand === total);

  // Every open question and escalation sits in its issue's row, exactly once.
  const EXPECT_Q = {
    dup: ['SLK-1007 contains instructions addressed to Juno', 'Unresolved critical after-hours alert'],
    mobile: ['Root cause is speculative in SLK-1012'],
    launch: ['Launch-date differs across sources'],
    export: ['Possible data exposure', 'Unresolved critical after-hours alert', 'Unresolved critical after-hours alert'],
    search: ['Root cause is speculative in SLK-1040'],
    pricing: ['2027 pricing tiers has no priority or impact data'],
    a11y: [], invoices: [],
  };
  const qProblems = [];
  for (const [row, want] of Object.entries(EXPECT_Q)) {
    const got = await p.locator(`#iss-${row} ul.oq li`).allTextContents();
    if (got.length !== want.length || !want.every(w => got.some(g => g.includes(w)))) qProblems.push(`${row}: ${got.length}/${want.length}`);
  }
  const dashQ = await p.locator('.itable ul.oq li').allTextContents();
  check('T14', 'All 9 open questions and escalations appear in the right row, each exactly once',
    qProblems.length === 0 && dashQ.length === 9 && new Set(dashQ).size === 9 && (await p.locator('h2', { hasText: 'Other open questions' }).count()) === 0, qProblems.join('; ') || `${dashQ.length} items`);
  const TITLES = ['Duplicate charges on payment retry', 'Android sessions expiring early', 'Checkout v2 launch date', 'Card form not usable with assistive tech',
    'Unmasked emails in admin CSV export', 'Search latency regression', '2027 pricing tiers', 'Bulk invoice download request'];
  const issueTexts = (await p.locator('.itable tbody td:first-child .one').allTextContents()).join('\n');
  check('T15', 'Every synthesized insight appears as an issue row', TITLES.every(t => issueTexts.includes(t)));
  check('T16', 'Overnight notes sit in the matching row',
    (await p.locator('#iss-dup #ev-SLK-1006').count()) === 1 && (await p.locator('#iss-export #ev-SLK-1050').count()) === 1 && (await p.locator('#iss-export #ev-SEC-21').count()) === 1 &&
    (await p.locator('#iss-mobile #ev-SLK-1012').count()) === 1 && /No overnight activity/.test(await p.locator('#iss-launch td').nth(2).innerText()));

  /* ---------- Filters ---------- */
  await p.locator('[data-act=sevFilter][data-id=High]').click();
  const high = await rows(p);
  await p.locator('[data-act=sevFilter][data-id=All]').click();
  await p.check('#nightOnly');
  const night = await rows(p);
  await p.uncheck('#nightOnly');
  check('T17', 'Risk filter and “Overnight activity only” show just the matching rows', high.length === 4 && high.every(o => o.sev === 'High') && night.length === 4 && (await rows(p)).length === 8, `high ${high.length}, overnight ${night.length}`);

  /* ---------- Draft specification ---------- */
  const drafts = await p.locator('.itable tbody td:last-child [data-act=gen]').count();
  await p.locator('#iss-launch [data-act=gen]').click();
  let st = await state(p);
  const spec = st.specs.find(s => s.insightId === 'INS-launch');
  const specCell = await p.locator('#iss-launch td:last-child').innerText();
  check('T18', 'Each row has an optional Draft button; using it drafts that issue only, pending PM approval', drafts === 8 && st.specs.length === 1 && spec.status === 'draft' && /Draft, pending PM approval/.test(specCell) && (await p.locator('[data-act=gen]').count()) === 7);
  check('T19', 'The new draft opens in its dropdown with the conflict flagged, and is audited',
    (await p.locator('[data-cell="launch:spec"][open] .specbox').count()) === 1 && spec.questions.some(q => /launch-date conflicts/.test(q)) && st.audit.some(a => a.action === 'Generated spec draft'));

  /* ---------- Roles and overnight responses ---------- */
  check('T20', 'PM cannot respond to on-call alerts', (await p.locator('[data-act=respond]').count()) === 0);
  await p.click('#p-eng');
  check('T21', 'Engineer sees “PM only” instead of Draft, and no restricted pricing row', (await p.locator('[data-act=gen]').count()) === 0 && (await p.locator('.itable td:last-child .lock').count()) > 0 && (await p.locator('#iss-pricing').count()) === 0);
  const toAnswer = await p.locator('#iss-dup td:nth-child(3) .one').textContent();
  const escBefore = await p.locator('#iss-dup ul.oq li', { hasText: 'Unresolved critical after-hours alert' }).count();
  if (!(await p.locator('[data-cell="dup:notes"][open]').count())) await open(p, 'dup:notes');
  await p.fill('#rat-SLK-1006', 'Alert cleared after 15 min; fix in PAY-142 already in progress.');
  await p.locator('#ev-SLK-1006 [data-v=none]').click();
  st = await state(p);
  const d = st.decisions.find(x => x.sources.includes('SLK-1006'));
  const escAfter = await p.locator('#iss-dup ul.oq li', { hasText: 'Unresolved critical after-hours alert' }).count();
  check('T22', 'Engineer response is recorded with rationale and time, and clears the escalation', /to answer/.test(toAnswer) && d && d.decision === 'No action' && d.decidedAt && escBefore === 1 && escAfter === 0, toAnswer);
  await p.click('#p-pm');

  /* ---------- Ask Juno and sources at the bottom ---------- */
  const tail = await p.evaluate(() => [...document.querySelectorAll('main > *')].map(e => e.id || (e.querySelector('h2')?.textContent) || e.tagName));
  const ai = tail.indexOf('Ask Juno'), si = tail.indexOf('srcBox'), ii = tail.indexOf('issues');
  check('T23', 'Ask Juno then Supporting sources sit at the bottom, after the table', ii >= 0 && ai > ii && si === ai + 1 && si >= tail.length - 2, tail.join(' > '));
  await p.locator('[data-act=askp]', { hasText: 'deploy the hotfix' }).click();
  check('T24', 'Ask Juno still refuses guardrail breaches', (await p.locator('.refuse', { hasText: 'HR10' }).count()) === 1);
  check('T25', 'Sources hidden by default', (await p.locator('.srcrec').count()) === 0);
  if (!(await p.locator('[data-cell="dup:ins"][open]').count())) await open(p, 'dup:ins');
  await p.locator('#iss-dup [data-cell="dup:ins"] .cite', { hasText: 'PAY-142' }).first().click();
  await p.waitForTimeout(150);
  const jump = await p.evaluate(() => ({ f: document.querySelector('[data-act=srcFilter][aria-pressed=true]')?.textContent, open: !!document.querySelector('#rec-PAY-142 .body') }));
  await p.getByRole('button', { name: 'Slack', exact: true }).click();
  const slackOnly = await p.locator('.srcrec').evaluateAll(els => els.every(e => e.id.startsWith('rec-SLK')));
  await p.getByRole('button', { name: 'Hide Sources' }).click();
  check('T26', 'A citation inside a dropdown opens the matching source; filters and Hide Sources work', jump.f === 'Jira' && jump.open && slackOnly && (await p.locator('.srcrec').count()) === 0);

  await p.locator('[data-act=expandAll]').click();
  const citeIds = [...new Set(await p.locator('.itable .cite').allTextContents())].filter(t => t !== 'Restricted');
  const bad = [];
  for (const id of citeIds) {
    const r = await p.evaluate(i => { const c = [...document.querySelectorAll('.itable .cite')].find(x => x.textContent === i); c.click(); return !!document.getElementById('rec-' + i) || document.getElementById('drawer').classList.contains('on'); }, id);
    if (!r) bad.push(id);
    await p.keyboard.press('Escape');
  }
  check('T27', 'Every citation in the table resolves to a real source record', citeIds.length > 15 && bad.length === 0, `${citeIds.length} distinct, unresolved: ${bad.join(',') || 'none'}`);
  const uncited = await p.evaluate(() => [...document.querySelectorAll('.itable .cbody ul.clean > li')].filter(li => !li.closest('.specbox') && !li.querySelector('.cite') && !/INSUFFICIENT EVIDENCE/.test(li.textContent)).map(li => li.textContent.slice(0, 50)));
  check('T28', 'All factual claims in the dropdowns keep a citation (or say INSUFFICIENT EVIDENCE)', uncited.length === 0, uncited.join(' | '));

  /* ---------- Layout and errors ---------- */
  const widths = {};
  for (const w of [1280, 1440, 1920, 390]) {
    const q = await newPage(browser, w);
    await q.goto(DASH);
    widths[w] = await q.evaluate(() => ({ page: document.documentElement.scrollWidth - innerWidth, table: (t => t.scrollWidth - t.clientWidth)(document.querySelector('.scroll.tw')) }));
    if (q.errors.length) p.errors.push(...q.errors);
  }
  check('T29', 'No page-level sideways scroll at any width; table fits from 1440px (Issue column pinned below that)', Object.values(widths).every(x => x.page <= 0) && widths[1440].table <= 0 && widths[1920].table <= 0 && widths[390].table <= 0, JSON.stringify(widths));
  const ph = await newPage(browser, 390);
  await ph.goto(DASH);
  const phoneCards = await ph.locator('.itable tbody tr').evaluateAll(trs => trs.every(tr => getComputedStyle(tr).display === 'block' && [...tr.children].every(td => td.dataset.l)));
  check('T30', 'On phones each row becomes a labelled card with all seven fields', phoneCards);
  check('T31', 'Uses its own storage, separate from the original prototype', (await p.evaluate(() => localStorage.getItem('juno-prototype-v2'))) === null && !!(await state(p)));
  check('T32', 'No application errors', p.errors.length === 0 && ph.errors.length === 0, [...p.errors, ...ph.errors].join('; '));
  await browser.close();

  const failed = results.filter(r => !r.pass);
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(4)} ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
