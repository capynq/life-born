import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { cardLines, galaxyCardLines, systemSummary } from '../src/ui/describe'
import { EraLatch, eraLabel } from '../src/ui/hud'
import { Onboarding, ONBOARDING_KEY, type KeyValueStorage } from '../src/ui/onboarding'
import type { PlanetClass, PlanetState, SystemSpec } from '../src/systems/types'
import { BIG_BANG, FIRST_GALAXY, FIRST_STAR, FIRST_WORLD, TITLE_GAP_MS, TITLE_TOTAL_MS, TitleScheduler } from '../src/ui/titleCard'

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

const SPEED_HINT = 'Space pauses · [ ] or the slider change speed · \\ resets'
const STAR_HINT = 'Click a star to inspect it · ? for all controls'
const DARK_MATTER_HINT = 'Press D to reveal the dark matter'

describe('onboarding tour order and stalls', () => {
  test('the star step comes right after the pan step, before speed and dark matter', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 0)
    expect(onboarding.hint).toBe('Drag to pan · scroll or pinch to zoom')
    onboarding.notify('panned', 1)
    onboarding.notify('zoomed', 1)
    expect(onboarding.hint).toBeNull()
    onboarding.notify('firstStar', 2)
    expect(onboarding.hint).toBe(STAR_HINT)
    onboarding.notify('selected', 3)
    expect(onboarding.hint).toBe(SPEED_HINT)
    onboarding.notify('speedChanged', 4)
    expect(onboarding.hint).toBe(DARK_MATTER_HINT)
  })

  test('a timer expiry on the pan step skips steps already done and lands on the star step', () => {
    const storage = memoryStorage()
    const onboarding = new Onboarding(storage)
    onboarding.notify('bang', 0)
    onboarding.notify('firstStar', 0)
    onboarding.notify('speedChanged', 500)
    onboarding.notify('darkMatterToggled', 600)
    onboarding.notify('tick', 1000)
    onboarding.notify('tick', 21000)
    expect(onboarding.hint).toBe(STAR_HINT)
    expect(storage.get(ONBOARDING_KEY)).toBe('2')
  })

  test('a timer expiry that reaches a finished tour persists done', () => {
    const storage = memoryStorage()
    const onboarding = new Onboarding(storage)
    onboarding.notify('bang', 0)
    onboarding.notify('firstStar', 0)
    onboarding.notify('selected', 0)
    onboarding.notify('darkMatterToggled', 0)
    onboarding.notify('tick', 1000)
    onboarding.notify('tick', 21000)
    expect(onboarding.hint).toBe(SPEED_HINT)
    onboarding.notify('tick', 22000)
    onboarding.notify('tick', 42000)
    expect(onboarding.hint).toBeNull()
    expect(storage.get(ONBOARDING_KEY)).toBe('done')
  })

  test('the pan step auto-advances after 20 seconds of ticks, not 45', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 0)
    onboarding.notify('tick', 1000)
    onboarding.notify('tick', 20999)
    expect(onboarding.hint).toBe('Drag to pan · scroll or pinch to zoom')
    onboarding.notify('tick', 21000)
    expect(onboarding.hint).toBeNull()
  })

  test('a click before any star exists does not skip the star step', () => {
    const onboarding = new Onboarding(memoryStorage())
    onboarding.notify('bang', 0)
    onboarding.notify('panned', 1)
    onboarding.notify('zoomed', 1)
    onboarding.notify('selected', 2)
    expect(onboarding.hint).toBeNull()
    onboarding.notify('firstStar', 3)
    expect(onboarding.hint).toBe(STAR_HINT)
    onboarding.notify('selected', 4)
    expect(onboarding.hint).toBe(SPEED_HINT)
  })
})

