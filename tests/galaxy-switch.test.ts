import { describe, expect, test } from 'bun:test'
import { galaxyA, GALAXY_A_ID } from '../src/features/galaxyA'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { universeKey } from '../src/save/format'
import { createGameRegion } from '../src/worker/simHost'

describe('galaxy switch', () => {
  test('galaxy A is the default and keeps the key the old classic saves used; classic has its own key', () => {
    const defaults = configUniverseDefaults()
    expect(defaults.galaxy).toBe('a')
    expect(universeKey(1, defaults)).toBe('1.ce27414f3')
    expect(universeKey(1, { ...defaults, galaxy: 'a' })).toBe('1.ce27414f3')
    expect(universeKey(1, { ...defaults, galaxy: 'classic' })).toBe('1.c72c28b12')
    expect(universeKey(1, { ...defaults, cosmos: false, galaxy: 'classic' })).toBe('1.72c28b12')
    expect(universeKey(1, { ...defaults, cosmos: false })).toBe('1.e27414f3')
    expect(universeKey(2, { ...defaults, fate: 'crunch' })).toBe('2.c35244fed')
    expect(universeKey(2, { ...defaults, fate: 'crunch', galaxy: 'classic' })).toBe('2.cd46ad513')
  })

  test('a record without a galaxy field keys as galaxy A', () => {
    const defaults = configUniverseDefaults()
    const { galaxy: _omitted, ...withoutGalaxy } = defaults
    expect(universeKey(1, withoutGalaxy)).toBe('1.ce27414f3')
  })

  test('the URL reads galaxy only inside the cosmos box', () => {
    const defaults = configUniverseDefaults()
    expect(optionsFromSearch('?galaxy=a', defaults).galaxy).toBe('a')
    expect(optionsFromSearch('?galaxy=classic', defaults).galaxy).toBe('classic')
    expect(optionsFromSearch('?galaxy=a&cosmos=0', defaults).galaxy).toBe('a')
    expect(optionsFromSearch('?galaxy=bogus', defaults).galaxy).toBe('a')
    expect(optionsFromSearch('', defaults).galaxy).toBe('a')
  })

  test('the A state is set only for a cosmos region that asks for it', () => {
    const on = createGameRegion(3, { threads: 0, galaxy: 'a' })
    expect(on.featureState[GALAXY_A_ID]).toBe(true)
    expect(galaxyA(on)).toBe(true)
    const classic = createGameRegion(3, { threads: 0, galaxy: 'classic' })
    expect(Object.hasOwn(classic.featureState, GALAXY_A_ID)).toBe(false)
    expect(galaxyA(classic)).toBe(false)
    const legacy = createGameRegion(3, { threads: 0, galaxy: 'a', cosmos: false })
    expect(Object.hasOwn(legacy.featureState, GALAXY_A_ID)).toBe(false)
  })
})
