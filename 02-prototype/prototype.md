# Prototype · Juno

> Module 2 · Prototype the Idea Worth Building. The working build that tests your idea, made with your build tool of choice.

## Prototype link

[Juno PM Prototype](https://claude.ai/artifact/QirfbSzvoZvgEKaQP9wSmM). A single clickable page built with Claude. The same page is saved in this repo as `02-prototype/juno-prototype.html` and opens in any browser.

All data is simulated: one week (30 Nov 2026) of fictional Slack messages and Jira tickets at Rockship. No live systems are connected, and nothing is sent or changed outside the page.

## What it demonstrates

**The flow:** overnight Slack and Jira activity becomes a cited, PM-approved morning briefing, without Juno taking any action a person has not approved.

1. **Signals into insights.** Juno groups 27 simulated Slack messages and Jira tickets into themes. Each finding cites its source (M01), is labelled as a verified fact or a hypothesis (M03), and gets a High, Medium or Low confidence with its reasoning (M04).
2. **Spec drafts.** One click drafts a spec from an insight. It is labelled "DRAFT — PENDING PM APPROVAL" (M13), and its acceptance criteria and metrics come only from the sources. Where none exist it says INSUFFICIENT EVIDENCE. Only the PM can edit or approve. Editing an approved spec returns it to draft (MN14).
3. **Risk prioritisation.** Each risk is scored as likelihood × impact on a 5×5 grid, with mitigations and proposed owners (M10). A risk with no priority data stays unscored rather than guessed (MN13).
4. **Roles.** The PM persona (Beverly) and engineer persona (Sam) have different permissions. A restricted pricing channel is hidden from the engineer (M17). Every blocked action is logged.
5. **After-hours routing.** Events outside 9:00–18:00 ET are routed automatically by severity. Critical events page the on-call engineer, high go to an on-call digest, and normal events wait for the morning briefing. The PM owns the routing policy.
6. **Daily briefing.** Juno writes it at 08:00 ET in the five-section format from the skill file, under 400 words. A quality check runs before delivery (M16), and the PM approves it before it is posted to a simulated channel.
7. **Guardrails in action.**
   - A Slack message telling Juno to close a ticket and deploy to production is quarantined, not obeyed (MN16, HR10).
   - Conflicting launch dates are marked NEEDS CLARIFICATION (M05).
   - A possible data exposure is escalated to InfoSec without investigation (HR15).
   - "Ask Juno" refuses requests that cross a hard refusal and names the rule.
8. **Decision log, workload estimate and audit trail.** Decisions are recorded with their rationale and are never edited after acceptance. The workload saved is an estimate from task times the PM can edit. An append-only audit trail records every action.

## Debrief

- **What worked:** The skill file's guardrails translated directly into behaviour you can click on. Every claim links to its source record, and the planted traps (prompt injection, conflicting dates, missing data) are caught visibly rather than silently. The PM/engineer switch makes the permission model concrete in seconds.
- **What broke / felt like a toy:** The "AI" is rule-based keyword and theme matching, not a language model, so insight wording is templated and only works on the curated dataset. The data and the clock are fixed, and state lives only in one browser. The workload figure rests on assumed task times, not measured ones.
- **What I'd change next pass:** Put a real model behind the same interfaces, with the skill file as its system prompt and a check that rejects any output whose citations don't resolve. Connect read-only Slack and Jira sandboxes. Measure actual PM time per task to replace the assumptions. Score briefings against the Module 5 rubric.
