/* Test files that assert a wall-clock bound, or are known to run past their time limit on a busy machine. They run one at a time after the shards. Only what is named here may fail an assertion once and pass on a second run. Besides that, a shard's file with a test cut off at its time limit gets one more run, alone (verify/rerun.ts, starved). */

export interface TimingFile {
  /* Tests that assert a wall-clock bound, by full name as bun prints it, or 'all' for a file that holds nothing else. */
  wallClock?: 'all' | readonly string[]
  /* Tests that prove something else but run long: excused only when they timed out. */
  slow?: readonly string[]
}

export const TIMING: Readonly<Record<string, TimingFile>> = {
  'tests/binaries-sim.test.ts': { slow: ['binaries sim > the feature draws nothing from region.rng before its first divergence from a run without the feature'] },
  'tests/city-life.test.ts': { wallClock: ['a frame of a city at war costs the page under 2 ms at the common windows'] },
  'tests/city-surface.test.ts': { wallClock: ['the city from the page’s tables > the game path (record and paint) stays inside the Closer budget'] },
  'tests/civ-cost.test.ts': { wallClock: 'all' },
  'tests/civ-traffic-budget.test.ts': { wallClock: ['galaxy traffic budget > their marks build and draw under 1 ms median'] },
  'tests/civ-watch-mode.test.ts': {},
  'tests/climate.test.ts': { wallClock: ['climate timing > generateClimate median is under 40 ms over 10 seeds', 'climate timing > 96 px globe with climate draws in under 2 ms median'] },
  'tests/close-hole.test.ts': { wallClock: ['hole close-up cost > a 24 px hole, feeding with jets on a turned axis, draws in under 2 ms median', 'hole close-up cost > bending 900 background points takes under 1 ms median, and a size builds in under 150 ms'] },
  'tests/clouds.test.ts': { wallClock: ['a clouded globe > its veil is cut in under 4 ms median at the widest map'] },
  'tests/colonies.test.ts': { wallClock: ['how it is drawn > budget: a full colony on a globe 120 px across stays under 0.2 ms'] },
  'tests/galaxy-borders.test.ts': { wallClock: ['timing > twelve galaxies of about 25 members update and show well inside the guard'] },
  'tests/galaxy-centre.test.ts': { wallClock: ['galaxy centre follows the members now > the per-frame centroid for 10 galaxies of 300 members stays under 0.2 ms'] },
  'tests/galaxy-forecast.test.ts': { wallClock: ['galaxy encounter forecasts > 24 galaxies cost under a millisecond a tracker run'] },
  'tests/galaxy-form-budget.test.ts': { wallClock: 'all' },
  'tests/galaxy-mark.test.ts': { wallClock: ['reading how the stars of a galaxy lie > budget: a galaxy of a thousand stars is read in well under half a millisecond'] },
  'tests/living-worlds-cost.test.ts': { wallClock: 'all' },
  'tests/map-pulsar.test.ts': { wallClock: ['a neutron star moves calmly > the largest of them draws in under 3 ms median at the close-up size'] },
  'tests/relief-ground.test.ts': { wallClock: ['the ground a globe shows > one turn of work stays inside the shared budget'] },
  'tests/relief-shade.test.ts': { wallClock: ['the materials > a card waiting for a finer ground stops waiting once the deck it turned to is made'] },
  'tests/story-hints-guide.test.ts': { wallClock: ['costs a tenth of a millisecond a frame, and never more than two'] },
  'tests/story-river-speed.test.ts': { wallClock: 'all' },
  'tests/surface.test.ts': { wallClock: ['surface generation > generation time per surface is printed and stays under the target', 'globe renderer > 96 px globe draws in under 2 ms median'] },
  'tests/sys-trips.test.ts': { wallClock: ['cost > a refresh stays under a step (0.02 ms target) at a typical seat, at a clock a year a frame and at one far faster'] },
  'tests/system-traffic-trips.test.ts': { wallClock: ['drawing the rows > budget: a full table (192 rows) draws in well under a millisecond'] },
  'tests/system-traffic.test.ts': { wallClock: ['drawing the craft > budget: the busiest system with 16 legs draws in well under a millisecond'] },
  'tests/weather.test.ts': { wallClock: ['weather timing > 96 px globe with clouds draws in under 2 ms median'] },
  'tests/world-traffic.test.ts': { wallClock: ['the marks on the globe > budget: the busiest plan draws well under half a millisecond, capped in marks'] },
  'tests/world-war.test.ts': { wallClock: ['a war on the watched home world > budget: the war layer on a 120 px globe grid stays well under a millisecond'] },
}

/* Test files that read the real clock and assert no speed: a new one belongs here, with why, or in TIMING (tests/verify.test.ts). */
export const UNTIMED: Readonly<Record<string, string>> = {
  'tests/arrival.test.ts': 'only that a stamp is not before the start',
  'tests/block-steps.test.ts': 'gives up waiting after 10 s',
  'tests/checks/rules.test.ts': 'the clock is named in sample source text',
  'tests/cosmos.test.ts': 'gives up waiting after 10 s',
  'tests/galaxy-records-saves.test.ts': 'gives up waiting after 20 s',
  'tests/gravity-pool.test.ts': 'gives up waiting after 10 s',
  'tests/input/view-lock.test.ts': 'the time of a frame',
  'tests/kind-softening.test.ts': 'gives up waiting after 10 s',
  'tests/one-shot-globes.test.ts': 'the time of a frame',
  'tests/profile.test.ts': 'the clock of a profiler',
  'tests/story-near-ground.test.ts': 'a made-up clock that goes on at each look',
  'tests/touching-parts.test.ts': 'a made-up clock starts after the real one',
  'tests/resume-exact.test.ts': 'gives up waiting after 10 s',
  'tests/run-guard.test.ts': 'gives up waiting after 10 s',
  'tests/touch-page.test.ts': 'a made-up clock starts at the real one',
  'tests/world-sim-tables.test.ts': 'gives up waiting after 20 s and more',
}

/* Run with LONG_GOLDEN=1, which only adds cases, so a run that has these has no use for them without it. */
export const LONG_GOLDEN_TESTS: readonly string[] = ['tests/default-universe-golden.test.ts', 'tests/galaxy-a-resume.test.ts']

/* Taken by a quick run of a sim change, whatever the imports say, beside the long ones. */
export const SIM_ALWAYS_TESTS: readonly string[] = ['tests/default-universe-golden.test.ts', 'tests/resume-exact.test.ts']
