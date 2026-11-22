import { describe, expect, test } from 'bun:test'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { universeKey } from '../src/save/format'

const KEYS: [string, number, string][] = [
  ['?seed=2', 2, '2.ce27414f3'],
  ['?seed=1', 1, '1.ce27414f3'],
  ['?seed=4294967295', 4294967295, '4294967295.ce27414f3'],
  ['?seed=2&fate=crunch', 2, '2.c35244fed'],
  ['?seed=2&fate=freeze', 2, '2.c87060e1d'],
  ['?seed=2&fate=rip', 2, '2.ce44c3524'],
  ['?seed=7&world=1.5&voids=0.1', 7, '7.ce23a772e'],
  ['?seed=2&birthmass=0', 2, '2.ca8aed0f3'],
  ['?seed=2&envelope=0', 2, '2.ca28502af'],
  ['?seed=2&spin=3', 2, '2.ca26e9691'],
]

describe('the universe key of a saved universe never moves', () => {
  for (const [search, seed, key] of KEYS) {
    test(`${search} is ${key}`, () => {
      expect(universeKey(seed, optionsFromSearch(search, configUniverseDefaults()))).toBe(key)
    })
  }
})
