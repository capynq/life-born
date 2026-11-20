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
  test('three beats requested 2 s apart each show, 8 s apart', () => {
    const scheduler = new TitleScheduler()
    const requests = new Map<number, typeof FIRST_STAR>([
      [0, FIRST_STAR],
      [2000, FIRST_GALAXY],
      [4000, FIRST_WORLD],
    ])
    const starts = new Map<string, number>()
    for (let at = 0; at <= 3 * TITLE_GAP_MS; at += 50) {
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
    expect(starts.get(FIRST_GALAXY.title)).toBe(TITLE_GAP_MS)
    expect(starts.get(FIRST_WORLD.title)).toBe(2 * TITLE_GAP_MS)
  })

  test('the gap is 8 s and a beat is off screen before the next one starts', () => {
    expect(TITLE_GAP_MS).toBe(8000)
    const scheduler = new TitleScheduler()
    scheduler.request(BIG_BANG, 0, true)
    scheduler.request(FIRST_STAR, 1000)
    expect(scheduler.update(TITLE_TOTAL_MS)).toBeNull()
    expect(scheduler.update(TITLE_GAP_MS - 1)).toBeNull()
    expect(scheduler.update(TITLE_GAP_MS)?.beat.title).toBe(FIRST_STAR.title)
  })
})

describe('the era label never steps back within a universe', () => {
  const info = (habitableCount: number, galaxyCount: number, starCount: number) => ({ habitableCount, galaxyCount, starCount })

  test('eraLabel stays a pure function of the counts', () => {
    expect(eraLabel(info(0, 0, 0))).toBe('ERA · DARK AGES')
    expect(eraLabel(info(0, 0, 4))).toBe('ERA · FIRST STARS')
    expect(eraLabel(info(0, 2, 4))).toBe('ERA · GALAXIES')
    expect(eraLabel(info(1, 2, 4))).toBe('ERA · WORLDS')
  })

  test('a habitable count dropping 21 to 0 to 21 keeps the era on WORLDS', () => {
    const latch = new EraLatch()
    expect(latch.observe(info(21, 40, 900))).toBe(3)
    expect(latch.name()).toBe('ERA · WORLDS')
    expect(latch.observe(info(0, 40, 900))).toBe(3)
    expect(latch.name()).toBe('ERA · WORLDS')
    expect(latch.observe(info(21, 40, 900))).toBe(3)
    expect(latch.name()).toBe('ERA · WORLDS')
  })

  test('the latch climbs with the universe and does not drop back to a lower era', () => {
    const latch = new EraLatch()
    expect(latch.observe(info(0, 0, 0))).toBe(0)
    expect(latch.observe(info(0, 0, 3))).toBe(1)
    expect(latch.observe(info(0, 2, 3))).toBe(2)
    expect(latch.observe(info(0, 0, 3))).toBe(2)
    expect(latch.name()).toBe('ERA · GALAXIES')
  })

  test('reset returns the latch to the dark ages for a new universe', () => {
    const latch = new EraLatch()
    latch.observe(info(5, 5, 5))
    latch.reset()
    expect(latch.name()).toBe('ERA · DARK AGES')
    expect(latch.observe(info(0, 0, 0))).toBe(0)
  })
})

describe('card wording says what things are', () => {
  test('each remnant and body kind has one plain note line', () => {
    expect(cardLines(Kind.Star, 3, Flag.Giant, 600, 0.9).remnant).toBe('an old star, swollen and cooling')
    expect(cardLines(Kind.BlackHole, 40).remnant).toBe('gravity so strong that light cannot leave')
    expect(cardLines(Kind.Dust, 2).remnant).toBe('the raw material of stars')
    expect(cardLines(Kind.NeutronStar, 1.4).remnant).toBe('a spinning dead star sweeping a beam')
    expect(cardLines(Kind.WhiteDwarf, 0.7, 0, 4000).remnant).toBe('the core a dead star leaves behind')
    expect(cardLines(Kind.Star, 14.23).remnant).toBeUndefined()
  })

  test('black holes and remnants show mass in suns, like stars', () => {
    expect(cardLines(Kind.BlackHole, 36).mass).toBe('MASS 3.0 M☉')
    expect(cardLines(Kind.WhiteDwarf, 12).mass).toBe('MASS from a 1.0 M☉ star')
    expect(cardLines(Kind.NeutronStar, 24).mass).toBe('MASS from a 2.0 M☉ star')
    expect(cardLines(Kind.Dust, 2).mass).toBe('MASS 2.0')
  })

  test('galaxy member counts are singular for one and plural otherwise', () => {
    const one = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'STANDARD DISC', {
      stars: 1,
      whiteDwarfs: 1,
      neutronStars: 0,
      blackHoles: 1,
      stellarMass: 12,
      planets: 0,
      habitable: 0,
      age: 0,
    })
    expect(one.members).toBe('1 STAR · 1 DEAD STAR · 1 BLACK HOLE')
    expect(one.mass).toBe('STARS WEIGH ABOUT 1 SUN')

    const many = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'GIANT ELLIPTICAL', {
      stars: 120,
      whiteDwarfs: 4,
      neutronStars: 1,
      blackHoles: 2,
      stellarMass: 900,
      planets: 30,
      habitable: 2,
      age: 300,
    })
    expect(many.members).toBe('120 STARS · 5 DEAD STARS · 2 BLACK HOLES')
    expect(many.mass).toBe('STARS WEIGH ABOUT 75 SUNS')
  })

  test('the type line glosses each morphology, reading the last word of the label', () => {
    const live = { stars: 2, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, stellarMass: 24, planets: 0, habitable: 0, age: 0 }
    const id = { name: 'Vorlor', tag: 'LBG-0042' }
    expect(galaxyCardLines(id, 'STANDARD DISC', live).type).toBe('TYPE STANDARD DISC · spinning, still making stars')
    expect(galaxyCardLines(id, 'DWARF ELLIPTICAL', live).type).toBe('TYPE DWARF ELLIPTICAL · grew by mergers')
    expect(galaxyCardLines(id, 'GIANT IRREGULAR', live).type).toBe('TYPE GIANT IRREGULAR · young or disturbed')
  })
})

describe('the star card admits near misses', () => {
  const planet = (cls: PlanetClass, inHabitableZone: boolean): PlanetState => ({ aAU: 1, tempK: 300, cls, inHabitableZone })
  const spec = (count: number) => ({ designation: 'TEST-1', planets: Array.from({ length: count }, () => ({})), belts: [] }) as unknown as SystemSpec

  test('planets in the zone but none habitable name the zone count', () => {
    const states = [planet('desert', true), planet('frozen', false), planet('lava', true), planet('gas-giant', false), planet('barren', true), planet('ice-giant', false)]
    expect(systemSummary(spec(6), states)).toBe('PLANETS 6 · 3 IN THE ZONE, NONE HABITABLE')
  })

  test('a habitable planet keeps the habitable count', () => {
    const states = [planet('ocean', true), planet('desert', true), planet('frozen', false)]
    expect(systemSummary(spec(3), states)).toBe('PLANETS 3 · 1 HABITABLE')
  })

  test('no planet in the zone keeps the plain line', () => {
    const states = [planet('frozen', false), planet('gas-giant', false)]
    expect(systemSummary(spec(2), states)).toBe('PLANETS 2 · NONE HABITABLE')
  })
})
