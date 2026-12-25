---
id: LB-99
title: Play-test polish after the 23 Nov rechecks
kind: task
status: backlog
priority: P2
size: M
area: [ui, camera, story, tour]
depends: []
owner:
created: 2026-11-23
done:
---
## Why
On 23 Nov three verifiers rechecked the 17 high and medium findings of the 22 Nov play-test swarm (8 confirmed, 8 partly true, 1 refuted), and the late-universe tester finished its run. Three fix rounds landed (ed52814 to db741e2). This task holds what is left: items that need the owner's call, the low findings nobody rechecked, and gaps the fix rounds left. Reports: the session's tmp/verify23/v{1,2,3}/report.md and tmp/swarm22/p5/r2/report.md; the audit page lists every finding with its recheck.

## Done when
- Each item below is built, or dropped with a reason written here.
- Owner-call items are asked first.

## Notes
Owner's call (new surfaces):
- A rare-bodies finder (neutron stars, pulsars, black holes, rogue planets) in the finder or Codex. Neutron stars are born every 130 to 270 game-s and live about a minute, so they are hard to catch.
- A dim hint in empty deep views ("Backspace or 0 to zoom out") after a blind wheel zoom.
- A history per world on its card or Saved row (best built on the sim-side habitability history of LB-91).
- Naming a planet (needs NameBook and save state; civilisation phase).
- A cue at the one-notch zoom hold before a close-up opens.
- A planet on an oval orbit can be drawn inside the green band while its card says outside: the zone is judged on the semi-major axis, the marker sits at the instantaneous radius. Say so on the card, or draw the marker at the mean radius.

Gaps left by the fix rounds:
- The Big Rip's last second is dark (space doubles and everything leaves the frame).
- The Big Freeze ending got no work and no browser check.
- A resumed ended save and the waning and long-dim era rows were checked by unit tests only.
- The end card counts survivors ("STARS 1,917") after "Everything has fallen back together"; it could list what was lost.
- The HUD focus line can trail the card by up to 250 ms (hud.ts throttle); harmless.
- The behaviour trace (scripts/trace.ts) covers none of these changes: Esc at a system stop, save toast, tip text, merger rows, tour start.

