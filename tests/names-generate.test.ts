import { describe, expect, test } from 'bun:test'
import {
  BLOCKED_STEMS,
  BLOCKED_WORDS,
  candidateName,
  cleanGiven,
  HEADS,
  isBlocked,
  isUsableName,
  MIDS,
  NAME_CHARS,
  NAME_MAX,
  TAILS,
  tierFor,
  type Tier,
} from '../src/names/generate'

const TIERS: readonly Tier[] = ['short', 'long', 'deep']

describe('name generator tables', () => {
  test('tables have 32, 24 and 32 entries and only allowed characters', () => {
    expect(HEADS.length).toBe(32)
    expect(MIDS.length).toBe(24)
    expect(TAILS.length).toBe(32)
    for (const part of [...HEADS, ...MIDS, ...TAILS]) {
      expect(NAME_CHARS.test(part)).toBe(true)
    }
  })

  test('every generated name uses only allowed characters', () => {
    for (const tier of TIERS) {
      for (let id = 1; id <= 200; id++) {
        expect(NAME_CHARS.test(candidateName(1, id, 0, tier))).toBe(true)
      }
    }
  })

  test('no generated name exceeds 13 characters', () => {
    let longest = 0
    for (let id = 1; id <= 3000; id++) {
      for (let attempt = 0; attempt < 16; attempt++) {
        for (const tier of TIERS) {
          longest = Math.max(longest, candidateName(2, id, attempt, tier).length)
        }
      }
    }
    expect(longest).toBeLessThanOrEqual(13)
    expect(NAME_MAX).toBeGreaterThanOrEqual(13 + 2)
  })

  test('the same seed, id and attempt always give the same name', () => {
    for (const tier of TIERS) {
      expect(candidateName(7, 42, 3, tier)).toBe(candidateName(7, 42, 3, tier))
    }
    expect(candidateName(7, 42, 0, 'deep')).not.toBe(candidateName(8, 42, 0, 'deep'))
  })

  test('tierFor follows the attempt ladder and the short pool size', () => {
    expect(tierFor(0, 0)).toBe('short')
    expect(tierFor(1, 767)).toBe('short')
    expect(tierFor(0, 768)).toBe('long')
    expect(tierFor(2, 0)).toBe('long')
    expect(tierFor(7, 0)).toBe('long')
    expect(tierFor(8, 0)).toBe('deep')
    expect(tierFor(15, 5000)).toBe('deep')
  })

  test('blocked substrings are skipped', () => {
    const lists = [...BLOCKED_WORDS, ...BLOCKED_STEMS]
    expect(lists.every((word) => word === word.toLowerCase())).toBe(true)
    expect(isBlocked('Fuckra')).toBe(true)
    expect(isBlocked('SYRANOLIS-NAZI')).toBe(true)
    expect(isBlocked('Syranolis')).toBe(false)
    expect(isBlocked('None')).toBe(true)
    expect(isBlocked('Nonelan')).toBe(false)
    expect(isUsableName('Fuckra', new Set())).toBe(false)
    expect(isUsableName('Syranolis', new Set())).toBe(true)
    expect(isUsableName('vela', new Set(['vela']))).toBe(false)
    expect(isUsableName('vela', new Set(['vela']), 'vela')).toBe(true)
  })

  test('real names that contain a short blocked word are allowed', () => {
    for (const name of ['Trapezium', 'Grape', 'Hancock', 'Dickens', 'Scunthorpe', 'Cockatoo', 'Ashkenazi', 'Shitara', 'Pornic']) {
      expect(isBlocked(name)).toBe(false)
      expect(isUsableName(name, new Set())).toBe(true)
    }
  })

  test('a short blocked word on its own or between separators is refused', () => {
    for (const name of ['Rape', 'big-dick', 'cock 2', "Shit's", 'Porn', 'the 4nazi', 'Dicks', 'the sluts']) {
      expect(isBlocked(name)).toBe(true)
      expect(isUsableName(name, new Set())).toBe(false)
    }
  })

  test('a slur stem is refused anywhere', () => {
    for (const name of ['Hitlerville', 'Xnigguz', 'Bitchora', 'Faggotia', 'ZWhoreon', 'Fucker']) {
      expect(isBlocked(name)).toBe(true)
      expect(isUsableName(name, new Set())).toBe(false)
    }
  })

  test('cleanGiven trims and collapses inner spaces', () => {
    expect(cleanGiven('  Lighthouse   of  Vela ')).toBe('Lighthouse of Vela')
  })
})
