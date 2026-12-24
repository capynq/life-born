import { describe, expect, test } from 'bun:test'
import type { GalaxyEvent } from '../src/galaxies/tracker'
import { say } from '../src/ui/messages'
import { OnceKeys } from '../src/ui/onceKeys'
import { GalaxyToasts, PlanetToasts, ToastPolicy } from '../src/ui/toastPolicy'

const FORMED: GalaxyEvent = { type: 'formed', name: 'Velor' }
const ALL = { systemVisible: true, habitableVisible: true, lavaVisible: true }
function universe(): { policy: ToastPolicy; galaxies: GalaxyToasts; planets: PlanetToasts } {
  const onces = new OnceKeys()
  return { policy: new ToastPolicy(onces), galaxies: new GalaxyToasts(onces), planets: new PlanetToasts(onces) }
}

describe('the firsts a universe has told (LB-21)', () => {
  test('two universes open at once keep separate firsts', () => {
    const a = universe()
    const b = universe()
    expect(a.planets.observe(ALL)).toEqual([say('planetarySystem')])
    expect(a.galaxies.observe([FORMED], 0)).toHaveLength(1)
    expect(a.galaxies.observe([FORMED], 9000)).toEqual([])
    expect(b.planets.observe(ALL)).toEqual([say('planetarySystem')])
    expect(b.galaxies.observe([FORMED], 0)).toHaveLength(1)
  })

  test('a save keeps its own once-keys and carries them on', () => {
    const early = universe()
    early.policy.importState({ announced: [], onces: [] })
    expect(early.galaxies.observe([FORMED], 0)).toEqual([{ ...say('galaxyForms', 'Velor'), featured: true }])
    const saved = JSON.parse(JSON.stringify(early.policy.exportState()))
    const later = universe()
    later.policy.importState(saved)
    expect(later.galaxies.observe([FORMED], 0)).toEqual([])
    expect(later.planets.observe(ALL)).toEqual([say('planetarySystem')])
  })
})
