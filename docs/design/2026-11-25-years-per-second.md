# The clock in years per second (LB-118)

Owner decision, docs/decisions.md 2026-11-25: the player picks "1 SEC = X YEARS" in the bottom panel. Holding a world, a system or a civ's phase no longer slows the clock. One exception, built by LB-9: an open ask holds at 1 yr/s, then the player's pick returns.

## Mapping: rate = speed x pace scale

- One number is the player's pick: the rate in game-s per wall second (1 = today's 1x = 2.78 Myr/s). `SpeedControl.speed` is that number, `years = rate x YEARS_PER_GAME_SECOND`. Opening beats, the finale cap, first-light skip, the `speed=` param and the save all keep speaking in these units, so every old multiplier is already a valid value.
- The worker gets two numbers, `wireOf(rate)`: at or above 0.25 the speed is the rate and the scale is 1 (today's path, bit for bit); below 0.25 the speed is 0.25 and the scale is `rate / 0.25`. Carrying a slow stop on speed 0.25 keeps the product continuous when the player steps down from 0.25x, so the worker's eased scale never bursts above the old rate.
- `setPace` takes any scale: `PaceEase.retarget` calls `clampScale` (1e-8 to 1, non-finite to 1) and eases in log space (0.4 s a decade, at most 3 s); `SimHost` multiplies `clampSpeed(speed) x pace.scale` and nothing reads the rung table. The slowest stop (1 yr/s) is rate 3.6e-7, scale 1.44e-6. No `src/worker`, `src/sim`, `src/engine`, `src/features` or `src/save` change; the save shape and `RULES_VERSION` stay.

## The ladder

Fifteen stops, yr/s: 1, 10, 100, 1 K, 10 K, 100 K, then 0.25x = 694 K, 0.5x = 1.4 M, 1x = 2.8 M (default), 2x 5.6 M, 4x 11 M, 8x 22 M, 16x 44 M, 32x 89 M, 64x 180 M. The first six are new decade stops; the last nine are today's nine stops, unchanged (0.25x and 0.5x stay as they are, the stops with scale 1). `[` and `]` and the slider step one stop; `\` resets to 1x. The slider has 15 even steps; the lag marker sits by index.

## What the player sees

- Dock (`.controls .speed`): the owner's phrase in short units, `1 SEC = 1 YR`, `1 SEC = 100 KYR`, `1 SEC = 2.8 MYR`, `1 SEC = 180 MYR`, at a fixed minimum width. The track tooltip and `aria-valuetext` say it long: `1 SEC = 2.8 MILLION YEARS`. The reset tip reads "Already at the default speed". Lag reads `1 SEC = 180 MYR · running at 58 MYR`.
- Pill (`.speed-pill`): PAUSED only, as today; it never showed a rate.
- HUD focus line (`.hud-focus`): a selection's fact when there is one, else `1 SEC = <years>` at the commanded rate (long form), PAUSED when paused. The `slow` parameter of `focusLineOf` goes: the stop no longer decides. The HUD speed line (shown only at the end) uses the same labels.
- Not changed, because `src/save` is off limits: the welcome-back note in `src/save/away.ts` still says "resumes at 1x, not the Nx you left it at" (still true: 1x is the default stop).

## Saves and old multipliers

`view.speed` stays a number in rate units. An old save holds 0.25 to 64: `resumeSpeed` keeps 0 (paused), keeps 0.25 to 4, and returns anything above 4 to the default, exactly as now, with no migration. A new save at a decade stop holds a small number (3.6e-7 to 3.6e-2) that snaps to its own stop and comes back as saved. `speed=` URL values snap to the nearest stop by plain distance (ties to the slower), so `speed=0.01` lands on 10 kyr/s; `snapToRung(0.01)` was 0.25 before.

## Deleted

- `PaceControl`'s focus machinery: the wish, the dwell, the rung order, autopilot, `parseRung`, the `rung=` dev param, the `setRung` hook and the `--rung` trace flag. No test needs them: a dev hook `setYears(years)` and `trace.ts --years` replace them. `Rung` and `RUNG_SCALE` stay in `src/worker/pace.ts` (off limits here; `tests/pace.test.ts` and `tests/frame-clock.test.ts` use them) but nothing on the page imports them: dead code for a later worker pass. Also gone: `formatEffective` (the old EFF label) and the `SPEED Nx` HUD text.
- Autopilot no longer overrides the pick (the tour, the finale and the opening change the rate only through `setRate`, as before).
- `PaceControl` stays as the one sender of `setSpeed` and `setPace` (one writer): it sends nothing slow before the bang (a step is 25.7 h at 1 yr/s and the bang is step-keyed), and it is where the ask hold lives.

## The ask hold (hook for LB-9)

`PaceDeps.hold(): number | null` returns a rate in game-s per wall second to hold at (LB-9 returns `scaleForYearsPerSecond(1)` while an ask is open), or null. The commanded rate is `min(pick, hold)`; releasing it sends the pick again. The dock keeps showing the pick, the HUD focus line shows the held rate. Nothing returns non-null yet.

## Page clock between steps

Without a civ loop `worldYear` moves only at steps (25.7 h apart at 1 yr/s), so orbits froze between them. `VisualClock` now adds the commanded rate times the time since the last frame, capped at one step, so V is continuous and never runs ahead of the next step. At a stop with scale 1 nothing runs (same as today).

## 2026-11-27: a steady control, a finer ladder, and the hold for the civilisation you look at (LB-128)

Owner, 2026-11-27 (docs/decisions.md): the control must not stretch when the machine cannot hold the pick (the lag words become an optional tooltip); more stops on one ladder, from a few months a second for civilisations to millions of years for galaxies, with the ranges visibly divided; and question 6: the clock slows by itself for the civilisation you watch or have selected while it is in its fast ages.

### Before

At the fastest stop on a late universe the readout grew from `1 sec = 180 Myr` to `1 sec = 180 Myr · running at 36 Myr` about 2 s after the pick, so the readout went from 126 to 265 px and the dock from 722 to 861 px, re-centred and moved every button; it changed again as the measured rate moved (32 to 38 Myr). Watching a civilisation added the "Their pace" text button (+89 px). The ask hold wrote `1 sec = 1 yr · held for a choice` into the readout. A key press reached the readout on the next animation frame (20 to 50 ms).

### The ladder

28 stops, all on one track; neighbours differ by 2 to 2.5 (250 kyr to 694 kyr is 2.8). The nine multiplier stops (0.25x to 64x), the default (1x = 2.8 Myr/s) and the six old decade stops are unchanged, so `snapToRung`, old saves, the `speed` param, `setYears`, the opening, the tour and the finale keep their meaning.

| band | stops (a second) | what visibly moves |
|---|---|---|
| Orbits | 3 mo, 6 mo, 1 yr, 2 yr, 5 yr | planets and moons go round; the HUD age counts years and months |
| Peoples | 10, 25, 50, 100, 250, 500 yr | a people's home ages: farms, cities, the space age (their pace uses 10 and 100) |
| Stars | 1, 2.5, 5, 10, 25, 50, 100, 250 kyr | peoples spreading from star to star, probes |
| Galaxies | 694 kyr, 1.4, 2.8, 5.6, 11, 22, 44, 89, 180 Myr | stars live and die, galaxies form and merge (the old multipliers, scale 1) |

New: every Orbits, Peoples and Stars stop except 1, 10, 100, 1 K, 10 K and 100 K. No stop was added between the doublings of the Galaxies band: they already meet the 2 to 2.5 rule, an extra stop there would move `snapToRung` for in-between multipliers and the among-the-stars steps of their pace, and the felt gap was 100 kyr to 694 kyr (now 250 kyr and the 2.8 step). Labels are exact and short (`yearsShort` in `src/ui/rateLabel.ts`: `3 mo`, `2.5 kyr`; long words `3 months`, `2.5 thousand years`); `formatYearsShort` itself is unchanged.

Bands are named by what moves at their rates. Each has an anchor for a band jump: 1 yr, 100 yr, 10 kyr, 2.8 Myr. `{` and `}` jump to the anchor of the band below or above; a click on a band's name does the same.

Sub-year stops: 3 months a second is rate 9.0e-8, wire speed 0.25 and scale 3.6e-7, 36 times the worker's floor of 1e-8 (the floor would allow down to about 10 days a second). The world year from the worker is whole years (`CivPacer`), so the page interpolates: the visual clock already moves orbits between steps at the commanded rate, and below 1 kyr/s the HUD age now reads in whole years (`Age 11,748,689,481 yr`), with the month below 1 yr/s (`… yr 4 mo`), never running backwards by less than two years. Nothing else moves at these stops today (the countries and cities of W4 will).

### The control

`src/ui/clockDock.ts`: the readout (`.speed`, 112 px at UI scale 1, 14 px text), the track (`.speed-track`, 224 px) and one mark (`.speed-mark`, a tap-size button) keep one width at every stop and in every state; the dock is 836 px at UI scale 1, 1,043 at 1.25 and 1,250 at 1.5 (before: 716 at rest, up to 950 with their pace and lag; 1,070 at rest at 1.5).
- The readout always shows the rate the clock runs at: the pick, or the held rate in gold. Lag never reaches it.
- The track: a tick per stop, a tall tick at the default, a tint per band (the current band brighter), dividers between bands and the band names under it (the current one bright). The thumb is the pick. A gold bar marks a held rate; the hollow gold square marks what the machine runs while it lags.
- The mark, in a slot kept for it, shows one thing, in this order: an open ask (hourglass), the hold for the civilisation looked at (a lock; a click lets go), their pace while watching (the eye, pressed while on; replaces the "Their pace" text button), lag (a warning sign; its words, "Your machine holds about 36 Myr a second, slower than 180 Myr", in the tooltip on hover and focus). Empty, it keeps its space.
- Beside the card (integrator review): with a card open the dock is laid out in the width left of it (`#ui:has(> .card) .controls`, CSS only). While that width is short the track shrinks first, down to 128 px at UI scale 1 (then only the current band is named, a container query on the track); the readout and the mark keep their widths, so the dock's width depends only on the viewport, the UI scale and whether a card is open. Where even the floor does not fit (1280 wide at UI scale 1.25 and 1.5) the dock stays across the bottom and the card stops above it, as the rail and the log already do. Both choices are one `clamp` step on `--dock-free` against `--dock-floor`.
- Band names span their bands (the first set left, the last right), at least 6 px apart; the current one is white, the rest at half strength. The empty mark slot is a faint well in the group's divider colour, not a hole.
- A pick shows at once: `PaceControl.onSync` repaints the readout and the thumb on the input event, before any frame.

### The hold for the civilisation you look at (question 6)

`src/app/civHold.ts`, built by `CivPage.attachWatch`, handed to `PaceControl.attachHold` (the one hold hook, `min(pick, hold)`; PaceControl stays the one sender, SpeedControl owns the pick).
- When: the selection is a civilisation's seat or home world, or its home star (the card on that place, or a pick on the rail), and the civ is in a home stage (rising, farms, cities, space) that has not outstayed three times its usual length, not waiting on its leap, and the age that is on or coming (farms for a rise: 10 kyr; cities 225 yr; space 2.3 kyr, five times under ice) would last under 3 s at the pick.
- The rate: their pace's own choice for the stage (a second `TheirPace`): a rise cruises at the stop that makes its predicted rest last about 10 s and gears down to 100 yr/s as it ends, so farming starts at its own pace instead of inside the worker's 0.4 s-a-decade ease; farms 100 yr/s, cities 10 yr/s, space 100 yr/s (1 kyr/s under ice).
- Shown: the readout in gold at the held rate, the thumb on the pick (dimmed), a gold bar at the held rate, the lock mark with "Held for the Nynolan: their farming age would pass in a blink at 1 sec = 2.8 Myr. Click to let go, or [ and ] to pick your own".
- Let go: a click on the mark, or any pick (keys, slider, band jump, band name, the reset key), even one on the stop already picked (`SpeedControl.pickCount`). A step or a band jump while held starts from the held rate the readout shows. The hold stays off until the selection changes.
- Precedence: the end, the opening, the tour and a finale (`opening.busy`, the tour's autopilot) and watch mode (its own pace, or the player's pick in it) switch the hold off. An open ask is the worker's 1 yr/s ceiling (unchanged); it is lower than any hold, and the dock shows the ask first.
- `paceInfo()` reports `pickYearsPerSecond` and `hold` (`yearsPerSecond`, `civ`).

### Their pace now

Every stop it uses is found by rate (`STOP` in `src/app/theirPace.ts`): 10 yr, 100 yr, 1 kyr, 0.25x, 1x, 4x, 8x. Home stages keep their rates. The rise's cruise and ramp now pick from the finer stops, so they sit within a factor 2 to 2.5 of their target instead of 10 (a 6 Myr rise cruises at 250 kyr/s, 24 s, where it took 100 kyr/s, 60 s). Among the stars it still steps by doublings between 1x and 8x.
