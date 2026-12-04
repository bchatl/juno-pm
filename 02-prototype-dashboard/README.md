# Juno – Issues Dashboard

A one-page dashboard version of Juno. Every issue is one card, ranked by risk, that combines four things:
- the synthesized insight;
- its open questions and escalations;
- its risk score and recommended next step;
- notes on anything routed automatically overnight.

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
2. **Issues, ranked by risk:** Critical first, then High, Medium, Low, unscored (needs evidence), then opportunities. Within each severity, issues are ordered by risk score. Filter by severity, or tick "Overnight activity only". Each issue card shows:
   - its severity and score, urgency, confidence and flags;
   - the synthesized insight, with every claim cited to a Slack ID or Jira key;
   - the recommended next step and its proposed owner;
   - the open questions and escalations for that issue;
   - **Notes · overnight, routed automatically:** events from 17:00 to 03:00 ET that copied the on-call engineer. The engineer records **Take action** or **No action** with a reason. A critical alert with no response stays escalated until it gets one;
   - an optional **Draft specification** button (PM only). It creates a draft marked pending PM approval, which you can view or hide in place.
3. **Ask Juno**, unchanged.
4. **Supporting sources**, unchanged. Hidden until requested, with All, Slack and Jira filters. Clicking a citation jumps to the matching record.

The audit trail, the role permissions, the daily briefing and the guardrail checks keep running in the background.

## Tests

Serve `02-prototype` on :8000, `02-prototype-simplified` on :8001 and this folder on :8002, then run:

```bash
node 02-prototype-dashboard/tests/acceptance.cjs
```

The script needs Playwright with Chromium. It runs 32 checks: 4 regression checks on the earlier prototypes and 28 on this dashboard.
