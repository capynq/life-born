import type { Exceptions } from './unused'

/* What the unused-code check lets by. It may only shrink: an entry that is no longer needed fails the check, and new code earns its place by being reached, not by a line here. */

export const UNUSED_CEILING = { files: 26, exports: 2 }

export const UNUSED: Exceptions = {
  files: {
    'scripts/artProbe.ts': 'hand tool: HUD pictures on whole device pixels',
    'scripts/camFlightProbe.ts': 'hand tool: the wheel during a camera flight',
    'scripts/camProbe.ts': 'hand tool: the camera probe',
    'scripts/civTune.ts': 'hand tool: civilisation model tuning replay',
    'scripts/galaxyRecords.ts': 'hand tool: the sim galaxy records',
    'scripts/lifeSim.ts': 'hand tool: the sim life numbers',
    'scripts/lifeTune.ts': 'hand tool: life tuning replay',
    'scripts/make-save-fixture.ts': 'hand tool: writes the save fixtures',
    'scripts/make-universes.ts': 'hand tool: makes the universes a new Story begins from',
    'scripts/moonCensus.ts': 'hand tool: the moon census',
    'scripts/planet-sheet.ts': 'hand tool: planet contact sheet',
    'scripts/render-bench.ts': 'hand tool: render bench in bun',
    'scripts/shots.ts': 'hand tool: in-game screenshots from a plan',
    'scripts/snapshot.ts': 'hand tool: writes the data of the gravity bench',
    'scripts/speedLock.ts': 'hand tool: speed lockstep across trees',
    'scripts/speedProbeWorlds.ts': 'hand tool: speedLock loads it by the PROBE variable',
    'scripts/vite.fonts.mjs': 'hand tool: Vite config for a copy of the tree',
    'scripts/wheelDriftProbe.ts': 'hand tool: how far the wheel target moves',
    'src/bench/worldLabBench.ts': 'hand tool: world model bench, run with bun',
    'src/bench/worldLabTicksRun.ts': 'hand tool: world tick bench driver, run with bun',
    'scripts/hole-ref/trace.ts': 'test reference: tests/close-hole-ref checks the hole close-up against it',
    'src/engine/index.ts': 'barrel that only tests import',
    'src/systems/world/index.ts': 'barrel nobody imports yet',
    'src/galaxies/forecast.ts': 'planned: galaxy forecast (LB-30)',
    'src/render/timelapseView.ts': 'planned: time-lapse (LB-31)',
    'src/ui/photoMode.ts': 'planned: photo mode (LB-31)',
  },
  exports: {
    'src/galaxies/forecast.ts#encounterOf': 'planned: galaxy forecast (LB-30)',
    'src/render/flight.ts#easeOut': 'dead: nothing calls it, delete it with the next change to flight.ts',
  },
}
