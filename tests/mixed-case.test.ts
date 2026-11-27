import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { ERA_NAMES, ERA_TITLES } from '../src/ui/eras'
import { galaxyCardLines } from '../src/ui/describe'
import { morphLabel, type Morphology, type SizeClass } from '../src/galaxies/morphology'
import { focusLineOf, PAUSED_FOCUS } from '../src/ui/focusLine'
import { capitalise, lowerFirst } from '../src/ui/sentence'
import { civTitle } from '../src/names/civNames'

const ACRONYMS = new Set(['LB', 'LBG', 'UI', 'FPS', 'HUD', 'AU', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX'])
const shouting = (text: string): string[] => (text.match(/[A-Z]{2,}/g) ?? []).filter((word) => !ACRONYMS.has(word))

describe('player text is written in mixed case at the source', () => {
  test('there is no card case converter and no uppercase transform in the style sheet', () => {
    expect(existsSync(new URL('../src/ui/cardCase.ts', import.meta.url).pathname)).toBe(false)
    expect(readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8')).not.toMatch(/text-transform:\s*uppercase/)
  })

  test('era titles, era names and the pause line do not shout', () => {
    for (const text of [...Object.values(ERA_TITLES), ...ERA_NAMES.map((e) => String(Object.values(e)[0])), PAUSED_FOCUS]) {
      expect(shouting(text)).toEqual([])
    }
  })

  test('every galaxy label reads in sentence case', () => {
    const morphs: Morphology[] = ['DISC', 'SPIRAL', 'BARRED SPIRAL', 'IRREGULAR', 'ELLIPTICAL']
    const sizes: SizeClass[] = ['DWARF', 'STANDARD', 'GIANT']
    for (const morph of morphs) {
      for (const size of sizes) {
        const label = morphLabel(morph, size)
        expect(shouting(label)).toEqual([])
        expect(label.charAt(0)).toBe(label.charAt(0).toUpperCase())
      }
    }
  })

  test('the focus line and galaxy card lines do not shout', () => {
    const live = { stars: 120, whiteDwarfs: 4, neutronStars: 1, blackHoles: 2, galaxySuns: 75, planets: 30, habitable: 2, age: 300 }
    const lines = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, morphLabel('ELLIPTICAL', 'GIANT'), live)
    for (const text of [focusLineOf(undefined, 1, false), ...Object.values(lines).filter((v): v is string => typeof v === 'string')]) {
      expect(shouting(text)).toEqual([])
    }
  })

  test('a civilisation title keeps its name and reads in mixed case', () => {
    for (let civ = 0; civ < 6; civ++) {
      expect(shouting(civTitle(7, civ))).toEqual([])
    }
  })

  test('the case helpers change only the first letter', () => {
    expect(capitalise('the Orin')).toBe('The Orin')
    expect(lowerFirst('Stage main sequence')).toBe('stage main sequence')
    expect(capitalise('')).toBe('')
  })
})
