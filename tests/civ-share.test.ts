import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivRoster } from '../src/app/civRoster'
import { galaxyShares, shareViewOf } from '../src/app/civShare'
import { civFrame } from '../src/features/civs'
import type { FrameData } from '../src/worker/protocol'
import { FIXTURE_600, foundTestCivs, openSave, settle } from './helpers/civSim'

const TIMEOUT = 300_000
const LOOK = { seed: 7, hueOf: () => '#9fe0e6', patternOf: () => 0, emblemOf: (civ: number) => `e${civ}` }

function bookOfModel(): { book: CivBook; hosts: number[] } {
  const host = openSave(FIXTURE_600)
  foundTestCivs(host, 6)
  const start = host.region.steps
  while (host.region.steps < start + 900) {
    host.region.step()
  }
  settle(host)
  const t = civFrame(host.region)
  const frame = { count: 0, id: new Int32Array(0), sysId: new Int32Array(0), kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), time: 0, epochTime: 0, worldYear: host.region.civ!.year(), ...t } as unknown as FrameData
  const book = new CivBook()
  book.read(frame)
  const hosts = [...new Set(Array.from({ length: book.count }, (_, r) => book.host[r]))]
  return { book, hosts }
}

describe('the share bar (LB-124)', () => {
  test('on the model’s own tables, a galaxy holding every settled star shows each civ’s rail count, and the bar sums to the rail', () => {
    const { book, hosts } = bookOfModel()
    expect(book.civs.size).toBeGreaterThanOrEqual(6)
    const roster = new CivRoster(7)
    roster.observe(book, 0, book.worldYear)
    const rail = new Map(roster.rows(book, 0).filter((r) => !r.ended).map((r) => [r.civ, r.stars]))
    const members = new Set(hosts)
    for (const info of book.civs.values()) {
      members.add(info.seatHost >= 0 ? info.seatHost : info.homeHost)
    }
    const share = galaxyShares(book, members, members.size + 40)
    expect(share.civs.map((c) => c.civ)).toEqual([...rail.keys()].sort((a, b) => a - b))
    for (const c of share.civs) {
      expect(c.here).toBe(rail.get(c.civ) as number)
      expect(c.total).toBe(rail.get(c.civ) as number)
    }
    expect(share.settled).toBe([...rail.values()].reduce((a, b) => a + b, 0))
    expect(share.rest).toBe(members.size + 40 - share.settled)
  }, TIMEOUT)

  test('a galaxy holding part of a civ’s stars shows that part, says how many it has in all, and orders segments by founding', () => {
    const { book, hosts } = bookOfModel()
    const half = new Set(hosts.filter((_, k) => k % 2 === 0))
    const share = galaxyShares(book, half, 5000)
    expect(share.civs.map((c) => c.civ)).toEqual([...share.civs.map((c) => c.civ)].sort((a, b) => a - b))
    for (const c of share.civs) {
      expect(c.here).toBeLessThanOrEqual(c.total)
    }
    const view = shareViewOf(share, LOOK)
    expect(view?.segments.length).toBe(share.civs.length)
    const partial = share.civs.find((c) => c.here < c.total)
    if (partial !== undefined) {
      expect(view?.segments.find((s) => s.civ === partial.civ)?.tip).toContain(`${partial.total} in all`)
    }
  }, TIMEOUT)

  test('a galaxy no civ holds has no bar; a small share shows no emblem', () => {
    const book = new CivBook()
    expect(shareViewOf(galaxyShares(book, new Set([1, 2]), 300), LOOK)).toBeNull()
    const view = shareViewOf({ civs: [{ civ: 3, here: 2, total: 2 }, { civ: 5, here: 60, total: 60 }], settled: 62, rest: 38 }, LOOK)
    expect(view?.segments.map((s) => s.emblem)).toEqual(['', 'e5'])
    expect(view?.segments[1].tip).toMatch(/^The [A-Z][a-z]+: 60 stars$/)
    expect(view?.restTip).toBe('38 stars nobody holds')
  })
})
