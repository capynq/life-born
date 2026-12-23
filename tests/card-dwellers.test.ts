import { describe, expect, test } from 'bun:test'
import { civPlaceOf, dwellersOf } from '../src/app/civCard'
import type { CivBook } from '../src/app/civBook'
import { peopledLife } from '../src/ui/describeLife'
import { worldPicture, type WorldInput } from '../src/ui/worldFacts'

interface Seat {
  id: number
  seat?: [number, number]
  home?: [number, number]
  lost?: [number, number]
}

/* People A and B round one world (host 5, planet 1); `colony` is the people whose settled light names it. */
function bookOf(seats: readonly Seat[], colony = -1): CivBook {
  const civs = new Map(seats.map((s) => [s.id, { id: s.id, seatHost: s.seat?.[0] ?? -1, seatSlot: s.seat?.[1] ?? -1, homeHost: s.home?.[0] ?? -1, slot: s.home?.[1] ?? -1, lostHost: s.lost?.[0] ?? -1, lostSlot: s.lost?.[1] ?? -1, lostAt: s.lost === undefined ? -1 : 100 }]))
  return { civs, epitaphs: new Map(), homeOf: new Map(), count: colony < 0 ? 0 : 1, isMark: () => false, civ: [colony], host: [5], colony: [1], sys: [5], flags: [0], share: [1] } as unknown as CivBook
}

const lostA: Seat = { id: 1, seat: [9, 0], home: [5, 1], lost: [5, 1] }

describe('the card of a world a second people lives on', () => {
  test('is theirs, not a world the first people lost', () => {
    expect(civPlaceOf(bookOf([lostA, { id: 2, seat: [8, 0] }], 2), 5, 5, 1)).toMatchObject({ civ: 2, role: 'colony' })
    expect(civPlaceOf(bookOf([{ id: 1, home: [5, 1], seat: [9, 0] }, { id: 2 }], 2), 5, 5, 1)).toMatchObject({ civ: 2, role: 'colony' })
    expect(civPlaceOf(bookOf([lostA]), 5, 5, 1)).toMatchObject({ civ: 1, role: 'lost' })
    expect(civPlaceOf(bookOf([{ id: 1, home: [5, 1], seat: [9, 0] }], 1), 5, 5, 1)).toMatchObject({ civ: 1, role: 'home' })
    expect(dwellersOf(bookOf([lostA]), 5, 1)).toBe(-1)
    expect(dwellersOf(bookOf([lostA, { id: 2, seat: [5, 1] }]), 5, 1)).toBe(2)
  })

  test('names who lives there, and speaks of microbes as the wild life', () => {
    const microbes = { story: 'Microbes live here', step: 'Life step 1 of 7', span: 'Habitable for 2 Gyr' }
    expect(peopledLife(microbes, 'the Xi')).toEqual({ story: 'The Xi live here', step: 'Wild life step 1 of 7', span: 'Habitable for 2 Gyr' })
    expect(peopledLife({ story: 'Life ended', step: 'Life ended 3 Myr ago · an impact' }, 'the Xi').step).toBe('Wild life ended 3 Myr ago · an impact')
    expect(peopledLife({ step: 'No life yet' }, 'the Xi')).toEqual({ story: 'The Xi live here', step: 'No wild life yet' })
    expect(peopledLife(microbes, undefined)).toEqual(microbes)
    expect(peopledLife({ story: 'Minds have risen' }, 'the Xi').story).toBe('Minds have risen')
    expect(peopledLife({}, 'the Xi')).toEqual({ story: 'The Xi live here' })
    expect(peopledLife({}, undefined)).toEqual({})
  })

  test('the World tab ladder speaks of the wild life too, until minds', () => {
    const tipOf = (rung: number, peopled: boolean): string => worldPicture({ planet: { index: 1, a: 1, massEarth: 1 }, state: { cls: 'temperate', aAU: 1, tempK: 288 }, light: { lum: 1, inner: 0.9, outer: 1.5, frost: 3 }, tone: 0, life: { slot: 1, mode: 1, rung, since: 0, endedAt: -1 }, epochNow: 0, gameNow: 0, peopled } as unknown as WorldInput).ladder!.tip
    expect(tipOf(1, true).startsWith('Wild life: step 1 of 7')).toBe(true)
    expect(tipOf(1, false).startsWith('Life: step 1 of 7')).toBe(true)
    expect(tipOf(7, true).startsWith('Life: step 7 of 7')).toBe(true)
  })
})
