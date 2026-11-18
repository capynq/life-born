import { describe, expect, test } from 'bun:test'
import { galaxyCardLines } from '../src/ui/describe'
import { effectsFor, EFFECT_TIMINGS } from '../src/render/effects'
import type { SimEvent } from '../src/engine/events'

const LIVE = { stars: 120, whiteDwarfs: 4, neutronStars: 1, blackHoles: 2, stellarMass: 900, planets: 30, habitable: 2, age: 300 }
const IDENTITY = { name: 'Vorlor', tag: 'LBG-0042' }

describe('galaxy card halo lines', () => {
  test('without a halo row the card shows no dark halo or hole lines', () => {
    const lines = galaxyCardLines(IDENTITY, 'ELLIPTICAL', LIVE)
    expect(lines.dark).toBeUndefined()
    expect(lines.hole).toBeUndefined()
  })

  test('the dark halo reads as a multiple of its stars and the hole as a true share with no cap', () => {
    const lines = galaxyCardLines(IDENTITY, 'ELLIPTICAL', LIVE, { mass: 6000, stellarMass: 800, holeMass: 2400 })
    expect(lines.dark).toBe('DARK HALO 7.5× ITS STARS')
    expect(lines.hole).toBe('CENTRAL BLACK HOLE 300% OF ITS STARS')
  })

  test('an unknown hole mass drops only the hole line, and an empty star count drops both', () => {
    const noHole = galaxyCardLines(IDENTITY, 'DISC', LIVE, { mass: 6000, stellarMass: 800, holeMass: undefined })
    expect(noHole.dark).toBeDefined()
    expect(noHole.hole).toBeUndefined()
    const empty = galaxyCardLines(IDENTITY, 'DISC', LIVE, { mass: 6000, stellarMass: 0, holeMass: 10 })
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
