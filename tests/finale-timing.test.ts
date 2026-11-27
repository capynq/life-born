import { describe, expect, test } from 'bun:test'
import { fateMilestones } from '../src/features/fate'
import { FATE } from '../src/config'
import {
  CRAWL_RATE,
  CRAWL_SIM_S,
  CRUNCH_PULLBACK,
  ENDED_STAGE,
  FATE_STAGE,
  FREEZE_END,
  FREEZE_FADE_FROM,
  GLOW_MAX,
  crawlCap,
  crunchWindowStart,
  finaleEnd,
  finaleStart,
  freezeMultiply,
  glowAt,
  grade,
  inFinale,
  pageEndOf,
  streaksOn,
  RIP_RIDE_S,
  WHITE_LEAD_S,
  WHITE_MAX,
  whiteAt,
} from '../src/app/finaleTiming'
import { FinaleGuide } from '../src/app/finaleGuide'

function stone(fate: 'crunch' | 'rip', kind: string): number {
  const found = fateMilestones(fate).find((m) => m.kind === kind)
  if (found === undefined) {
    throw new Error(`missing ${kind}`)
  }
  return found.at
}

describe('finale timing', () => {
  test('the freeze fade runs from the page constants and ends at the rip end time', () => {
    expect(FREEZE_FADE_FROM).toBe(2400)
    expect(FREEZE_END).toBe(3900)
    expect(finaleStart('freeze')).toBe(FREEZE_FADE_FROM)
    expect(finaleEnd('freeze')).toBe(FREEZE_END)
    expect(FREEZE_END).toBeGreaterThan(stone('rip', 'rip') - 1)
  })

  test('the crunch window opens at a tenth of the collapse before its end', () => {
    const turn = stone('crunch', 'turnaround')
    const end = stone('crunch', 'crunch')
    expect(crunchWindowStart()).toBeCloseTo(end - 0.1 * (end - turn), 6)
    expect(finaleStart('crunch')).toBeCloseTo(crunchWindowStart(), 6)
    expect(finaleEnd('crunch')).toBe(end)
  })

  test('rip finale starts at the galaxy tear and ends at the rip end', () => {
    expect(finaleStart('rip')).toBe(stone('rip', 'ripGalaxies'))
    expect(finaleEnd('rip')).toBe(stone('rip', 'rip'))
  })

  test('the default fate has no finale, no grade and no streaks', () => {
    expect(finaleStart('lambda')).toBeNull()
    expect(finaleEnd('lambda')).toBeNull()
    expect(grade('lambda', 3000)).toBeNull()
    expect(inFinale('lambda', 3000)).toBe(false)
    expect(streaksOn('lambda', 3000, false)).toBe(false)
    expect(crawlCap('lambda', 3000)).toBeNull()
    expect(pageEndOf('lambda', FREEZE_END + 1)).toBeNull()
  })

  test('freeze ends as a page end only at freeze_end, never before', () => {
    expect(pageEndOf('freeze', FREEZE_END - 0.001)).toBeNull()
    expect(pageEndOf('freeze', FREEZE_END)).toBe('freeze')
    expect(pageEndOf('crunch', FREEZE_END + 1)).toBeNull()
  })

  test('the freeze multiply is neutral before the fade, then darkens toward dark red', () => {
    expect(freezeMultiply(FREEZE_FADE_FROM - 1)).toBeNull()
    const start = freezeMultiply(FREEZE_FADE_FROM)
    expect(start).not.toBeNull()
    expect(start?.every((c) => c === 1)).toBe(true)
    const mid = freezeMultiply((FREEZE_FADE_FROM + FREEZE_END) / 2)
    const end = freezeMultiply(FREEZE_END)
    expect(mid).not.toBeNull()
    expect(end).not.toBeNull()
    const [r, g, b] = end ?? [1, 1, 1]
    expect(r).toBeGreaterThan(g)
    expect(g).toBeCloseTo(b, 9)
    expect(r).toBeLessThan(0.6)
    expect(g).toBeLessThan(0.1)
    expect(freezeMultiply(FREEZE_END + 500)).toEqual(end)
  })

  test('the crunch bloom rises smoothly from 1 to glow_max across the window', () => {
    const from = crunchWindowStart()
    const to = stone('crunch', 'crunch')
    expect(glowAt('crunch', from)).toBeCloseTo(1, 9)
    expect(glowAt('crunch', to)).toBeCloseTo(GLOW_MAX, 9)
    expect(glowAt('crunch', (from + to) / 2)).toBeGreaterThan(1)
    expect(glowAt('crunch', from - 100)).toBeCloseTo(1, 9)
    let previous = 1
    for (let t = from; t <= to; t += 5) {
      const g = glowAt('crunch', t)
      expect(g).toBeGreaterThanOrEqual(previous - 1e-12)
      previous = g
    }
  })

  test('the crawl caps the speed only in the last crawl_sim_s before the crunch end', () => {
    const end = stone('crunch', 'crunch')
    expect(crawlCap('crunch', end - CRAWL_SIM_S - 1)).toBeNull()
    expect(crawlCap('crunch', end - CRAWL_SIM_S)).toBe(CRAWL_RATE)
    expect(crawlCap('crunch', end - 1)).toBe(CRAWL_RATE)
    expect(crawlCap('rip', end)).toBeNull()
  })

  test('streaks run in the rip after the galaxy tear and in the crunch window, and stop once the universe has ended', () => {
    const tear = stone('rip', 'ripGalaxies')
    expect(streaksOn('rip', tear - 1, false)).toBe(false)
    expect(streaksOn('rip', tear, false)).toBe(true)
    expect(streaksOn('rip', stone('rip', 'rip') - 1, true)).toBe(false)
    expect(streaksOn('crunch', crunchWindowStart() + 1, false)).toBe(true)
    expect(streaksOn('crunch', crunchWindowStart() - 1, false)).toBe(false)
    expect(streaksOn('crunch', crunchWindowStart(), true)).toBe(false)
  })

  test('the finale window is open between its start and its end only', () => {
    expect(inFinale('freeze', FREEZE_FADE_FROM - 1)).toBe(false)
    expect(inFinale('freeze', FREEZE_FADE_FROM + 1)).toBe(true)
    expect(inFinale('freeze', FREEZE_END)).toBe(false)
    expect(FATE.from).toBeLessThan(FREEZE_FADE_FROM)
  })
})

