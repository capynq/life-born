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
