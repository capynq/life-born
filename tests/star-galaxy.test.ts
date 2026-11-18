import { describe, expect, test } from 'bun:test'
import { STAR_GALAXY_HOLD_MS, settleStarGalaxy, type GalaxyHold, type GalaxyRef } from '../src/galaxies/starGalaxy'
import { breadcrumbParts } from '../src/ui/breadcrumb'

const A: GalaxyRef = { uid: 3, name: 'Naheirrin', count: 40 }
const B: GalaxyRef = { uid: 7, name: 'Taline', count: 40 }
const C: GalaxyRef = { uid: 9, name: 'LB-8087', count: 55 }

function run(frames: { containing: GalaxyRef[]; now: number }[]): (string | null)[] {
  let held: GalaxyHold | null = null
  return frames.map((frame) => {
    held = settleStarGalaxy(frame.containing, held, frame.now)
    return held?.name ?? null
  })
}

describe('star galaxy choice', () => {
  test('overlapping memberships give the same galaxy every frame', () => {
    const shown = run([0, 16, 32, 48, 64].map((now) => ({ containing: [A, B], now })))
    expect(new Set(shown)).toEqual(new Set(['Naheirrin']))
  })

  test('the choice does not depend on list order', () => {
    const forward = settleStarGalaxy([A, B, C], null, 0)
    const reverse = settleStarGalaxy([C, B, A], null, 0)
    const shuffled = settleStarGalaxy([B, C, A], null, 0)
    expect(forward).toEqual(reverse)
    expect(forward).toEqual(shuffled)
    expect(forward?.uid).toBe(C.uid)
  })

  test('ties on members fall to the lower uid, not list order', () => {
    expect(settleStarGalaxy([B, A], null, 0)?.uid).toBe(A.uid)
    expect(settleStarGalaxy([A, B], null, 0)?.uid).toBe(A.uid)
  })

  test('keeps the last galaxy while the star is still a member, even if another is larger', () => {
    const first = settleStarGalaxy([A, B], null, 0)
    const bigger: GalaxyRef = { ...C, count: 999, uid: 1 }
    const later = settleStarGalaxy([bigger, B, A], first, 16)
    expect(first?.uid).toBe(A.uid)
    expect(later?.uid).toBe(A.uid)
  })

  test('a brief miss keeps the galaxy until the grace period runs out', () => {
    const shown = run([
      { containing: [A], now: 0 },
      { containing: [], now: 100 },
      { containing: [], now: 100 + STAR_GALAXY_HOLD_MS - 1 },
      { containing: [], now: 100 + STAR_GALAXY_HOLD_MS },
      { containing: [], now: 100 + STAR_GALAXY_HOLD_MS + 500 },
    ])
    expect(shown).toEqual(['Naheirrin', 'Naheirrin', 'Naheirrin', null, null])
  })

  test('a miss that recovers in time keeps the same galaxy', () => {
    const shown = run([
      { containing: [A], now: 0 },
      { containing: [], now: 1000 },
      { containing: [A], now: 1500 },
      { containing: [], now: 2000 },
      { containing: [], now: 3000 },
    ])
    expect(shown).toEqual(['Naheirrin', 'Naheirrin', 'Naheirrin', 'Naheirrin', 'Naheirrin'])
  })

  test('no galaxy from the start stays empty', () => {
    expect(settleStarGalaxy([], null, 0)).toBeNull()
  })

  test('a star that switches to another galaxy after losing its first takes the strongest', () => {
    const held = settleStarGalaxy([A], null, 0)
    const next = settleStarGalaxy([B, C], held, 10)
    expect(next?.uid).toBe(C.uid)
  })
})

describe('star galaxy feeds the breadcrumb', () => {
  test('the crumb keeps the same galaxy label across frames', () => {
    let held: GalaxyHold | null = null
    const labels: string[] = []
    for (let frame = 0; frame < 10; frame++) {
      held = settleStarGalaxy(frame % 2 === 0 ? [A, B] : [B, A], held, frame * 16)
      const parts = breadcrumbParts({ galaxy: held?.name ?? null, star: 'Star', planet: null, moon: null })
      labels.push(parts[1].label)
    }
    expect(new Set(labels)).toEqual(new Set(['Naheirrin']))
  })
})
