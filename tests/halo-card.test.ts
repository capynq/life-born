import { describe, expect, test } from 'bun:test'
import { galaxyCardLines } from '../src/ui/describe'
import { effectsFor, EFFECT_TIMINGS } from '../src/render/effects'
import type { SimEvent } from '../src/engine/events'

const LIVE = { stars: 120, whiteDwarfs: 4, neutronStars: 1, blackHoles: 2, stellarMass: 900, planets: 30, habitable: 2, age: 300 }
const IDENTITY = { name: 'Vorlor', tag: 'LBG-0042' }

describe('galaxy card halo lines', () => {
  test('without a halo row or a hole the card shows no dark halo or hole lines', () => {
    const lines = galaxyCardLines(IDENTITY, 'ELLIPTICAL', LIVE)
    expect(lines.dark).toBeUndefined()
    expect(lines.hole).toBeUndefined()
  })

  test('the dark halo reads as a multiple of its stars and the hole share is capped at 100%', () => {
    const lines = galaxyCardLines(IDENTITY, 'ELLIPTICAL', LIVE, { mass: 6000, stellarMass: 800 }, { mass: 2400, stellarMass: 800, full: false })
    expect(lines.dark).toBe('DARK HALO 7.5× ITS STARS')
    expect(lines.hole).toBe('SUPERMASSIVE BLACK HOLE · 100% of its stars')
    expect(galaxyCardLines(IDENTITY, 'ELLIPTICAL', LIVE, undefined, { mass: 400, stellarMass: 800, full: false }).hole).toBe('SUPERMASSIVE BLACK HOLE · 50% of its stars')
  })

  test('a central hole shows with halos off, since it needs no halo row', () => {
    const lines = galaxyCardLines(IDENTITY, 'DISC', LIVE, undefined, { mass: 150, stellarMass: 800, full: false })
    expect(lines.dark).toBeUndefined()
    expect(lines.hole).toBe('SUPERMASSIVE BLACK HOLE · 19% of its stars')
  })

  test('a full hole adds a note matching the rule it runs under', () => {
    const vent = galaxyCardLines(IDENTITY, 'DISC', LIVE, undefined, { mass: 150, stellarMass: 800, full: 'vent' })
    expect(vent.hole).toBe('SUPERMASSIVE BLACK HOLE · 19% of its stars · at its feeding limit, winds push gas out')
    const decline = galaxyCardLines(IDENTITY, 'DISC', LIVE, undefined, { mass: 150, stellarMass: 800, full: 'decline' })
    expect(decline.hole).toBe('SUPERMASSIVE BLACK HOLE · 19% of its stars · at its feeding limit, refusing more gas')
  })

  test('a halo with no central hole shows the dark line and no hole line', () => {
    const lines = galaxyCardLines(IDENTITY, 'DISC', LIVE, { mass: 6000, stellarMass: 800 })
    expect(lines.dark).toBe('DARK HALO 7.5× ITS STARS')
    expect(lines.hole).toBeUndefined()
  })

  test('an empty star count drops the hole line and the dark line', () => {
    const empty = galaxyCardLines(IDENTITY, 'DISC', LIVE, { mass: 6000, stellarMass: 0 }, { mass: 10, stellarMass: 0, full: false })
    expect(empty.dark).toBeUndefined()
    expect(empty.hole).toBeUndefined()
  })
})

describe('venting black-hole jets', () => {
  const jet: SimEvent = { type: 'blackHoleJet', time: 1, id: 5, x: 10, y: 20, angle: 0.5, mass: 300 } as SimEvent

  test('a jet from a capped, venting hole lasts longer and is flagged', () => {
    const [vent] = effectsFor(jet, 0, { fast: false, capped: true })
    const [calm] = effectsFor(jet, 0, { fast: false, capped: false })
    expect(vent.kind).toBe('jet')
    expect(vent.kind === 'jet' && vent.vent).toBe(true)
    expect(vent.kind === 'jet' && calm.kind === 'jet' && calm.vent).toBeFalsy()
    expect(vent.kind === 'jet' ? vent.duration : 0).toBeGreaterThan(EFFECT_TIMINGS.jet)
  })

  test('a jet with no capped context keeps the old duration exactly', () => {
    const [plain] = effectsFor(jet, 0)
    expect(plain.kind === 'jet' ? plain.duration : -1).toBe(EFFECT_TIMINGS.jet)
  })
})
