import { describe, expect, test } from 'bun:test'
import { TourWorlds, TOUR_WORLD_CHECK_MS, type TourWorldsDeps } from '../src/app/tourWorlds'
import type { SavedRef } from '../src/save/format'

const PLANET = { name: 'Ator e' }

function frameOf(ids: number[], xs: number[]) {
  return { epoch: 'cosmos', count: ids.length, id: Int32Array.from(ids), x: Float32Array.from(xs), y: new Float32Array(ids.length), period: 1e9 }
}

function rig(parts: { saved?: SavedRef[]; civs?: { homeHost: number; slot: number }[]; alive?: { hostId: number; slot: number }[]; habitable?: { id: number; bestIndex: number }[]; lost?: string[] } = {}) {
  const clock = { t: 0 }
  const frame = frameOf([1, 2, 3, 4], [10, 20, 30, 40])
  const lost = new Set(parts.lost ?? [])
  const calls = { worlds: 0 }
  const deps = {
    client: { latest: frame },
    camera: { x: 0, y: 0 },
    habitability: {
      worlds: (_f: unknown, out: { id: number; x: number; y: number; bestIndex: number }[]) => {
        calls.worlds++
        out.length = 0
        for (const h of parts.habitable ?? []) {
          out.push({ id: h.id, x: 0, y: 0, bestIndex: h.bestIndex })
        }
        return out
      },
    },
    lookup: {
      worldStateOf: () => ({ cls: 'temperate', tempK: 290 }),
      slotAt: (_f: unknown, at: number, slot: number) => (lost.has(`${frame.id[at]}:${slot}`) ? { state: 'absent', planet: undefined } : { state: 'present', planet: PLANET }),
    },
    saved: { rows: parts.saved ?? [] },
    civs: { civs: new Map((parts.civs ?? []).map((c, i) => [i, { ...c }])) },
    life: { aliveRows: parts.alive ?? [] },
    civLine: (host: number, slot: number) => ((parts.civs ?? []).some((c) => c.homeHost === host && c.slot === slot) ? 'the Kelani · among the stars' : undefined),
    now: () => clock.t,
  } as unknown as TourWorldsDeps
  return { worlds: new TourWorlds(deps), clock, calls }
}

describe('tour worlds', () => {
  test('saved worlds come first, then civilisations, then life, then habitable; each world once per lap', () => {
    const r = rig({
      saved: [{ kind: 'planet', id: 4, planet: 0 }],
      civs: [{ homeHost: 3, slot: 1 }],
      alive: [{ hostId: 2, slot: 0 }],
      habitable: [{ id: 1, bestIndex: 0 }],
    })
    const keys = [r.worlds.next(), r.worlds.next(), r.worlds.next(), r.worlds.next()].map((t) => t?.key)
    expect(keys).toEqual(['w4.0', 'w3.1', 'w2.0', 'w1.0'])
    expect(r.worlds.next()?.key).toBe('w4.0')
  })

  test('within a tier the nearest world to the camera goes first, and a civ world is captioned with its civ', () => {
    const r = rig({ civs: [{ homeHost: 4, slot: 0 }, { homeHost: 2, slot: 1 }] })
    const first = r.worlds.next()
    expect(first?.key).toBe('w2.1')
    expect(first?.kind === 'world' && first.caption).toBe('Ator e · the Kelani · among the stars')
  })

  test('a lost world and a world of an unknown star are left out; a world listed twice is offered once', () => {
    const r = rig({ saved: [{ kind: 'planet', id: 1, planet: 0 }, { kind: 'planet', id: 99, planet: 0 }], alive: [{ hostId: 2, slot: 0 }], habitable: [{ id: 2, bestIndex: 0 }], lost: ['1:0'] })
    expect([r.worlds.next(), r.worlds.next(), r.worlds.next()].map((t) => t?.key)).toEqual(['w2.0', 'w2.0', 'w2.0'])
    expect(r.worlds.alive(1, 0)).toBe(false)
    expect(r.worlds.alive(2, 0)).toBe(true)
  })

  test('nothing to offer gives null, and has() reads at most once per check interval', () => {
    const r = rig()
    expect(r.worlds.next()).toBeNull()
    expect(r.worlds.has()).toBe(false)
    const reads = r.calls.worlds
    r.worlds.has()
    r.worlds.has()
    expect(r.calls.worlds).toBe(reads)
    r.clock.t += TOUR_WORLD_CHECK_MS
    r.worlds.has()
    expect(r.calls.worlds).toBe(reads + 1)
  })
})
