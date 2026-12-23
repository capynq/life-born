import { describe, expect, test } from 'bun:test'
import { galaxyCardLines } from '../src/ui/describe'
import { BINARY_KIND } from '../src/ui/describeStar'
import { holeKindOf } from '../src/ui/remnantWords'
import { HOLE_WORDS } from '../src/ui/remnantWords.constants'


describe('the short default lines', () => {
  test('a binary reads as two stars, with the full pair line kept for More', () => {
    expect(BINARY_KIND).toBe('Binary · two stars')
  })

  test('a black hole shows what it is doing in a few plain words, with no percentage', () => {
    const said = (lambda: number, jet = 0, torn = 0): string => HOLE_WORDS[holeKindOf({ lambda, jet, torn })]
    expect(said(0)).toBe('Quiet')
    expect(said(0.001)).toBe('Sipping gas')
    expect(said(-0.05)).toBe('Feeding')
    expect(said(0.05, 1)).toBe('Firing jets')
    expect(said(0.1, 1, 1)).toBe('Tearing a star apart')
  })

  test('a galaxy names its star count in words, and keeps the full members line', () => {
    const live = { stars: 1200, whiteDwarfs: 30, neutronStars: 4, blackHoles: 2, galaxySuns: 1, planets: 9, habitable: 3, age: 0 }
    const lines = galaxyCardLines({ name: 'Ada', tag: 'A1' }, 'Disc', live as never)
    expect(lines.stars).toBe('About 1,200 stars')
    expect(lines.members).toBe('1,200 stars · 34 dead stars · 2 black holes')
  })
})
