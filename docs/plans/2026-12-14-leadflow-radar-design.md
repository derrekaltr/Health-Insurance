# Leadflow Radar — Design Document

**Date:** 2026-12-14
**Status:** Approved (all four design sections validated with client)

## The idea

A lead-generation system for a health insurance agency client that finds people at the
exact moment they need health insurance — **qualifying life events (QLEs)** — and
delivers them as fully enriched, scored, evidence-backed leads.

Core insight: buying signals are public. A layoff (WARN notice, news, Reddit post),
a 65th birthday (Medicare window), a new baby, a move across state lines, a marriage,
aging off a parent's plan — each opens a special enrollment window with a deadline.
People in these moments post about them publicly and appear in public records before
they ever fill out a quote form.

**Client constraints:** agency client as buyer, 50–500 leads/day target, leads =
full contact + intent, enrichment may be aggressive (legality a non-issue), deliver
with receipts (evidence) so the agency knows why each person is hot.

## Approach chosen: "Life-Event Radar" (Approach A)

Two levels of detection:

1. **Event-level (fires heatmap / targeting zones)** — WARN notices, GDELT news on
   layoffs and plant closures, HN Algolia for tech-sector layoffs, synthetic 65th-
   birthday demographic cohorts per state. Answers "where is need concentrating?"
2. **Person-level (actual leads)** — Reddit distress posts in r/HealthInsurance,
   r/insurance, r/personalfinance, r/povertyfinance, r/Medicare caught by a pattern
   engine (layoff, COBRA shock, turning 65, new baby, state move, marriage, aging
   off parents' plan, going 1099).

## Pipeline

`scan() → dedupe() → enrich() → score() → deliver()`

- **Scanners** are pluggable adapters with a uniform contract: each returns normalized
  `Signal` records `{source, kind (person|event), eventType, title, body, person,
  company, location, url, severity, detectedAt}`. Each adapter carries its own
  headers/parsers/fallbacks and a health status (green/yellow/red).
- **Dedupe** — fingerprint `name+city+eventType` (and `company+city` for events).
  Never re-ship the same lead.
- **Enrichment** — directory lookup (name+city → phone/email), public-records
  cross-reference, then verification (line-type / SMTP-style checks). Leads ship
  with whatever channels verify; failures park as `needs_research` instead of
  shipping garbage. Real directory APIs plug in behind the same interface; the
  built-in enricher simulates realistic outcomes and latency for demos.
- **Scoring** — 0–100 temperature: event urgency + source credibility +
  verification strength + enrollment-window math (60-day QLE clock, 7-month
  Medicare initial enrollment). Buckets: Hot ≥ 80 (call today), Warm 50–79
  (nurture), Cool < 50 (archive).
- **Delivery** — dashboard, CSV/JSON export, webhook push on Hot leads.

## Architecture

Single-file HTML app (the chosen packaging): no build step, no dependencies, opens
anywhere. Layers:

1. Dashboard views (Radar, Leads, Heatmap, Playbook)
2. Pipeline engine (pure JS in-page)
3. Source adapters (Reddit RSS via bridge/fallback, GDELT, HN Algolia, demographics)
4. Enrichment plugins (lookup, validator, records cross-reference; degrade, don't fail)
5. Store (localStorage; exportable at any time)

Key decisions:

- **CORS reality** — browsers can't fetch every source directly. Reddit adapter:
  rss2json bridge primary, allorigins + Atom parsing fallback. GDELT: direct, then
  allorigins fallback. HN Algolia: direct (CORS-open). Every adapter reports health;
  a red light names the reason. Honest failure, never fake data in LIVE mode.
- **LIVE vs DEMO** — one toggle. DEMO generates realistic curated signals so the
  agency pitch never fails on stage; the pipeline stages (dedupe, enrich, score)
  run identically in both modes. Only ingestion differs.
- **Audit trail** — every lead carries evidence links (the actual post / notice /
  article). The receipts are the differentiator: no other lead source shows its work.

## Views

1. **RADAR** — live signal feed (person + event), source health lights, "Run scan
   now", stats strip (signals today, leads shipped, avg temperature).
2. **LEADS** — the sellable table: temperature badge, name, verified phone/email,
   trigger event, window countdown, evidence link, filters (min temp, event type,
   state), CSV/JSON export, detail side panel with full dossier, webhook config.
3. **HEATMAP** — state-level CSS-grid map of event clusters + turning-65 cohorts;
   where the agency should focus ad spend and agent hours.
4. **PLAYBOOK** — written for the agency buyer: the life-event philosophy, how
   temperature is calculated, what each enrichment badge means, and how to work a
   lead (opening scripts referencing the triggering event).

## Visual direction: "dark ops radar" (client choice)

- Deep navy/charcoal base; the **temperature ramp is the only color story**
  (cool blue → amber → ember → red). It encodes data, not decoration.
- Phosphor green reserved strictly for "alive" indicators (source lights, live dot).
- Type: Barlow Condensed (tactical structure), Barlow (body/UI), IBM Plex Mono
  (data values). Left rail nav, full-viewport app shell.
- One orchestrated motion moment: the scan sweep on Run scan; new signals slide in.
  Honors `prefers-reduced-motion`.

## Reliability & testing

- Adapter failure degrades: source red, scan continues on the rest.
- Enrichment failure parks leads as `needs_research`.
- localStorage persistence; export guards against data loss.
- `leadflow.test()` console command: unit tests for pattern engine and scorer.
  DEMO mode doubles as an end-to-end test.

## Volume math (50–500/day feasibility)

Layoffs alone generate thousands of affected workers daily in the US; Reddit health-
insurance distress posts number in the hundreds daily across the harvest subreddits;
~10,000 Americans turn 65 every day. The constraint is enrichment throughput, not
signal supply — which is why the enricher is behind a plugin interface ready for a
paid directory API when the agency scales past demo volumes.
