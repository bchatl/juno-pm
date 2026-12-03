# Juno – Simplified Prototype

A single-page version of the Juno prototype for executive review. The original, multi-page prototype in `../02-prototype/` is unchanged.

All data is simulated: fictional Slack messages and Jira tickets at Rockship, week of 30 Nov 2026. No live systems are connected, and nothing is sent.

## Run it

```bash
python3 -m http.server 8001 --directory 02-prototype-simplified
```

Then open http://localhost:8001/. The original runs separately:

```bash
python3 -m http.server 8000 --directory 02-prototype
```

Then open http://localhost:8000/juno-prototype.html.

Or open `index.html` directly in a browser. Each copy keeps its own state in browser storage.

## What changed from the original

- **One page.** Overview is the only page. The sidebar and the Insights, Spec drafts, Risks, After-hours routing, Decision log, Daily briefing, Sources and Audit pages are gone.
- **Overview.** Keeps the headline metrics, the time-saved figure, the three pillars (insights, spec drafts, risks), the PM/engineer switch and Ask Juno. The "How the workload estimate is built" table is removed.
- **From the daily briefing.** Recommended Next Steps and Open Questions and Escalations now sit at the bottom of the Overview, with their severity, urgency and source citations.
- **Supporting sources.** Hidden until you press **View Supporting Sources**. You can filter by All Sources, Slack or Jira, expand single records, and collapse everything with **Hide Sources**. Clicking any citation opens the section, picks the right filter and highlights that record.
- **On-call window.** Slack and Jira events from 17:00 to 03:00 ET automatically copy the on-call engineer (Sam Patel) in a simulated outbox. Restricted channels go to the PM only.
- **On-call response.** In the Overview's overnight list, the engineer chooses **Take action** or **No action** and must give a rationale. Each response is recorded as an engineering decision with its timestamp, rationale and source. The PM can see responses but not make them.
- **Escalation.** A critical alert with no recorded response is escalated to Engineering Leadership under Open Questions and Escalations. It drops off once the engineer responds.
- **Kept in the background, no longer on screen:**
  - the audit trail;
  - the daily briefing, still generated automatically;
  - the role-based permissions;
  - the guardrail checks.

## Tests

Start both servers (above), then run:

```bash
node 02-prototype-simplified/tests/acceptance.cjs
```

The script needs Playwright with Chromium. It runs 37 acceptance checks:
- **Original:** byte-identical to the committed file, all 9 pages render, no errors.
- **Simplified:** page structure, sources filtering and citation jumps, the on-call window (boundaries at 16:59, 17:00, 02:59 and 03:00), responses and decision records, audit, escalation, role permissions, and layout at 1280px and 390px.
