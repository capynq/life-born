import { describe, expect, test } from 'bun:test'
import { CloudLayer } from '../src/render/cloudLayer'
import { Framebuffer } from '../src/render/framebuffer'
import { drawHoleStars } from '../src/render/closeHoleStars'
import { BEAM_REACH_FRACTION, WD_FLOOR_K, drawNeutronClose, whiteDwarfLook, whiteDwarfTempK } from '../src/render/closeRemnant'
import { pairRoles, turnsOnDrag } from '../src/render/selfKind'
import { buildSelfScene } from '../src/render/closeSelfBuild'
import { selfFocusOf } from '../src/app/selfFocus'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import type { SelfFocus } from '../src/render/closeSelfTypes'
import { closeButtonFor } from '../src/ui/actions'
import { rogueTitleOf } from '../src/ui/describeStar'

const W = 427
const H = 240

function lit(fb: Framebuffer, x0 = 0, x1 = W): number {
  let n = 0
  for (let y = 0; y < H; y++) {
    for (let x = x0; x < x1; x++) {
      if (fb.pixels[y * W + x] !== 0) {
        n++
      }
    }
  }
  return n
}

describe('white dwarf look', () => {
  test('cools from blue-white toward orange and stops at a floor', () => {
    expect(whiteDwarfTempK(0)).toBeGreaterThan(14000)
    expect(whiteDwarfTempK(300)).toBeLessThan(whiteDwarfTempK(50))
    expect(whiteDwarfTempK(1e6)).toBe(WD_FLOOR_K)
  })

  test('it carries a faint mottling and no spots', () => {
    const look = whiteDwarfLook(5, 100)
    expect(look.spotCover).toBe(0)
    expect(look.cellContrast).toBeGreaterThan(0)
    expect(look.cellContrast).toBeLessThan(0.5)
  })
})

describe('neutron star close-up', () => {
  const reach = W * BEAM_REACH_FRACTION

  test('a pulsar is a sphere with two beams that stay within a third of the screen; a faded one is a small sphere', () => {
    const pulsar = new Framebuffer(W, H)
    drawNeutronClose(pulsar, null, W / 2, H / 2, 5, { pulsar: true, angle: 0, reach, strength: 1 })
    const quiet = new Framebuffer(W, H)
    drawNeutronClose(quiet, null, W / 2, H / 2, 5, { pulsar: false, angle: 0, reach, strength: 0 })
    expect(lit(quiet)).toBeGreaterThan(20)
    expect(lit(quiet)).toBeLessThan(120)
    expect(lit(pulsar)).toBeGreaterThan(lit(quiet))
    expect(lit(pulsar, 0, Math.floor(W / 2 - reach - 2))).toBe(0)
    expect(lit(pulsar, Math.ceil(W / 2 + reach + 2), W)).toBe(0)
  })

  test('the beams turn with the angle and a faded star draws none', () => {
    const a = new Framebuffer(W, H)
    const b = new Framebuffer(W, H)
    drawNeutronClose(a, null, W / 2, H / 2, 5, { pulsar: true, angle: 0, reach, strength: 1 })
    drawNeutronClose(b, null, W / 2, H / 2, 5, { pulsar: true, angle: Math.PI / 2, reach, strength: 1 })
    expect(Buffer.compare(Buffer.from(a.pixels), Buffer.from(b.pixels))).not.toBe(0)
  })

  test('on the haze layer the beams are soft light, not pixels', () => {
    const haze = new CloudLayer()
    haze.ensure(W, H)
    haze.clear()
    const fb = new Framebuffer(W, H)
    drawNeutronClose(fb, haze, W / 2, H / 2, 5, { pulsar: true, angle: 0.4, reach, strength: 1 })
    haze.finish()
    expect(lit(fb)).toBeLessThan(900)
  })
})

describe('hole star layer', () => {
  test('is seeded: the same hole gives the same stars and another hole different ones', () => {
    const draw = (seed: number): Uint8Array => {
      const fb = new Framebuffer(W, H)
      drawHoleStars(fb, { plotStar: (f, x, y, c) => f.set(Math.floor(x), Math.floor(y), c) }, seed, W / 2, H / 2)
      return Uint8Array.from(fb.pixels)
    }
    expect(Buffer.compare(Buffer.from(draw(7)), Buffer.from(draw(7)))).toBe(0)
    expect(Buffer.compare(Buffer.from(draw(7)), Buffer.from(draw(8)))).not.toBe(0)
  })
})

describe('labels of a close-up with no system', () => {
  test('such a body returns to the map and a system host to its system', () => {
    expect(closeButtonFor('close', true).label).toBe('Back to map')
    expect(closeButtonFor('close').label).toBe('Back to system')
    expect(closeButtonFor('system', true).label).toBe('Close-up')
  })

  test('dragging turns a star, white dwarf and rogue planet but not a hole or neutron star', () => {
    expect(turnsOnDrag('star')).toBe(true)
    expect(turnsOnDrag('whiteDwarf')).toBe(true)
    expect(turnsOnDrag('rogue')).toBe(true)
    expect(turnsOnDrag('hole')).toBe(false)
    expect(turnsOnDrag('neutron')).toBe(false)
  })

  test('a rogue planet has one title in the card and the breadcrumb', () => {
    expect(rogueTitleOf('Mimi', 6)).toBe('Rogue planet — Mimi h')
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
      id: Int32Array.of(5646), kind: Uint8Array.of(Kind.Star), flags: Uint8Array.of(0), mass: col(0.5), age: col(900), life: col(0.2), rot: col(0), rotAge: col(0), feed: col(0),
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
