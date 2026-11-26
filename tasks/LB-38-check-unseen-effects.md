---
id: LB-38
title: Confirm the Big Rip fade and crunch tint in a browser
kind: task
status: done
priority: P3
size: S
area: [render, endings]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 3e42cae
---
## Why

The unseen-effects film could not confirm the Big Rip fade or the crunch tint. The endings were rebuilt in batch E2a, so the check must use the current build.

## Done when

- Each effect has a captured shot with per-galaxy samples.
- Findings go into the batch that fixes them.

## Notes

- Source: woolly plan, "Unseen-effects film (second try)".
- 26 Nov (fate26), current build, seed 1, headless Chrome, `fate=rip` and `fate=crunch` saves resumed at 3,850 and 3,350 game-s; shots and per-galaxy logs in `/Users/capynq/.claude/jobs/29385350/tmp/fate26/out` (`rip7`, `rip4`, `crn1`).
- Big Rip fade: visible. With the biggest galaxy (630 stars) framed at 24 art px radius, its outline held 644 px before the tear, 466 px at the first sample after it (3,877.6 game-s), then fell steadily to 0 over about 2.6 s of wall time (RIP_BORDER_FADE_MS is 3 s) while the disc luminance went 475 to 41 (sum of RGB, max 765) as the stars tore away; the shot at 3,875 shows the dim dashed ring left over an emptied galaxy (`rip7/t3875.png`). At the galaxy-fit zoom and in the default view the outlines are not drawn at all (14 px or fewer), so the fade only shows at map zooms, which is by the LOD design.
- Crunch tint: visible. Over 3,380 to 3,570 game-s the glow gain rises 1.0 to 3.5; mean canvas luminance goes 105 to 157, the big galaxy's disc 662 to 742 (near the 765 ceiling) and a 15-star galaxy 307 to 564 (`crn1/t3540.png`). The white-out then covers the screen at 3,568 to the end. Found on the way: a blank sky for the last 5 s (see LB-46), now fixed.
