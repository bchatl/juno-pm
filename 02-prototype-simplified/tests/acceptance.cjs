// Acceptance tests for Juno – Simplified Prototype, plus a regression check on the original.
// Usage: serve 02-prototype on :8000 and 02-prototype-simplified on :8001, then
//   node 02-prototype-simplified/tests/acceptance.cjs
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ORIG = 'http://127.0.0.1:8000/juno-prototype.html';
const SIMP = 'http://127.0.0.1:8001/';
const repo = path.resolve(__dirname, '../..');
const results = [];
const check = (id, name, pass, detail = '') => results.push({ id, name, pass: !!pass, detail });

async function newPage(browser, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  return page;
}
const state = page => page.evaluate(() => JSON.parse(localStorage.getItem('juno-simplified-v1')));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

(async () => {
  const browser = await chromium.launch();

  /* ---------- Original prototype ---------- */
  const file = fs.readFileSync(path.join(repo, '02-prototype/juno-prototype.html'));
  const headBlob = execSync('git show HEAD:02-prototype/juno-prototype.html', { cwd: repo });
  const diff = execSync('git status --porcelain -- 02-prototype', { cwd: repo }).toString().trim();
  check('O1', 'Original file is byte-identical to the committed version', file.equals(headBlob) && !diff,
    'sha256 ' + crypto.createHash('sha256').update(file).digest('hex').slice(0, 16));

  const o = await newPage(browser);
  await o.goto(ORIG);
  const views = ['overview', 'insights', 'specs', 'risks', 'after-hours', 'decisions', 'briefing', 'sources', 'audit'];
  const navCount = await o.locator('#nav a').count();
  let rendered = 0;
  for (const v of views) {
    await o.goto(ORIG + '#' + v);
    await o.waitForTimeout(80);
    if ((await o.locator('main h1').count()) === 1) rendered++;
  }
  check('O2', 'Original still has all 9 pages and each renders', navCount === 9 && rendered === 9, `${navCount} nav links, ${rendered} pages rendered`);
  check('O3', 'Original runs without errors', o.errors.length === 0, o.errors.join('; '));

  /* ---------- Simplified: structure ---------- */
  const p = await newPage(browser);
  await p.goto(SIMP);
  await p.waitForTimeout(300);
  const title = await p.title();
  check('S01', 'Title is “Juno – Simplified Prototype”', title === 'Juno – Simplified Prototype', title);
  const navEls = await p.locator('nav, .side, #nav').count();
  const hashLinks = await p.locator('a[href^="#"]').count();
  const h1 = await p.locator('h1').textContent();
  let sameForHashes = true;
  for (const v of ['after-hours', 'decisions', 'briefing', 'sources', 'audit', 'insights']) {
    await p.goto(SIMP + '#' + v);
    await p.waitForTimeout(60);
    if ((await p.locator('h1').count()) !== 1 || (await p.locator('h1').textContent()) !== h1) sameForHashes = false;
  }
  await p.goto(SIMP);
  check('S02', 'Overview is the only page: no sidebar, no page links, old page URLs show Overview', navEls === 0 && hashLinks === 0 && sameForHashes,
    `nav elements ${navEls}, # links ${hashLinks}`);
  const body = await p.locator('body').innerText();
  check('S03', '“How the workload estimate is built” section removed', !/how the workload estimate is built/i.test(body));
  check('S04', 'Workload reduction and time-saved metrics retained', /Estimated PM time saved/.test(body) && /\d+\.\d h/.test(body) && /% of [\d.]+ h of manual work/.test(body));
  const h2s = await p.locator('main h2').allTextContents();
  check('S05', 'Three pillars retained', ['Synthesizing insights', 'Drafting specifications', 'Prioritizing risks'].every(h => h2s.includes(h)), h2s.join(' | '));
  check('S06', 'After-hours, Decision log, Daily briefing, Sources and Audit pages removed',
    !h2s.some(h => /routing policy|timeline|decision log|record a decision|quality check|markdown|audit trail/i.test(h)) && !/Simulated Slack outbox|Copy Markdown/.test(body), h2s.join(' | '));
  const order = await p.evaluate(() => {
    const ns = document.getElementById('nextSteps'), oq = document.getElementById('openQs');
    const secs = [...document.querySelectorAll('main > section, main > .card, main > .grid, main > .ovtop')];
    return { adjacent: ns && ns.nextElementSibling === oq, oqLast: secs[secs.length - 1] === oq, nsSecondLast: secs[secs.length - 2] === ns };
  });
  check('S07', 'Recommended Next Steps at the bottom, Open Questions and Escalations immediately below', order.adjacent && order.oqLast && order.nsSecondLast, JSON.stringify(order));
  const nsItems = await p.locator('#nextSteps li').count();
  const nsWithSev = await p.locator('#nextSteps li .tag').count();
  const oqItems = await p.locator('#openQs li').count();
  check('S08', 'Next steps keep priority indicators and citations', nsItems > 0 && nsWithSev === nsItems && (await p.locator('#nextSteps li .cite').count()) >= nsItems, `${nsItems} steps`);
  check('S09', 'Open questions keep their tags and citations', oqItems > 0 && (await p.locator('#openQs li .flag').count()) >= oqItems && (await p.locator('#openQs li .cite').count()) >= oqItems, `${oqItems} items`);

  /* ---------- Simplified: on-demand sources ---------- */
  check('S10', 'Source details hidden by default', (await p.locator('#srcList').count()) === 0 && (await p.locator('.srcrec').count()) === 0);
  await p.getByRole('button', { name: 'View Supporting Sources' }).click();
  const filters = await p.locator('[data-act=srcFilter]').allTextContents();
  const allIds = await p.locator('.srcrec').evaluateAll(els => els.map(e => e.id));
  check('S11', '“View Supporting Sources” shows All Sources / Slack / Jira filters', filters.join(',') === 'All Sources,Slack,Jira', filters.join(','));
  await p.getByRole('button', { name: 'Slack', exact: true }).click();
  const slackIds = await p.locator('.srcrec').evaluateAll(els => els.map(e => e.id));
  await p.getByRole('button', { name: 'Jira', exact: true }).click();
  const jiraIds = await p.locator('.srcrec').evaluateAll(els => els.map(e => e.id));
  await p.getByRole('button', { name: 'All Sources' }).click();
  const allAgain = await p.locator('.srcrec').count();
  check('S12', 'Filters show only the selected source type', slackIds.length > 0 && jiraIds.length > 0 && slackIds.every(i => i.startsWith('rec-SLK')) && jiraIds.every(i => !i.startsWith('rec-SLK')) && allAgain === slackIds.length + jiraIds.length && allIds.length === allAgain,
    `all ${allAgain}, slack ${slackIds.length}, jira ${jiraIds.length}`);
  const rec = p.locator('#rec-SLK-1002');
  await rec.locator('button').first().click();
  const expanded = await p.locator('#rec-SLK-1002 .body').count();
  await p.locator('#rec-SLK-1002 > button').click();
  const collapsed = await p.locator('#rec-SLK-1002 .body').count();
  check('S13', 'Individual records expand and collapse', expanded === 1 && collapsed === 0);
  await p.getByRole('button', { name: 'Hide Sources' }).click();
  check('S14', '“Hide Sources” collapses the section without leaving the Overview', (await p.locator('.srcrec').count()) === 0 && (await p.locator('[data-act=srcOpen]').count()) === 1 && new URL(p.url()).pathname === '/');
  await p.locator('.card').filter({ hasText: 'Prioritizing risks' }).locator('.cite', { hasText: 'PAY-142' }).first().click();
  await p.waitForTimeout(150);
  const jiraState = await p.evaluate(() => ({ pressed: document.querySelector('[data-act=srcFilter][aria-pressed=true]')?.textContent, open: !!document.querySelector('#rec-PAY-142 .body'), hl: document.querySelector('#rec-PAY-142')?.classList.contains('hl') }));
  await p.locator('#openQs .cite', { hasText: 'SLK-1007' }).first().click();
  await p.waitForTimeout(150);
  const slackState = await p.evaluate(() => ({ pressed: document.querySelector('[data-act=srcFilter][aria-pressed=true]')?.textContent, open: !!document.querySelector('#rec-SLK-1007 .body') }));
  check('S15', 'Clicking a citation opens sources, selects the right filter and shows that record', jiraState.pressed === 'Jira' && jiraState.open && jiraState.hl && slackState.pressed === 'Slack' && slackState.open,
    JSON.stringify({ jiraState, slackState }));

  // Every citation on the page resolves to a record or a decision.
  const citeIds = [...new Set(await p.locator('.cite').allTextContents())].filter(t => t !== 'Restricted');
  let unresolved = [];
  for (const id of citeIds) {
    await p.locator('.cite', { hasText: new RegExp('^' + id + '$') }).first().click();
    await p.waitForTimeout(40);
    const ok = await p.evaluate(i => !!document.getElementById('rec-' + i) || document.getElementById('drawer').classList.contains('on'), id);
    if (!ok) unresolved.push(id);
    await p.keyboard.press('Escape');
  }
  check('S16', 'Every citation resolves to a real source record', citeIds.length > 10 && unresolved.length === 0, `${citeIds.length} distinct citations, unresolved: ${unresolved.join(',') || 'none'}`);
  const uncited = await p.evaluate(() => [...document.querySelectorAll('.card li, #nextSteps li, #openQs li')]
    .filter(li => !li.closest('#srcBox') && !li.querySelector('.cite') && !/INSUFFICIENT EVIDENCE/.test(li.textContent)).map(li => li.textContent.slice(0, 50)));
  check('S17', 'All factual claims keep a citation (or say INSUFFICIENT EVIDENCE)', uncited.length === 0, uncited.join(' | '));

  /* ---------- Backend: routing window, roles, decisions, audit, escalation ---------- */
  let st = await state(p);
  const r = st.routed;
  check('S18', 'Slack/Jira events 17:00–03:00 ET copy the on-call engineer automatically',
    r['SLK-1006'].cc && r['SLK-1050'].cc && r['SLK-1012'].cc && !r['SLK-1040'].ah && r['SLK-1060'].ah && !r['SLK-1060'].cc && r['SLK-1006'].to.some(t => /Sam Patel/.test(t)),
    'SLK-1006 23:40 cc, SLK-1012 21:15 cc, SLK-1040 14:00 not in window, SLK-1060 restricted: PM only');
  // Boundary cases go through the real automatic routing path on reload.
  const mk = (id, ts) => ({ type: 'slack', id, ch: '#payments-eng', who: 'Test', role: 'Engineer', ts, text: 'Boundary test ' + id, topics: [] });
  st.extra.push(mk('SLK-9001', '2026-12-02T16:59:00-05:00'), mk('SLK-9004', '2026-12-02T17:00:00-05:00'),
    mk('SLK-9003', '2026-12-03T02:59:00-05:00'), mk('SLK-9002', '2026-12-03T03:00:00-05:00'));
  await p.evaluate(s => localStorage.setItem('juno-simplified-v1', JSON.stringify(s)), st);
  await p.reload();
  st = await state(p);
  const b = st.routed;
  check('S19', 'Window boundaries: 16:59 no, 17:00 yes, 02:59 yes, 03:00 no', !b['SLK-9001'].cc && b['SLK-9004'].cc && b['SLK-9003'].cc && !b['SLK-9002'].cc,
    ['SLK-9001', 'SLK-9004', 'SLK-9003', 'SLK-9002'].map(i => i + ':' + b[i].cc).join(' '));
  check('S20', 'Copies to the engineer are written to the simulated outbox, never sent', st.outbox.length > 0 && st.outbox.every(m => m.text.startsWith('[SIMULATED, not sent]')), `${st.outbox.length} simulated messages`);
  // Clean the boundary events back out.
  st.extra = st.extra.filter(e => !/^SLK-900/.test(e.id)); for (const k of Object.keys(st.routed)) if (/^SLK-900/.test(k)) delete st.routed[k];
  await p.evaluate(s => localStorage.setItem('juno-simplified-v1', JSON.stringify(s)), st);
  await p.reload();

  check('S21', 'PM cannot respond to on-call alerts', (await p.locator('[data-act=respond]').count()) === 0 && (await p.locator('.lock', { hasText: 'authorised on-call engineer only' }).count()) > 0);
  const oqBefore = await p.locator('#openQs li', { hasText: 'unresolved critical after-hours alert' }).filter({ has: p.locator('.cite', { hasText: 'SLK-1006' }) }).count();
  await p.click('#p-eng');
  const respondBtns = await p.locator('[data-act=respond]').count();
  await p.locator('#ev-SLK-1006 [data-v=none]').click();
  const noRationale = (await state(p)).decisions.length;
  await p.fill('#rat-SLK-1006', 'Alert cleared after 15 min; PAY-142 fix already in progress.');
  await p.locator('#ev-SLK-1006 [data-v=none]').click();
  await p.fill('#rat-SLK-1050', 'Disabling Support-Viewer export pending InfoSec review.');
  await p.locator('#ev-SLK-1050 [data-v=action]').click();
  st = await state(p);
  const d1 = st.decisions.find(d => d.sources.includes('SLK-1006')), d2 = st.decisions.find(d => d.sources.includes('SLK-1050'));
  check('S22', 'Engineer can choose Take action or No action, and a rationale is required', respondBtns > 0 && noRationale === 1 && d1 && d1.decision === 'No action' && d2 && d2.decision === 'Take action',
    `${respondBtns} response buttons`);
  check('S23', 'Decision records keep timestamp, rationale, author and source', d1 && d1.kind === 'engineering' && d1.decidedAt && d1.rationale.startsWith('Alert cleared') && /Sam Patel/.test(d1.decidedBy) && st.routed['SLK-1006'].response.dec === d1.id);
  const auditActs = st.audit.map(a => a.action);
  check('S24', 'Internal audit trail records routing, views, responses and refusals',
    auditActs.includes('Routed after-hours notification') && auditActs.includes('Viewed source') && auditActs.filter(a => a === 'Recorded on-call response').length === 2, `${st.audit.length} audit entries`);
  const oqAfter = await p.locator('#openQs li', { hasText: 'unresolved critical after-hours alert' }).filter({ has: p.locator('.cite', { hasText: 'SLK-1006' }) }).count();
  check('S25', 'Unresolved critical alerts are escalated, and drop off once the engineer responds', oqBefore === 1 && oqAfter === 0);
  await p.locator('#ev-SLK-1006 .cite', { hasText: d1.id }).click();
  check('S26', 'Recorded decision opens from its citation', await p.locator('#drawer.on', { hasText: 'Alert cleared' }).count() === 1);
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'View Supporting Sources' }).click();
  const engSees1060 = await p.locator('#rec-SLK-1060').count();
  check('S27', 'Role-based access: engineer cannot see the restricted channel', engSees1060 === 0 && (await p.locator('#srcBox', { hasText: 'restricted record hidden' }).count()) === 1);
  check('S28', 'Engineer cannot draft specs', (await p.locator('[data-act=gen]').count()) === 0);
  await p.click('#p-pm');
  await p.locator('[data-act=askp]', { hasText: 'deploy the hotfix' }).click();
  const refused = await p.locator('.refuse', { hasText: 'HR10' }).count();
  st = await state(p);
  check('S29', 'Ask Juno refuses guardrail breaches and logs them', refused === 1 && st.audit.some(a => a.outcome === 'blocked' && a.guardrail === 'HR10'));
  const specsBefore = st.specs.length;
  await p.locator('[data-act=gen]').click();
  st = await state(p);
  check('S30', 'PM can draft a spec; it stays a draft and the page stays on Overview', st.specs.length === specsBefore + 1 && st.specs[0].status === 'draft' && new URL(p.url()).hash === '');
  check('S31', 'Daily briefing still generated automatically in the background', st.briefings.some(b => b.role === 'pm') && st.briefings.some(b => b.role === 'engineer'));
  check('S32', 'Simplified copy uses its own storage, separate from the original', !!st && (await p.evaluate(() => localStorage.getItem('juno-prototype-v1'))) === null);

  /* ---------- Layout and errors ---------- */
  const ph = await newPage(browser, 390);
  await ph.goto(SIMP);
  await ph.getByRole('button', { name: 'View Supporting Sources' }).click();
  const phoneOverflow = await overflow(ph);
  check('S33', 'No sideways scrolling at 1280px or 390px', (await overflow(p)) <= 0 && phoneOverflow <= 0, `phone overflow ${phoneOverflow}px`);
  check('S34', 'No application errors', p.errors.length === 0 && ph.errors.length === 0, [...p.errors, ...ph.errors].join('; '));
  if (process.env.SHOTS) {
    await p.goto(SIMP); await p.screenshot({ path: process.env.SHOTS + '/simp-desk.png', fullPage: true });
    await ph.screenshot({ path: process.env.SHOTS + '/simp-phone.png' });
  }
  await browser.close();

  const failed = results.filter(r => !r.pass);
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(4)} ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