describe('title card beats land on their moment', () => {
  test('three beats requested 2 s apart each show, back to back', () => {
    const scheduler = new TitleScheduler()
    const requests = new Map<number, typeof FIRST_STAR>([
      [0, FIRST_STAR],
      [2000, FIRST_GALAXY],
      [4000, FIRST_WORLD],
    ])
    const starts = new Map<string, number>()
    for (let at = 0; at <= 3 * TITLE_TOTAL_MS; at += 50) {
      const beat = requests.get(at)
      if (beat !== undefined) {
        scheduler.request(beat, at)
      }
      const title = scheduler.update(at)?.beat.title
      if (title !== undefined && !starts.has(title)) {
        starts.set(title, at)
      }
    }
    expect([...starts.keys()]).toEqual([FIRST_STAR.title, FIRST_GALAXY.title, FIRST_WORLD.title])
    expect(starts.get(FIRST_STAR.title)).toBe(0)
    expect(starts.get(FIRST_GALAXY.title)).toBe(TITLE_TOTAL_MS)
    expect(starts.get(FIRST_WORLD.title)).toBe(2 * TITLE_TOTAL_MS)
  })

  test('a queued first follows the card before it as soon as that card is off screen', () => {
    expect(TITLE_GAP_MS).toBe(8000)
    const scheduler = new TitleScheduler()
    scheduler.request(BIG_BANG, 0, true)
    scheduler.request(FIRST_STAR, 1000)
    expect(scheduler.update(TITLE_TOTAL_MS - 1)?.beat.title).toBe(BIG_BANG.title)
    expect(scheduler.update(TITLE_TOTAL_MS)?.beat.title).toBe(FIRST_STAR.title)
  })
})

describe('the era label never steps back within a universe', () => {
  const info = (habitableCount: number, galaxyCount: number, starCount: number) => ({ habitableCount, galaxyCount, starCount })

  test('eraLabel stays a pure function of the counts', () => {
    expect(eraLabel(info(0, 0, 0))).toBe('Era · dark ages')
    expect(eraLabel(info(0, 0, 4))).toBe('Era · first stars')
    expect(eraLabel(info(0, 2, 4))).toBe('Era · galaxies')
    expect(eraLabel(info(1, 2, 4))).toBe('Era · worlds')
  })

  test('a habitable count dropping 21 to 0 to 21 keeps the era on worlds', () => {
    const latch = new EraLatch()
    expect(latch.observe(info(21, 40, 900))).toBe(3)
    expect(latch.name()).toBe('Era · worlds')
    expect(latch.observe(info(0, 40, 900))).toBe(3)
    expect(latch.name()).toBe('Era · worlds')
    expect(latch.observe(info(21, 40, 900))).toBe(3)
    expect(latch.name()).toBe('Era · worlds')
  })

  test('the latch climbs with the universe and does not drop back to a lower era', () => {
    const latch = new EraLatch()
    expect(latch.observe(info(0, 0, 0))).toBe(0)
    expect(latch.observe(info(0, 0, 3))).toBe(1)
    expect(latch.observe(info(0, 2, 3))).toBe(2)
    expect(latch.observe(info(0, 0, 3))).toBe(2)
    expect(latch.name()).toBe('Era · galaxies')
  })

  test('reset returns the latch to the dark ages for a new universe', () => {
    const latch = new EraLatch()
    latch.observe(info(5, 5, 5))
    latch.reset()
    expect(latch.name()).toBe('Era · dark ages')
    expect(latch.observe(info(0, 0, 0))).toBe(0)
  })
})

