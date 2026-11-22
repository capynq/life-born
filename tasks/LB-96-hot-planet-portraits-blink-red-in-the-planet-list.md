---
id: LB-96
title: Hot planet portraits blink red in the planet list
kind: bug
status: done
priority: P1
size: S
area: [ui, planets]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 90145d4
---
## Why
Owner, 2026-11-22: "When planets in the system became hot enough, their portraits in the system list are blinking with red sometimes".

## Done when
- The cause is found and fixed at the root; a hot planet's portrait stays stable frame to frame.
- A test fails before the fix and passes after.

## Notes
- Possibly related: audit item L13-5 (a 4% brightening flips 284 K to 685 K), batch LB-85.
- Fixed in 90145d4: a temperature-only step re-renders the globe in place instead of painting the flat class disc. Full suite 2,230 pass / 5 skip / 0 fail. Class flip-flops near thresholds (seen headless: frozen to ocean to frozen) are a separate issue for LB-85.
- Fix round 2026-11-23 (verify: full 2,308 / 3 skip / 1 text pin fixed and rerun; LONG 5/0; build OK; 0/2/6 hashes equal): 220b362 a class change of the same planet keeps its globe until repainted (no flat red disc).