Low findings, not rechecked: "Save" reads like saving the game; screensaver chrome stays on and gets drawn over; a white dwarf's close-up colour differs from its portrait; toasts appear over the tour about other places; dotted halo outlines look like a debug contour; many star cards say only "STAR"; "rocky worlds by 25 MYR" is cryptic; the Codex panel changes height between tabs; high speeds fall short, so a world's star never ages in a session.
- The fate countdown: since the countdown fix it counts down without rising in the crunch's crawl, but on a fast machine where the 4x cap does not apply it starts about 16 s high, and the banner can start a little above the last minutes reading when it takes over.
- 23 Nov replays on dd01e7b (newcomer and explorer, tmp/swarm23/p{1,2}/report.md): being fixed in two rounds (galaxy click, moons, resume speed, toast cue, black-hole Esc at zoom 26; Codex panel, card lines, portraits, finder marker, moon strip, pulsar toast, wide view after 2 Gyr). Left for design: a common-envelope binary shows no envelope or companion in close-up (M); the first star is a 1 px dot with nothing inviting a click; nothing invites the player to speed up.
- Landed 23 Nov evening (0a762a6..6630d28): galaxy glow click, moon framing and Esc (and the black-hole Esc dead end), paused resume and Welcome back wording, a cue on clickable toasts, one Codex height with full Story rows, star classes and remnant and pair lines, portraits matching close-ups, finder marker, sibling-moon strip, pulsar toast flies to the pulsar, stars kept in the wide view. Full suite 2,365 pass before the ratchet fix (the one failure fixed and rerun), build OK, trace identical, browser smoke OK.
- Owner report 23 Nov 21:18 (seed 2649322170): line web in late empty views (45339f2), a followed star that collides leaves an empty view (e8025a6: card stays, camera steps out to the galaxy, Follow offer), dark rectangles from the afterglow lattice (48ebb66). Collisions are about 2 in 3 star endings, mostly young core stars; an Opus probe of a smaller young-star contact size is running (owner: probe first). Diagnosis: tmp/lines23/report.md.
- Parked 24 Nov (owner: logic first, not a story log of every body): per-world history, Story rows and Timeline ticks for saved worlds, host-star stage toasts. Still open as logic: Esc loop while following a planet at the system view (being fixed), the Saved row showing a stale class and thumbnail, N never returning to a saved world, planet naming.
- Landed 24 Nov (78d8545, 2f2f71b, 34f240b): Esc no longer loops at a followed planet's system view; Saved rows show the host's stage and repaint; the planet strip marks saved worlds. Full 2,386 pass, build OK. Left nit: a wide toast starts a few px under the Codex panel's right edge (fixed 296 px dock), clipping its first letter.
- Landed 24 Nov (33e3bde..1afd7a3), from the screensaver replay (seed 7, 4x/16x): tour frames by star reach (capped by star size), varied stops with red-giant and fresh-remnant stops, no galaxy within the last four, off-screen toasts held or dropped while touring, readable caption plate, galaxy label above its bracket. Full 2,417 pass, build OK; my 8-min check: 20 stops (14 galaxies in 8 names, 6 star stops), 0 errors. Repetition is better, not fixed: with 8-11 galaxies each comes back on about the fifth stop (Evune, Miraiith, Lumuven three times each in 8 min). Small galaxies are still the play-tester's top finding: Ashiirmo landed at zoom 0.16 (below the stated 0.2 floor) as sparse specks with the bright Rhuoulsa inside the bracket (int24c-check/shots-chk/cap0187.png). Three of six star stops lasted 9 s, not 15 s (being checked). Also left: star stops zoom to about 2 (neighbour stars become big discs; maybe about 1); dotted halo rings still read like contours; one flight (Ashiirmo to Evune) bends through the whole box, cause not found; HUD still shows AUTOSAVED at 20%.
- Landed 24 Nov afternoon: saved-body toasts held while touring (02e3c72), giant stops end when the star stops being a giant (5286a79), zoom floor kept and dwarfs beside a big galaxy wait (tour polish), star stops at about 0.7 so neighbours stay small, flights take the first goal at the nearest image, faded HUD hides AUTOSAVED. Full 2,455 pass, build OK. The Ashiirmo-Evune long flight did not recur at HEAD; the nearest-image fix is a guard, not a proven cause. Still open: dotted halo rings read like contours.
- 2026-11-26 From the LB-91 triage (civ-3): the "forming · about N Myr to go" note counts from body age (src/app/worldLookup.ts passes frame.age to formingNote); it should count from the record's bornAt (sysBornAt is in the frame). Small page fix.
- 2026-11-26 bugs27 (civ-3 done): `WorldLookup.siblingStrip` counts the forming note from the record's `bornAt` (`frame.time - sysBornAt`, falling back to body age only when the record has none), as the sim's `isForming` does. Test in `tests/planets-forming-page.test.ts` (a star whose body age is huge but whose record is 0.1 game-s old).
- 2026-11-26 From LB-52: the centred onboarding hint is clipped under the open Codex at 1024x768; the FIRST ZOOM-IN title card overlaps the PAUSED pill; the Welcome card still says "resumes at 1x, not the 64x you left it at" though the clock reads years per second (LB-118).
- 2026-11-26 ui26 (LB-52 leftovers, patch not yet landed): the centred hint is border-box with a symmetric max-width that clears the Codex column (at 1024x768 its left edge was 282 px under the 312 px Codex edge, now 324); a compact title card (FIRST ZOOM-IN) drops under the PAUSED pill when the pill shows (both at y 52 before, 88 and 52 now); the Welcome card line reads "It resumes at 1 SEC = 2.8 MYR, not the 1 SEC = 180 MYR you left it at." through `rateLabel` and `snapToRung`, which needed a one-line edit in `src/save/away.ts` (text only: no format, no RULES_VERSION; drop that hunk if `src/save` must stay untouched, the old multiplier wording then stays). Tests: codex-layout, framing. Seen on base and left: at 1024x768 a toast overlaps the two-line hint.
- 2026-12-24 Checked against today's game.
  - Gone: the finder of rare bodies (LB-144); the forming note (bugs27); the toast over the hint (one `.notices` column); naming a planet (`bodyRenamer.ts`, the pencil on its card).
  - Gone by the code, not watched on screen: the dark last second of the Big Rip (`ripFrame.ts` keeps the torn galaxy in the view); a Big Freeze with no work in it (`finaleTiming.ts` fades it); the bare common-envelope pair (`pairEnvelope.ts` draws its cloud).
  - Mended in the LB-131 patch, not landed yet: an empty deep view shows one dim arrow to the nearest galaxy or star (`lostView.ts`), a click flies there.
  - Left, the owner parked it: a history per world.
  - Left: the end card still counts what is there after the crunch (`fateStatLines`).
  - Not checked: a cue at the zoom hold before a close-up; a planet on an oval orbit against the green band; the other low findings of 23 Nov; the dotted halo rings; the tour.
