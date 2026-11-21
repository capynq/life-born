---
id: LB-67
title: Saves: a hash-neutral component change must not break same-fingerprint saves
kind: bug
status: done
priority: P1
size: S
area: [saves, sim]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 3bd3b66
---
## Why

A save resumes strictly when its fingerprint matches, and the strict path throws when the component names differ (simHost.ts restoreFrom). A feature that adds or removes a component without moving any golden (hash-neutral, such as metallicity columns or a per-star formation record) keeps SIM_FINGERPRINT, so every existing save would be refused and the player would start fresh. LB-4 assumed a new component always comes with a new fingerprint.

## Done when

- A save restores tolerantly when its fingerprint differs OR its stored RULES_VERSION is lower than the current one; saves with no rules field count as version 0. Same fingerprint and same version stay strict.
- A test pins the sorted component names of each feature list (the default cosmos universe, the legacy universe, and galaxy=a) next to RULES_VERSION. When the list changes, the test fails with a message saying to bump RULES_VERSION and add a migration if needed.
- CLAUDE.md "Determinism, goldens and saves" says: adding or removing a component, or changing a component's shape, bumps RULES_VERSION.
- The committed fixture save still loads and steps, and no golden moves.

## Notes

- Found by the real-time planets probe (tmp/planets-rt/probe.md, section 9.1). Must land before any new component ships (LB-63, LB-64 sim side).
- Landed as 3bd3b66. A missing rules field counts as version 1. Feature-state keys change during a run, so they are covered by the CLAUDE.md rule only, not by the pin test.
