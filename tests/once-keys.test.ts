import { describe, expect, test } from 'bun:test'
import type { GalaxyEvent } from '../src/galaxies/tracker'
import { say } from '../src/ui/messages'
import { OnceKeys, legacyOnceKeys } from '../src/ui/onceKeys'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { GalaxyToasts, PlanetToasts, ToastPolicy } from '../src/ui/toastPolicy'

function browser(seed: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(seed))
  return { get: (key) => data.get(key) ?? null, set: (key, value) => void data.set(key, value) }
}

const FORMED: GalaxyEvent = { type: 'formed', name: 'Velor' }
const ALL = { systemVisible: true, habitableVisible: true, lavaVisible: true }
const OLD_BROWSER = {
  'lifeborn.planetToast.system': 'shown',
  'lifeborn.planetToast.habitable': 'shown',
  'lifeborn.galaxyToast.seed7|a.formed': 'shown',
  'lifeborn.galaxyFirst.seed7|a.disc': 'shown',
}

function universe(store: KeyValueStorage, key: string): { policy: ToastPolicy; galaxies: GalaxyToasts; planets: PlanetToasts } {
  const onces = new OnceKeys(() => legacyOnceKeys(store, key))
  return { policy: new ToastPolicy(onces), galaxies: new GalaxyToasts(onces), planets: new PlanetToasts(onces) }
}

describe('the firsts a universe has told (LB-21)', () => {
  test('a new universe in a browser that told another universe its firsts tells its own', () => {
    const store = browser(OLD_BROWSER)
    const fresh = universe(store, 'seed9|b')
    expect(fresh.galaxies.observe([FORMED], 0)).toEqual([{ ...say('galaxyForms', 'Velor'), featured: true }])
    expect(fresh.planets.observe(ALL)).toEqual([say('planetarySystem')])
  })

  test('two universes open at once keep separate firsts', () => {
    const store = browser()
    const a = universe(store, 'a')
    const b = universe(store, 'b')
    expect(a.planets.observe(ALL)).toEqual([say('planetarySystem')])
    expect(a.galaxies.observe([FORMED], 0)).toHaveLength(1)
    expect(a.galaxies.observe([FORMED], 9000)).toEqual([])
    expect(b.planets.observe(ALL)).toEqual([say('planetarySystem')])
    expect(b.galaxies.observe([FORMED], 0)).toHaveLength(1)
  })

  test('a save from before the keys moved into the page inherits what its browser remembered, so it does not repeat them', () => {
    const store = browser(OLD_BROWSER)
    const resumed = universe(store, 'seed7|a')
    resumed.policy.importState({ announced: ['firstNova'] })
    expect(resumed.galaxies.observe([FORMED], 0)).toEqual([])
    expect(resumed.planets.observe(ALL)).toEqual([say('lavaWorld')])
    expect(resumed.policy.exportState().onces).toEqual(expect.arrayContaining(['galaxy.formed', 'galaxy.first.disc', 'planet.system', 'planet.habitable', 'planet.lava']))
  })

  test('a galaxy key of another universe, or from before keys were scoped, is read only as this browser had it', () => {
    expect(legacyOnceKeys(browser({ 'lifeborn.galaxyToast.seed7|a.formed': 'shown' }), 'seed9|b')).toEqual([])
    expect(legacyOnceKeys(browser({ 'lifeborn.galaxyToast.formed': 'shown' }), 'seed9|b')).toEqual(['galaxy.formed'])
  })

  test('a save that keeps its own once-keys ignores the browser, and carries them on', () => {
    const store = browser(OLD_BROWSER)
    const early = universe(store, 'seed7|a')
    early.policy.importState({ announced: [], onces: [] })
    expect(early.galaxies.observe([FORMED], 0)).toHaveLength(1)
    const saved = JSON.parse(JSON.stringify(early.policy.exportState()))
    const later = universe(browser(OLD_BROWSER), 'seed7|a')
    later.policy.importState(saved)
    expect(later.galaxies.observe([FORMED], 0)).toEqual([])
    expect(later.planets.observe(ALL)).toEqual([say('planetarySystem')])
  })

  test('a save with no toast state at all is seeded like an old one', () => {
    const resumed = universe(browser(OLD_BROWSER), 'seed7|a')
    resumed.policy.importState({ announced: [] })
    expect(resumed.planets.observe(ALL)).toEqual([say('lavaWorld')])
  })
})
