import { describe, expect, test } from 'bun:test'
import { galaxyCardLines } from '../src/ui/describe'
import { BINARY_KIND } from '../src/ui/describeStar'
import { feedWordOf } from '../src/ui/selfCardLines'
import { DEFAULT_ROWS, MORE_ROWS, shownRows } from '../src/ui/cardRows'

describe('the card split into story and More', () => {
  test('a star or giant shows its story collapsed and its numbers when expanded', () => {
    expect(shownRows('star', false)).toEqual(['kind', 'stage', 'life', 'remnant', 'feed', 'summary', 'notes', 'strip'])
    expect(shownRows('star', true)).toEqual([...DEFAULT_ROWS.star, 'mass', 'age', 'metals', 'barren', 'spin', 'pair', 'stripHistory'])
  })

  test('a planet shows class, its life, zone, host and impact, then the life details and its physics under More', () => {
    expect(shownRows('planet', false)).toEqual(['cls', 'life', 'zone', 'host', 'impact', 'moonList', 'strip'])
    expect(MORE_ROWS.planet).toEqual(['lifeStep', 'lifeSpan', 'pmass', 'radius', 'orbit', 'year', 'temp', 'moons', 'stripHistory'])
  })

  test('a moon shows its type and parent, with radius and period under More', () => {
    expect(shownRows('moon', false)).toEqual(['mtype', 'mparent', 'strip'])
    expect(MORE_ROWS.moon).toEqual(['msize', 'mperiod', 'stripHistory'])
  })

  test('a galaxy shows the short star count, the band and the latest three history rows', () => {
    expect(shownRows('galaxy', false)).toEqual(['gtype', 'stars', 'habitable', 'life', 'ice', 'minds', 'band', 'history'])
    expect(shownRows('galaxy', true)).toContain('metalStrip')
    expect(shownRows('galaxy', true)).toContain('historyMore')
  })

  test('no row is both default and More', () => {
    for (const view of ['star', 'planet', 'moon', 'galaxy'] as const) {
      const more = new Set<string>(MORE_ROWS[view])
      expect(DEFAULT_ROWS[view].filter((key) => more.has(key))).toEqual([])
    }
  })
})

describe('the short default lines', () => {
  test('a binary reads as two stars, with the full pair line kept for More', () => {
    expect(BINARY_KIND).toBe('BINARY · TWO STARS')
  })

  test('a black hole shows its feeding as one word, with no percentage', () => {
    expect(feedWordOf(0, false)).toBe('QUIET')
    expect(feedWordOf(0.05, false)).toBe('FEEDING')
    expect(feedWordOf(0.05, true)).toBe('JETS')
    expect(feedWordOf(0.00001, true)).toBe('QUIET')
  })

  test('a galaxy names its star count in words, and keeps the full members line', () => {
    const live = { stars: 1200, whiteDwarfs: 30, neutronStars: 4, blackHoles: 2, galaxySuns: 1, planets: 9, habitable: 3, age: 0 }
    const lines = galaxyCardLines({ name: 'Ada', tag: 'A1' }, 'DISC', live as never)
    expect(lines.stars).toBe('ABOUT 1,200 STARS')
    expect(lines.members).toBe('1,200 STARS · 34 DEAD STARS · 2 BLACK HOLES')
  })
})
