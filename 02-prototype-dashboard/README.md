# Juno – Issues Dashboard

A one-page dashboard version of Juno. Each issue is **one table row**, ranked by priority risk, with seven columns:

| Issue | Insights | Notes | Priority Risk | Recommended Next Steps | Open Questions and Escalations | Draft Specification |
|---|---|---|---|---|---|---|

Every cell shows **one line of at most 50 characters**. A dropdown in the cell opens the full detail and its source citations. **Expand all** and **Collapse all** open or close every cell at once.

The earlier prototypes in `../02-prototype/` and `../02-prototype-simplified/` are unchanged.

All data is simulated: fictional Slack messages and Jira tickets at Rockship, week of 30 Nov 2026. No live systems are connected, and nothing is sent.

## Run it

Open `index.html` in a browser, or serve it:

```bash
python3 -m http.server 8002 --directory 02-prototype-dashboard
```

Then open http://localhost:8002/.

## What's on the page

1. **Headline and metrics:** signals, issues, open questions, spec drafts, and estimated PM time saved.
2. **Issues table**, worst risk first: Critical, High, Medium, Low, needs evidence, then opportunities. Filter by severity, or tick "Overnight activity only".

   | Column | One-line view | Dropdown |
   |---|---|---|
   | Issue | Rank and title | Confidence, category, proposed owner, priority factors |
   | Insights | Jira keys (or Slack IDs) | Labelled findings and impact, each cited; confidence reasoning; flags |
   | Notes | Slack/Jira IDs routed overnight, with a count badge | Each event from 17:00 to 03:00 ET: time, severity, routing and recipients. The on-call engineer answers **Take action** or **No action** with a reason |
   | Priority Risk | Severity and score | How it was scored, mitigations, sources |
   | Recommended Next Steps | Owning team | Full recommendation, owner and source |
   | Open Questions and Escalations | Who to escalate to, plus a count | Every question and escalation for the issue, tagged and cited |
   | Draft Specification | **Draft** button (PM only) | The spec draft, pending PM approval |

   The table fills the window. On screens narrower than about 1440px, it scrolls sideways with the Issue column pinned. On phones each row becomes a labelled card.
3. **Ask Juno**, unchanged.
4. **Supporting sources**, unchanged. Hidden until requested, with All, Slack and Jira filters. Clicking a citation jumps to the matching record.

The audit trail, the role permissions, the daily briefing and the guardrail checks keep running in the background.

## Tests

Serve `02-prototype` on :8000, `02-prototype-simplified` on :8001 and this folder on :8002, then run:

```bash
node 02-prototype-dashboard/tests/acceptance.cjs
```

The script needs Playwright with Chromium. It runs 36 checks: 4 regression checks on the earlier prototypes and 32 on this dashboard.
