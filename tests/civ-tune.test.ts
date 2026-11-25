import { describe, expect, test } from 'bun:test'
import { rmSync } from 'node:fs'
import { Rng } from '../src/sim/rng'
import { civDigest } from '../src/systems/civ/digest'
import { writeEvents } from '../scripts/civTune/events'
import { replay } from '../scripts/civTune/replay'
import { buildTimeline } from '../scripts/civTune/timeline'
import type { CivRecording, LightRow, Snap } from '../scripts/civTune/types'

/* A tiny hand-made recording: two galaxies of 40 lights 300 units apart, lights opening and closing, a merger, three minds and a fall, sampled every 10 s from 30 to 50 game-min. */
function tinyRecording(): CivRecording {
  const rng = new Rng(17)
  const start = 1800
  const end = 3000
  const every = 10
  const lights: LightRow[] = []
  const centres = [
    [100, 100],
    [400, 120],
  ]
  for (let i = 0; i < 80; i++) {
    const g = i < 40 ? 0 : 1
    const x = centres[g][0] + rng.gaussian() * 25
    const y = centres[g][1] + rng.gaussian() * 25
    const first = i % 7 === 0 ? start + 10 * rng.int(1, 60) : start
    const last = i % 11 === 0 ? Math.min(end, first + 10 * rng.int(10, 80)) : end
    lights.push({ sys: 1000 + i, bodyFirst: 5000 + i, bodyLast: 5000 + i, first, last, dwarf: i % 22 === 0 ? last + every : -1, keyFirst: 10 + g, keyLast: last >= 2400 && g === 1 ? 10 : 10 + g, xFirst: x, yFirst: y, xLast: x, yLast: y, at: first <= 2400 && last >= 2400 ? { 2400: [x, y, 10 + g] } : {}, belts: i % 3, giants: i % 2, icy: i % 4, z: 0.5 + (i % 5) * 0.2, mass: 0.5 + (i % 6) * 0.2 })
  }
  const snaps: Snap[] = []
  for (let t = start; t <= end; t += every) {
    const merged = t >= 2400
    const open = (g: number): number => lights.filter((l, i) => l.first <= t && l.last >= t && (merged || (i < 40 ? 0 : 1) === g)).length
    snaps.push({ t, size: 1000, lowX: 0, lowY: 0, galaxies: merged ? { 10: [250, 110, open(0), 200, 1] } : { 10: [100, 100, open(0), 100, 1], 11: [400, 120, open(1), 90, 1] } })
  }
  return {
    seed: 7,
    offset: 0,
    start,
    end,
    every,
    refs: [2400],
    lights,
    snaps,
    merges: [{ t: 2400, from: 11, to: 10 }],
    minds: [
      { sys: 1001, slot: 2, t: 1900, mode: 1 },
      { sys: 1045, slot: 0, t: 1960, mode: 2 },
      { sys: 1013, slot: 1, t: 2100, mode: 1 },
    ],
    falls: [{ sys: 1013, slot: 1, t: 2700, from: 7, to: 2, cause: 1 }],
    hash: '',
  }
}

describe('civTune replay', () => {
  test('the replay of a tiny recording is deterministic and its owner rows fold to the owner table', () => {
    const tl = buildTimeline(tinyRecording(), 2400)
    const a = replay(tl, 3)
    const b = replay(buildTimeline(tinyRecording(), 2400), 3)
    expect(civDigest(a.world)).toBe(civDigest(b.world))
    expect(a.census).toEqual(b.census)
    expect(a.world.civs.length).toBeGreaterThanOrEqual(3)
    expect(a.census.firstMinds).toBeCloseTo(1900 / 60, 6)
    const dir = `${process.env.TMPDIR ?? '/tmp'}/civ-tune-test-${process.pid}`
    const out = writeEvents(tl, 3, dir, {})
    rmSync(dir, { recursive: true, force: true })
    expect(out.ownerCheck).toBe(true)
    expect(out.rows).toBeGreaterThan(3)
    expect(a.world.lights.count + a.census.endedTps.length).toBeGreaterThan(0)
  })
})
