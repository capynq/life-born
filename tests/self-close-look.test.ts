import { describe, expect, test } from 'bun:test'
import { WD_FLOOR_K, whiteDwarfTempK } from '../src/render/closeRemnant'
import { dwarfSurfaceLook } from '../src/render/closeStarLook'
import { pairRoles, turnsOnDrag } from '../src/render/selfKind'
import { buildSelfScene } from '../src/render/closeSelfBuild'
import { selfFocusOf } from '../src/app/selfFocus'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import type { SelfFocus } from '../src/render/closeSelfTypes'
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

  function focus(kind: SelfFocus['kind'], dwarf: boolean): SelfFocus {
    return {
      kind, id: 3, mass: 12, age: 100, giant: false, protostar: false, omega: 1, periodS: 6, pulsar: false, beam: 0, lambda: 0, jet: false, wind: false, axis: 0, disc: null,
      companion: { mass: 6, dwarf, angle: 0.5 }, rogue: null,
    }
  }
  const input = (f: SelfFocus) => ({ focus: f, starId: 3, zoom: 1000, viewW: 427, viewH: 240, shiftX: 0, shiftY: 0, realTime: 0, time: 0, rigs: {} as never, globes: {} as never, viewLon: 0 })

  test('the companion sun keeps its own kind: a star stays a star with its mass, a white dwarf is a dwarf dot', () => {
    const star = buildSelfScene(input(focus('whiteDwarf', false)))
    expect(star.suns[0].dwarf).toBe(false)
    expect(star.suns[0].mass).toBe(6)
    expect(star.self?.focus.kind).toBe('whiteDwarf')
    const dwarf = buildSelfScene(input(focus('star', true)))
    expect(dwarf.suns[0].dwarf).toBe(true)
    expect(dwarf.self?.focus.kind).toBe('star')
  })

  function frameOf(stage: number): FrameData {
    const col = (v: number): Float32Array => Float32Array.of(v)
    return {
      id: Int32Array.of(5646), kind: Uint8Array.of(Kind.Star), flags: Uint8Array.of(0), mass: col(0.5), age: col(900), life: col(0.2), rot: col(0), rotAge: col(0), feed: col(0), progenitor: col(0),
      holeJet: Uint8Array.of(0), holeState: Uint8Array.of(0), pairStage: Uint8Array.of(stage), pairMassA: col(0.83), pairMassB: col(0.18), pairSep: col(2), x: col(0), y: col(0), period: 1000, epochTime: 0,
    } as unknown as FrameData
  }
  const source = { seed: 7, specOf: () => ({ planets: [] }) as never, centres: () => [] }

  test('the focus follows the pair stage: a dwarf primary with a star companion, or a star primary with its star companion', () => {
    const wd = selfFocusOf(source, frameOf(3), 0, 0)
    expect(wd?.kind).toBe('whiteDwarf')
    expect(wd?.mass).toBeCloseTo(0.83, 5)
    expect(wd?.companion?.dwarf).toBe(false)
    expect(wd?.companion?.mass).toBeCloseTo(0.18, 5)
    const both = selfFocusOf(source, frameOf(1), 0, 0)
    expect(both?.kind).toBe('star')
    expect(both?.age).toBe(900)
    expect(both?.companion?.dwarf).toBe(false)
  })
})
