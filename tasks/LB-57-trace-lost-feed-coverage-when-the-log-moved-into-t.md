---
id: LB-57
title: Trace lost feed coverage when the log moved into the Codex
kind: task
status: doing
priority: P2
size: S
area: [tools, ui]
depends: []
owner: orchestrator
created: 2026-11-21
done:
---
## Why

The Codex commits changed 15 trace fields on purpose: the log-gated fields (logOpen, badgeCleared, galaxyRowPresent) and the toast kinds. If those fields are now constant or empty, scripts/trace.ts no longer watches the feed, and a later refactor could break feed rows unnoticed.

## Done when

- Check whether the log and feed fields in a trace of HEAD are constant or empty.
- If they are, the trace reads the Codex Story tab, or runs with ?debug so the dev log is available, and the feed steps vary again with the run.
- The base is recorded twice and is stable.

## Notes

- The LB-4 base trace was not stable across two runs: a transient "Paused" HUD label appeared at the run step in one run only. Make the trace stable before relying on it again.

- From the advisor review after the Codex landed (8ec73b6, a20725e, 45300fe). Trace files: tmp/codex/trace-b8-*.json and trace-c5.json.
- Round 1 (tmp/browser/lb57.patch): feed steps read the Codex Story tab; three base runs identical. On the b10 batch tip under load ~40, the run step read the focus line as "Paused" once: settleHud passes on 3 stable frames before the HUD redraws after the pause. Sent back to wait for the paused HUD.
