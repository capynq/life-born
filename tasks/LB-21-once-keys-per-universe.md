---
id: LB-21
title: Once-keys for firsts are global per browser, not per universe
kind: bug
status: done
priority: P2
size: S
area: [feed, saves]
depends: [LB-4]
owner:
created: 2026-11-21
done: 2026-11-26 8f5585c
---
## Why

The once-keys that stop a first from repeating (planets and galaxies) are stored per browser, so a new universe in the same browser can skip its own firsts. The pacer also drops "A galaxy forms" in some runs.

## Done when

- Once-keys are stored per universe, in page state.
- A new universe in the same browser shows its own firsts, and a test pins it.

## Notes

- Source: woolly plan, "global planet once-keys"; [event locality](../docs/design/2026-11-21-event-locality.md).
- 2026-11-26 (bugs26): The galaxy keys were already scoped by `universeKey` in localStorage (7eae0ed), but the planet keys were one set per browser, and a same-seed restart still shared both. All of them now live in the universe's page state: `OnceKeys` (src/ui/onceKeys.ts) rides on `ToastPolicyState.onces` (optional, so no change in src/save). A new universe starts empty and tells its own firsts. A save with no `onces` (written before this) is seeded once from the browser keys it already had (the global `lifeborn.planetToast.*`, and `lifeborn.galaxyToast.*` / `lifeborn.galaxyFirst.*` under its universe key or unscoped), so an old save does not tell them again; a save with `onces` ignores the browser keys. The browser keys are left in place and never read again for a new universe. Left per-browser on purpose: the overlay-rings toast, the close-up and name hints, onboarding. The pacer half ("A galaxy forms" dropped) was fixed by `featured` on that toast (it is kept at any speed); the log-open loss is LB-19. Pinned in tests/once-keys.test.ts.
