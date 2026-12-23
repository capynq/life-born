import { describe, expect, test } from 'bun:test'
import { WD_FLOOR_K, whiteDwarfTempK } from '../src/render/closeRemnant'
import { dwarfSurfaceLook } from '../src/render/closeStarLook'
import { pairRoles, turnsOnDrag } from '../src/render/selfKind'
import { buildSelfScene } from '../src/render/closeSelfBuild'
import { selfFocusOf } from '../src/app/selfFocus'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import { closeScreenInto } from '../src/render/closeup'
import { rogueTitleOf } from '../src/ui/describeStar'

describe('white dwarf look', () => {
  test('cools from blue-white toward orange and stops at a floor', () => {
    expect(whiteDwarfTempK(0)).toBeGreaterThan(14000)
    expect(whiteDwarfTempK(300)).toBeLessThan(whiteDwarfTempK(50))
    expect(whiteDwarfTempK(1e6)).toBe(WD_FLOOR_K)
  })

  test('it carries a faint mottling and no spots, in a colour that follows its cooling', () => {
    const kinds = [0, 300, 900, 5000].map((age) => dwarfSurfaceLook(5, whiteDwarfTempK(age)))
    expect(kinds.every((look) => look.spots === 0 && look.oblate === 0)).toBe(true)
    expect(kinds.map((look) => look.kind)).toEqual([...kinds.map((look) => look.kind)].sort())
    expect(new Set(kinds.map((look) => look.kind)).size).toBeGreaterThan(2)
  })
})

describe('turning a body with no system', () => {
  test('dragging turns a star, white dwarf and rogue planet but not a hole or neutron star', () => {
    expect(turnsOnDrag('star')).toBe(true)
    expect(turnsOnDrag('whiteDwarf')).toBe(true)
    expect(turnsOnDrag('rogue')).toBe(true)
    expect(turnsOnDrag('hole')).toBe(false)
    expect(turnsOnDrag('neutron')).toBe(false)
  })

  test('a rogue planet has one title in the card and the breadcrumb', () => {
    expect(rogueTitleOf('Mimi', 6)).toBe('Rogue planet · Mimi h')
  })
})

describe('a pair is drawn component by component', () => {
  test('before a death both are stars; once the primary has died A is the white dwarf and B the star', () => {
    expect(pairRoles('pair')).toEqual({ a: 'star', b: 'star' })
    expect(pairRoles('commonEnvelope')).toEqual({ a: 'star', b: 'star' })
    expect(pairRoles('wdStar')).toEqual({ a: 'whiteDwarf', b: 'star' })
    expect(pairRoles('accreting')).toEqual({ a: 'whiteDwarf', b: 'star' })
  })

  function frameOf(stage: number): FrameData {
    const col = (v: number): Float32Array => Float32Array.of(v)
    return {
      id: Int32Array.of(5646), kind: Uint8Array.of(Kind.Star), flags: Uint8Array.of(0), mass: col(0.5), age: col(900), life: col(0.2), rot: col(0), rotAge: col(0), feed: col(0), progenitor: col(0),
      holeJet: Uint8Array.of(0), holeState: Uint8Array.of(0), pairStage: Uint8Array.of(stage), pairMassA: col(0.83), pairMassB: col(0.18), pairSep: col(2), x: col(0), y: col(0), period: 1000, epochTime: 0,
    } as unknown as FrameData
  }
  const source = { seed: 7, specOf: () => ({ planets: [] }) as never, centres: () => [] }

  test('either star is a subject of its own: its kind, mass, age and spin, and the one that shines when none is named', () => {
    const [a, b, lead] = [0, 1, undefined].map((sun) => selfFocusOf(source, frameOf(3), 0, sun as 0 | 1 | undefined))
    expect([a?.kind, b?.kind, lead?.kind]).toEqual(['whiteDwarf', 'star', 'star'])
    expect(a?.mass).toBeCloseTo(0.83, 5)
    expect(b?.mass).toBeCloseTo(0.18, 5)
    expect(lead?.id).toBe(b?.id)
    expect(a?.id).not.toBe(b?.id)
    expect(a?.age).toBeLessThan(900)
    const [first, second] = [0, 1].map((sun) => selfFocusOf(source, frameOf(1), 0, sun as 0 | 1))
    expect([first?.kind, second?.kind]).toEqual(['star', 'star'])
    expect([first?.age, second?.age]).toEqual([900, 900])
    expect(first?.pair?.suns[1].base).toBeLessThan(first?.pair?.suns[0].base ?? 0)
  })

  test('the close-up of one star has the other at its true place, and the worlds round the middle of their paths', () => {
    for (const sun of [0, 1] as const) {
      const focus = selfFocusOf(source, frameOf(1), 0, sun)
      if (focus === null) {
        throw new Error('no focus')
      }
      const { self, frame } = buildSelfScene({ focus, starId: 5646, zoom: 1000, viewW: 427, viewH: 240, shiftX: 0, shiftY: 0, realTime: 0, time: 0, rigs: {} as never, globes: {} as never, viewLon: 0 })
      const at = self?.suns?.at
      expect(sun === 0 ? [at?.ax, at?.ay] : [at?.bx, at?.by]).toEqual([self?.cx, self?.cy])
      const apart = Math.hypot((at?.bx ?? 0) - (at?.ax ?? 0), (at?.by ?? 0) - (at?.ay ?? 0))
      expect(apart).toBeGreaterThan((self?.suns?.r[0] ?? 0) + (self?.suns?.r[1] ?? 0))
      const heart = closeScreenInto({ x: 0, y: 0 }, frame, 0, 0)
      expect(self?.heart).toEqual(heart)
      const [hx, hy] = focus.pair?.pair.regime === 'close' ? [heart.x, heart.y] : [at?.ax ?? 0, at?.ay ?? 0]
      expect(Math.hypot(hx - heart.x, hy - heart.y)).toBeLessThan(1e-6)
    }
  })
})