describe('the crunch white-out and the finale stage', () => {
  const end = stone('crunch', 'crunch')

  test('the white-out is nil outside the crunch and before its lead, and grows to its maximum at the end', () => {
    expect(whiteAt('rip', end)).toBe(0)
    expect(whiteAt('lambda', end)).toBe(0)
    expect(whiteAt('crunch', end - WHITE_LEAD_S - 1)).toBe(0)
    expect(whiteAt('crunch', end - WHITE_LEAD_S / 2)).toBeGreaterThan(0.2)
    expect(whiteAt('crunch', end - WHITE_LEAD_S / 2)).toBeLessThan(WHITE_MAX)
    expect(whiteAt('crunch', end)).toBeCloseTo(WHITE_MAX, 9)
  })

  test('the crunch guide eases the zoom out to a fraction of where it began, and the rip guide waits for the ride', () => {
    const crunch = new FinaleGuide('crunch')
    const start = { x: 5, y: -2, zoom: 4 }
    expect(crunch.pose(finaleStart('crunch') ?? 0 - 1, start)).not.toBeNull()
    const last = crunch.pose(end, { x: 0, y: 0, zoom: 1 })
    expect(last?.zoom).toBeCloseTo(4 * CRUNCH_PULLBACK, 9)
    expect(last?.x).toBe(5)
    const rip = new FinaleGuide('rip')
    const tear = stone('rip', 'ripGalaxies')
    expect(rip.pose(tear + 1, start)).toBeNull()
    const held = rip.pose(tear + RIP_RIDE_S + 1, start)
    expect(held).not.toBeNull()
    const later = rip.pose(stone('rip', 'rip') - 1, start)
    expect(later === null ? 0 : later.zoom).toBeLessThan(start.zoom)
    expect(later === null ? 0 : Math.abs(later.x)).toBeGreaterThan(Math.abs(start.x))
  })

  test('each fate names its last era from the start of its finale', () => {
    expect(FATE_STAGE).toEqual({ crunch: 'collapse', rip: 'tearing', freeze: 'fading' })
    expect(ENDED_STAGE).toBe('the end')
  })
})