describe('card wording says what things are', () => {
  test('each remnant and body kind has one plain note line', () => {
    expect(cardLines(Kind.Star, 3, Flag.Giant, 600, 0.9).remnant).toBe('An old star, swollen and cooling')
    expect(cardLines(Kind.BlackHole, 40).remnant).toBe('Gravity so strong that light cannot leave')
    expect(cardLines(Kind.Dust, 2).remnant).toBe('The raw material of stars')
    expect(cardLines(Kind.NeutronStar, 1.4).remnant).toBe('A spinning dead star sweeping a beam')
    expect(cardLines(Kind.WhiteDwarf, 0.7, 0, 4000).remnant).toBe('The core a dead star leaves behind')
    expect(cardLines(Kind.Star, 14.23).remnant).toBeUndefined()
  })

  test('black holes and remnants show mass in suns, like stars', () => {
    expect(cardLines(Kind.BlackHole, 36).mass).toBe('Mass 14 Sun')
    expect(cardLines(Kind.WhiteDwarf, 4.2, 0, 0, 0, undefined, { progenitor: 12 }).mass).toBe('Mass 1.4 Sun · 1.0 Sun when a star')
    expect(cardLines(Kind.NeutronStar, 4.2, 0, 0, 0, undefined, { progenitor: 24 }).mass).toBe('Mass 1.4 Sun · 2.6 Sun when a star')
    expect(cardLines(Kind.WhiteDwarf, 12).mass).toBe('Mass 1.4 Sun')
    expect(cardLines(Kind.NeutronStar, 24).mass).toBe('Mass 2.2 Sun')
    expect(cardLines(Kind.Dust, 2).mass).toBe('Mass 0.17 Sun')
    expect(cardLines(Kind.Dust, 0.26).mass).toBe('Mass 0.02 Sun')
  })

  test('galaxy member counts are singular for one and plural otherwise', () => {
    const one = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'Standard disc', {
      stars: 1,
      whiteDwarfs: 1,
      neutronStars: 0,
      blackHoles: 1,
      galaxySuns: 1e8,
      planets: 0,
      habitable: 0,
      age: 0,
    })
    expect(one.members).toBe('1 star · 1 dead star · 1 black hole')
    expect(one.mass).toBe('Stellar mass about 100 million Suns')

    const many = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'Giant elliptical', {
      stars: 120,
      whiteDwarfs: 4,
      neutronStars: 1,
      blackHoles: 2,
      galaxySuns: 7.5e9,
      planets: 30,
      habitable: 2,
      age: 300,
    })
    expect(many.members).toBe('120 stars · 5 dead stars · 2 black holes')
    expect(many.mass).toBe('Stellar mass about 7.5 billion Suns')
  })

  test('the type line carries the label, and the gloss moves to a tip that claims only what is measured', () => {
    const live = { stars: 2, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, galaxySuns: 2, planets: 0, habitable: 0, age: 0 }
    const id = { name: 'Vorlor', tag: 'LBG-0042' }
    expect(galaxyCardLines(id, 'Standard disc', live).type).toBe('Type standard disc')
    expect(galaxyCardLines(id, 'Standard disc', live).typeTip).toBe('A flat disc, most of its stars turning the same way')
    expect(galaxyCardLines(id, 'Dwarf elliptical', live).type).toBe('Type dwarf elliptical')
    expect(galaxyCardLines(id, 'Dwarf elliptical', live).typeTip).toBe('A round ball of stars, with no common turn')
    expect(galaxyCardLines(id, 'Giant irregular', live).type).toBe('Type giant irregular')
    expect(galaxyCardLines(id, 'Giant irregular', live).typeTip).toBe('No clear disc or round shape')
  })
})

describe('the star card admits near misses', () => {
  const planet = (cls: PlanetClass, inHabitableZone: boolean): PlanetState => ({ aAU: 1, tempK: 300, cls, inHabitableZone })
  const spec = (count: number) => ({ designation: 'TEST-1', planets: Array.from({ length: count }, () => ({})), belts: [] }) as unknown as SystemSpec

  test('planets in the zone but none habitable name the zone count', () => {
    const states = [planet('desert', true), planet('frozen', false), planet('lava', true), planet('gas-giant', false), planet('barren', true), planet('ice-giant', false)]
    expect(systemSummary(spec(6), states)).toBe('Planets 6 · 3 in the zone, none habitable')
  })

  test('a habitable planet keeps the habitable count', () => {
    const states = [planet('ocean', true), planet('desert', true), planet('frozen', false)]
    expect(systemSummary(spec(3), states)).toBe('Planets 3 · 1 habitable')
  })

  test('no planet in the zone keeps the plain line', () => {
    const states = [planet('frozen', false), planet('gas-giant', false)]
    expect(systemSummary(spec(2), states)).toBe('Planets 2 · none habitable')
  })
})
