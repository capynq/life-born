---
paths:
  - "tests/**"
---

# Tests and pins

- The full suite is `bun run verify` (all of `tests/`, then timing tests alone, long goldens and build). A sim change runs it before its commit; other changes land with `land --quick` and are covered by `verify -- --head` in the background.
- `LONG_GOLDEN=1` adds the long cases, among them the 1,200-sim-second goldens, the three-seed spans of `tests/impact-rows-game.test.ts` and the galaxy A save and resume check: `LONG_GOLDEN=1 bun run guard -- --gb 8 --time 1500 bun test tests/default-universe-golden.test.ts tests/galaxy-a-resume.test.ts` (about 50 s). Run them for any sim change. `bun run verify` runs these two files; run the other long cases by hand.
- Timing tests (globe and climate "under 2 ms", galaxy centre "under 0.2 ms", forecast and reach timings, the 60 s binaries-sim rng case) fail under load: rerun them alone before calling it a failure. `bun run verify` runs the files listed in `scripts/verify/timing.ts` one at a time; add a new timing test there.
- Pins change only on purpose. List every re-pinned hash or exact-text test with its old and new values.
- Sim goldens: `DEFAULT_GOLDEN` (`src/save/format.ts`) and `tests/default-universe-golden.test.ts`, `tests/names-events-golden.test.ts`, `tests/determinism.test.ts`, `tests/resume-exact.test.ts`. A re-pin lists every one it moves.
- UI and render pins: `tests/cosmos-opening.test.ts` holds FNV hashes of `CONTROLS` and `LEGEND` (`src/ui/help.ts`), `tests/help-dialog.test.ts` their counts. Pixel checksums are in `tests/cosmos-opening.test.ts`, `tests/cosmos-render.test.ts`, `tests/zoom-lod.test.ts` and `tests/cosmos-fate-ui.test.ts`. Changing help text or render output means re-pinning these on purpose.
- Save fixtures are test data, not a compatibility promise. One that stands in the way of a change may be regenerated or deleted in the same commit; say so in the message.
- Exported trees lack the gitignored `out/bench` files, so the gravity lab fails there; that is not a regression.
