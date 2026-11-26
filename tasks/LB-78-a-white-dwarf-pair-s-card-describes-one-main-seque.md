---
id: LB-78
title: A white dwarf pair's card describes one main-sequence star
kind: bug
status: doing
priority: P2
size: S
area: [ui]
depends: []
owner: claude
created: 2026-11-22
done:
---
## Why
A binary whose first star has died reads "Binary · A 0.83 M☉ + B 0.18 M☉ · white dwarf and star" on its card, then "STAGE main sequence", "ABOUT 80 BILLION YEARS LEFT", a METALS line and "TURNS every 24 days". Those rows come from the pair body's own columns, so they describe one living star. Since LB-77 the close-up draws component A as a white dwarf (the sim makes A the first to die, `primaryOf` in src/features/binaries.ts) with B as a red-dwarf companion. The card and the picture now disagree. Seen on seed 2, Thaya LB-7181 (tmp/lb77/page2/shots/wdpair.png).

## Done when
- A pair card's STAGE, time-left and TURNS rows describe each component by its role: A is the white dwarf (its cooling, its spin) and B is the star.
- Rows that only fit one star (time left, metals) say which component they belong to.
- A test covers the wdStar and accreting stages.

## Notes
- 2026-11-22 swarm audit: CARD-2+VL03-2 in LB-87.
