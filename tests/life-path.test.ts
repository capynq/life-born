import { describe, expect, test } from 'bun:test'
import { STELLAR } from '../src/config'
import { outcomeOf } from '../src/features/stellarEvolution'
import { Flag, Kind } from '../src/sim/bodies'
import { fallPath, roguePath, starPath, type PathSource } from '../src/ui/lifePath'
import { LIFE_PATH_TIP } from '../src/ui/lifePathText'

const source = (over: Partial<PathSource>): PathSource => ({ kind: Kind.Star, flags: 0, mass: 12, heart: false, ...over })
const words = (over: Partial<PathSource>): string[] => starPath(source(over)).map((s) => s.tip)

describe('the life path on the low card', () => {
  test('a living star shows the end its mass leads to, as the sim decides it', () => {
    const end = { [Kind.WhiteDwarf]: LIFE_PATH_TIP.dwarf, [Kind.NeutronStar]: LIFE_PATH_TIP.neutron, [Kind.BlackHole]: LIFE_PATH_TIP.hole } as Record<number, string>
    for (const mass of [2, 12, STELLAR.wdMax - 0.01, STELLAR.wdMax, STELLAR.nsMax - 0.01, STELLAR.nsMax, 90]) {
      expect(words({ mass }).at(-1)).toBe(`${end[outcomeOf(mass).kind]} (not yet)`)
    }
  })

  test('exactly one step is now, with every step before it reached and none after', () => {
    const all = [source({}), source({ flags: Flag.Giant }), source({ kind: Kind.WhiteDwarf }), source({ kind: Kind.NeutronStar }), source({ kind: Kind.BlackHole }), source({ kind: Kind.BlackHole, heart: true }), source({ kind: Kind.Dust })].map(starPath)
    for (const path of [...all, roguePath('Symos', 'ejected'), fallPath('Tau c', true), fallPath('Tau c', false)]) {
      const now = path.findIndex((s) => s.state === 'now')
      expect(now).toBeGreaterThanOrEqual(0)
      path.forEach((s, k) => expect(s.state).toBe(k < now ? 'on' : k === now ? 'now' : 'off'))
    }
  })

  test("a galaxy's central hole ends at its heart, a shield stands before the world", () => {
    expect(words({ kind: Kind.BlackHole, heart: true }).at(-1)).toBe(`${LIFE_PATH_TIP.galaxy} (now)`)
    expect(fallPath('Tau c', true).map((s) => s.state)).toEqual(['now', 'off', 'off'])
    expect(fallPath('Tau c', false)).toHaveLength(2)
  })
})
