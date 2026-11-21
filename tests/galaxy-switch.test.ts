import { describe, expect, test } from 'bun:test'
import { galaxyA, GALAXY_A_ID } from '../src/features/galaxyA'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { universeKey } from '../src/save/format'
import { createGameRegion } from '../src/worker/simHost'

describe('galaxy switch', () => {
  test('classic keys are today keys, and a changes the key', () => {
    const defaults = configUniverseDefaults()
    expect(defaults.galaxy).toBe('classic')
    expect(universeKey(1, defaults)).toBe('1.ce27414f3')
    expect(universeKey(1, { ...defaults, galaxy: 'classic' })).toBe('1.ce27414f3')
    expect(universeKey(1, { ...defaults, cosmos: false, galaxy: 'classic' })).toBe('1.e27414f3')
    expect(universeKey(2, { ...defaults, fate: 'crunch' })).toBe('2.c35244fed')
    expect(universeKey(1, { ...defaults, galaxy: 'a' })).not.toBe('1.ce27414f3')
  })

  test('the URL reads galaxy only inside the cosmos box', () => {
    const defaults = configUniverseDefaults()
    expect(optionsFromSearch('?galaxy=a', defaults).galaxy).toBe('a')
    expect(optionsFromSearch('?galaxy=classic', defaults).galaxy).toBe('classic')
    expect(optionsFromSearch('?galaxy=a&cosmos=0', defaults).galaxy).toBe('a')
    expect(optionsFromSearch('?galaxy=bogus', defaults).galaxy).toBe('classic')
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
