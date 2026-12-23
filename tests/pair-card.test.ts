import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { GALAXY_STANDS_MS } from '../src/app/crumbPort.constants'
import { pairDeaths } from '../src/app/pairDeaths'
import { PairCard } from '../src/app/pairCard'
import { PAIR_WORDS } from '../src/app/pairCard.constants'
import { toSun, toWhole, type PairMoves } from '../src/app/pairMoves'
import { pairFactsAt } from '../src/app/selfFocus'
import { keepsPicture, shownSun } from '../src/app/shownSun'
import { Flag, Kind } from '../src/sim/bodies'
import type { PairStageLabel } from '../src/systems/binary'
import { pairAt, pairPeriod } from '../src/systems/pairDisplay'
import { lifetimeOfMass } from '../src/systems/star'
import { starFacts } from '../src/ui/cardFacts'
import { CardTitle } from '../src/ui/cardTitle'
import { cardLines } from '../src/ui/describe'
import { pairSpotsOf, pairWayOf, type PairTurn } from '../src/ui/pairPortrait'
import { PlanetStrip } from '../src/ui/planetStrip'
import { renderStar, StarPortrait } from '../src/ui/starPortrait'
import { SystemRow } from '../src/ui/systemRow'
import { formatYears, yearsOf } from '../src/ui/timeScale'
import type { TipLayer } from '../src/ui/tooltip'
import type { FrameData } from '../src/worker/protocol'
import { frameOf, idOf, pairScene, REMNANT, SEED, type Star } from './helpers/pairCardScene'
import { StubElement, withStubDom } from './helpers/stubDom'

const NAMING = { name: 'Kepler', tag: 'LG-1', generated: 'Kepler', editable: true }

const DEAD: Star = { stage: 'accreting', mA: 7, mB: 10, age: lifetimeOfMass(12) * 1.4 }

function cardOf(star: Star = {}, t = 3): PairCard {
  const frame = frameOf(star)
  const pair = pairAt(SEED, frame, 0, frame.id[0])
  const card = pair === null ? null : PairCard.of({ seed: SEED, frame, index: 0, pair, t, name: 'Kepler', naming: NAMING })
  if (card === null) {
    throw new Error('no pair')
  }
  return card
}

const bodyLines = (card: PairCard) => ({ ...cardLines(Kind.Star, 20, 0, 100, 0.4, NAMING, { pair: card.pair }), metals: 'Metals 2× Sun', metalsTip: 'Born of old gas', notes: ['Swallowed Tau'] })

describe('the card of a pair as a whole', () => {
  test('gives both masses, how far apart they are, one turn, and how they circle', () => {
    const card = cardOf()
    const facts = starFacts(card.whole(bodyLines(card), true), false, 'Two worlds')
    expect(facts.chips.map((c) => c.label)).toEqual(['Star A', 'Star B', 'Age', 'Apart', 'Orbit', 'Metals'])
    expect(facts.chips[0].text).toMatch(/ Sun$/)
    expect(facts.chips[0].text).not.toBe(facts.chips[1].text)
    expect(facts.story[0]).toMatch(/^From .* AU apart on every turn$|^They keep an even distance/)
    expect(facts.more.map((row) => row.text)).toEqual(expect.arrayContaining(['Swallowed Tau', 'Two worlds']))
    expect(facts.more.map((row) => row.text)).toContain('Planets orbit A')
    expect(card.whole(bodyLines(card), false).pair).toBeUndefined()
  })

  test('says who feeds on whom, who died, and what one cloud of gas does', () => {
    const story = (star: Star): string => { const card = cardOf(star); return starFacts(card.whole(bodyLines(card), true), false, undefined).story[0] }
    expect(story(DEAD)).toBe(PAIR_WORDS.feeds)
    expect(story({ ...DEAD, stage: 'wdStar' })).toBe(PAIR_WORDS.dead)
    const sunk = cardOf({ stage: 'commonEnvelope' })
    expect(starFacts(sunk.whole(bodyLines(sunk), true), false, undefined).story).toEqual([PAIR_WORDS.envelope])
  })
})

describe('the card of one star of a pair', () => {
  test('has its own name, mass, time left, heat and path; metals, distance and period wait behind more', () => {
    const card = cardOf()
    const [a, b] = ([0, 1] as const).map((sun) => starFacts(card.sun(sun).linesWith(bodyLines(card)), false, undefined))
    expect(card.sun(0).linesWith(bodyLines(card)).title).toBe('Kepler A')
    expect(card.sun(1).linesWith(bodyLines(card)).title).toBe('Kepler B')
    expect(a.chips.map((c) => c.label)).toEqual(['Mass', 'Stage', 'Age', 'Left', 'Heat', 'Turns'])
    for (const k of [0, 3, 4]) {
      expect(a.chips[k].text).not.toBe(b.chips[k].text)
    }
    expect(a.more).toContainEqual({ text: 'Metals 2× Sun', tip: 'Born of old gas' })
    expect(a.more.some((row) => /AU apart now · one turn takes/.test(row.text))).toBe(true)
    expect(card.sun(0).path.filter((s) => s.state === 'now')).toHaveLength(1)
  })

  test('is named by its pair, so its name is not a field to type in', () => {
    expect(cardOf().sun(1).linesWith(bodyLines(cardOf())).naming).toMatchObject({ name: 'Kepler B', editable: false })
  })

  test('a white dwarf of a pair has its own words, picture and end, and its giant is fed on', () => {
    const card = cardOf({ ...DEAD, flags: Flag.Giant })
    const [a, b] = [card.sun(0), card.sun(1)]
    expect([a.icon, b.icon]).toEqual(['dwarf', 'star'])
    expect([a.look.kind, b.look.kind]).toEqual(['white', 'giant'])
    const facts = starFacts(a.linesWith(bodyLines(card)), false, undefined)
    expect(facts.chips.map((c) => c.label)).toEqual(['Mass', 'Age', 'Heat', 'Turns'])
    expect(facts.story).toEqual([PAIR_WORDS.feedsOnB, 'The core a dead star leaves behind'])
    expect(a.path.at(-1)?.state).toBe('now')
    expect(b.path.find((s) => s.state === 'now')?.tip).toMatch(/^A red giant/)
    expect(starFacts(b.linesWith(bodyLines(card)), false, undefined).story[0]).toBe(PAIR_WORDS.fedToA)
  })
})

describe('the picture of a pair', () => {
  const turn = (over: Partial<PairTurn> = {}): PairTurn => ({ e: 0.6, omega: 0.7, shareA: 0.3, mean: 0, flow: false, sunk: false, ...over })

  test('both go round their common centre inside the frame and never touch, whatever their path and masses', () => {
    for (const shareA of [0.08, 0.3, 0.5, 0.7]) {
      for (const e of [0, 0.3, 0.8]) {
        for (let mean = -3; mean <= 3; mean += 0.5) {
          const at = pairSpotsOf(turn({ shareA, e, mean }), 14, 9, 72, 1.5)
          expect(Math.hypot(at.ax - at.bx, at.ay - at.by)).toBeGreaterThan(at.ra + at.rb)
          for (const [x, y, r] of [[at.ax, at.ay, at.ra], [at.bx, at.by, at.rb]]) {
            expect(Math.max(Math.abs(x - 36), Math.abs(y - 36)) + r).toBeLessThanOrEqual(35)
          }
        }
      }
    }
  })

  test('inside one swarm B stands on its own side of A, half a turn later on the other', () => {
    const way = (mean: number): number => pairWayOf(turn({ e: 0, omega: 0, mean }))
    expect(Math.abs(Math.cos(way(0)) + Math.cos(way(Math.PI)))).toBeLessThan(1e-9)
    expect(way(0.001)).toBe(way(0))
  })

  test('is drawn anew as they move and only then, and the gas shows from one to the other', () => {
    withStubDom(() => {
      const picture = new StarPortrait()
      const canvas = picture.canvas as unknown as StubElement
      const shot = (card: PairCard): string => { picture.show(card.look); return canvas.toDataURL() }
      const first = shot(cardOf({}, 3))
      expect(shot(cardOf({}, 3))).toBe(first)
      expect(shot(cardOf({}, 3 + pairPeriod(cardOf().pair) / 3))).not.toBe(first)
      expect(shot(cardOf(DEAD))).not.toBe(shot(cardOf({ ...DEAD, stage: 'wdStar' })))
    })
    const px = new Uint8ClampedArray(72 * 72 * 4)
    renderStar(cardOf({ stage: 'commonEnvelope' }).look, px, 72)
    expect(px.some((v) => v > 0)).toBe(true)
  })
})

describe("the card's keys of a pair", () => {
  test('the pair, A and B stand first, the shown one is marked and a click asks for another', () => {
    withStubDom(() => {
      const tips = { show: () => {}, hide: () => {}, owns: () => false } as unknown as TipLayer
      const asked: string[] = []
      const row = new SystemRow(tips, new PlanetStrip(tips, () => {}), { star: () => asked.push('pair'), sun: (sun) => asked.push(`sun ${sun}`), parent: () => {}, moon: () => {}, open: () => {} })
      const card = cardOf()
      const show = (current: 0 | 1 | null): StubElement[] => {
        row.show({ at: 'star', planet: null, star: { icon: 'binary', name: 'Kepler' }, suns: card.keys(current), moons: null })
        row.settle(null, 'main')
        return (row.root as unknown as StubElement).find((n) => n.tag === 'button').slice(0, 3)
      }
      const marked = (keys: StubElement[]): boolean[] => keys.map((key) => key.getAttribute('aria-current') === 'true')
      const keys = show(null)
      expect(row.empty).toBe(false)
      expect(marked(keys)).toEqual([true, false, false])
      expect(keys.map((key) => key.dataset.tip)).toEqual(['Kepler', 'To the star Kepler A', 'To the star Kepler B'])
      keys.forEach((key) => key.click())
      expect(asked).toEqual(['sun 0', 'sun 1'])
      expect(marked(show(1))).toEqual([false, false, true])
      keys.forEach((key) => key.click())
      expect(asked.slice(2)).toEqual(['pair', 'sun 0'])
      expect(keys[0].dataset.tip).toBe('To both stars of Kepler')
    })
  })
})

describe('the name on the card of a star of a pair', () => {
  test('is written out where it cannot be edited, and the pencil is gone', () => {
    withStubDom(() => {
      const part = (): HTMLElement => new StubElement() as unknown as HTMLElement
      const dom = { title: part(), titleText: part(), nameHost: part(), nameButton: part(), nameText: part(), tagNode: part(), subtitle: part(), beneathText: part(), edit: { active: false } }
      const title = new CardTitle(dom as never, {} as never)
      title.showNaming('Kepler', NAMING)
      expect([dom.titleText.hidden, dom.nameButton.hidden]).toEqual([true, false])
      title.showNaming('Kepler A', { ...NAMING, name: 'Kepler A', editable: false })
      expect([dom.titleText.hidden, dom.titleText.textContent, dom.nameButton.hidden]).toEqual([false, 'Kepler A', true])
    })
  })
})

describe('the way to a star and back', () => {
  function moves(over: { self?: boolean; sunChosen?: boolean; close?: boolean; travels?: boolean }) {
    const calls: string[] = []
    const say = (text: string) => (...args: unknown[]) => void calls.push([text, ...args.filter((v) => v !== undefined)].join(' '))
    const w = {
      selection: { id: 7 },
      selector: { self: over.self ?? false, sunChosen: over.sunChosen ?? false, planet: null, choosePair: say('pair'), selectStar: say('select'), followStar: say('follow') },
      cam: { job: null, cancelMotion: say('cancel'), flyToSelection: say('fly'), remember: say('remember') },
      closeUp: { stop: () => (over.close === true ? 'close' : 'system'), leave: say('leave'), travelTo: () => over.travels === true },
    }
    return { calls, w: w as unknown as PairMoves }
  }

  test('from its close-up out to the pair, from a star chosen in the system to the pair, else back to the star', () => {
    const run = (over: Parameters<typeof moves>[0]): string[] => { const m = moves(over); toWhole(m.w); return m.calls }
    expect(run({ self: true, close: true, sunChosen: true })).toEqual(['leave'])
    expect(run({ sunChosen: true })).toEqual(['pair', 'remember', 'fly'])
    expect(run({})).toEqual(['select 7', 'follow'])
  })

  test('to a star: one flight from a close-up, else as near as the view is, or to the pair opened', () => {
    const run = (zoom: number, travels = false): string[] => { const m = moves({ travels }); toSun(m.w, 1, { zoom, systemZoom: 60 }); return m.calls }
    expect(run(90, true)).toEqual([])
    expect(run(90)).toEqual(['select 7 1', 'remember', 'fly 90'])
    expect(run(2)).toEqual(['select 7 1', 'remember', 'fly'])
  })

  test('the breadcrumb ends at the star, and its pair is the step before', () => {
    const t = pairScene(1)
    t.world.closeShown = true
    t.selector.chooseSelf()
    expect(t.crumbs()).toEqual(['Universe', 'Ada', 'Kepler', 'Kepler B'])
    t.crumb('star')
    expect(t.calls).toEqual(['leave'])
  })
})

describe('which star the card speaks of', () => {
  const close = (shown: boolean) => ({ closeShown: () => shown })

  test('the chosen one, or the one on screen in the close-up of a whole pair, and none on a world', () => {
    expect(shownSun({ sun: 1, sunChosen: true, self: false, planet: null }, close(false))).toBe(1)
    expect(shownSun({ sun: 0, sunChosen: false, self: true, planet: null }, close(true))).toBe(0)
    expect(shownSun({ sun: 0, sunChosen: false, self: true, planet: null }, close(false))).toBeNull()
    expect(shownSun({ sun: 0, sunChosen: true, self: false, planet: { index: 1, name: 'b', moon: null } }, close(true))).toBeNull()
  })

  test('the picture stays in the close-up of a star of a pair and of a star with a people', () => {
    expect(keepsPicture(Kind.Star, true, false)).toBe(true)
    expect(keepsPicture(Kind.Star, false, true)).toBe(true)
    expect(keepsPicture(Kind.Star, false, false)).toBe(false)
    expect(keepsPicture(Kind.NeutronStar, false, true)).toBe(false)
  })

  test('a world chosen after a star lets go of it, so the star key leads back to the pair', () => {
    const { id, selector } = pairScene(0)
    expect(selector.sunChosen).toBe(true)
    selector.slotGone = () => false
    selector.selectPlanet(id, 0, 'b')
    expect([selector.sunChosen, selector.planet?.index]).toEqual([false, 0])
  })
})

describe('the card when a star of the pair dies', () => {
  const AGE = lifetimeOfMass(12) * 6
  const before: Star = { stage: 'pair', mA: 12, mB: 6, age: AGE }
  const after: Star = { stage: 'wdStar', mA: 6, mB: 6, age: AGE }

  afterEach(() => pairDeaths.clear())

  function whiteDwarf(chosen: 0 | 1 | null) {
    const t = pairScene(chosen, before)
    t.tick()
    t.world.frame = frameOf({ ...after, id: t.id })
    t.hear({ type: 'starDied', id: t.id, which: 0, remnantId: t.id, end: 'whiteDwarf', pair: true, supernova: false })
    t.tick()
    return t
  }

  test('a white dwarf starts hot at its death, counts its years from there and cools', () => {
    const t = whiteDwarf(0)
    expect(t.shown.lines?.title).toBe('Kepler A')
    expect([t.chip('For'), t.chip('Heat')]).toEqual(['about 0 years', '18,000 K'])
    t.world.frame = { ...frameOf({ ...after, id: t.id, age: AGE + 30 }), time: 530 } as FrameData
    t.tick()
    expect([t.chip('For'), t.chip('Heat')]).toEqual([`about ${formatYears(yearsOf(30))}`, '15,700 K'])
  })

  test('a death the page did not see is given no years, and its colour is the estimate', () => {
    const t = pairScene(0, after)
    t.tick()
    expect(t.shown.facts?.chips.map((c) => c.label)).toEqual(['Mass', 'Age', 'Heat', 'Turns'])
    expect(t.chip('Heat')).toBe('12,300 K')
  })

  test('a new universe forgets the deaths of the last', () => {
    const t = whiteDwarf(0)
    expect(t.chip('For')).toBeDefined()
    t.hear({ type: 'bang' })
    t.tick()
    expect(t.chip('For')).toBeUndefined()
  })

  function supernova(chosen: 0 | 1 | null) {
    const t = pairScene(chosen)
    t.tick()
    /* The HUD reads the path every frame. */
    t.crumbs()
    t.world.frame = frameOf({ id: t.id, stage: 'single', remnant: true })
    t.hear({ type: 'starDied', id: t.id, which: 0, remnantId: REMNANT, end: 'neutronStar', pair: true, supernova: true })
    t.hear({ type: 'pairBroken', id: t.id, lost: 0, cause: 'supernova', regime: 'mid' })
    t.tick()
    return t
  }

  test('the chosen star goes to what it left, and the breadcrumb keeps the galaxy until it knows its own', () => {
    const t = supernova(0)
    expect(t.selected()).toBe(REMNANT)
    expect(t.shown.lines?.title).toBe('Cinder')
    expect(t.crumbs()).toEqual(['Universe', 'Ada', 'Cinder'])
    t.world.galaxyOf.set(REMNANT, { uid: 2, name: 'Vega' })
    expect(t.crumbs()).toEqual(['Universe', 'Vega', 'Cinder'])
  })

  test('a galaxy stands in for a while only, and the pair that ended is forgotten', () => {
    const clock = spyOn(performance, 'now').mockReturnValue(1000)
    const t = supernova(0)
    clock.mockReturnValue(1000 + GALAXY_STANDS_MS)
    expect(t.crumbs()).toEqual(['Universe', 'Cinder'])
    clock.mockRestore()
    const dwarf = whiteDwarf(0)
    dwarf.hear({ type: 'pairBroken', id: dwarf.id, lost: 0, cause: 'typeIa', regime: 'mid' })
    dwarf.tick()
    expect(pairDeaths.diedAt(dwarf.id)).toBeUndefined()
  })

  test('the other star keeps the choice and is one star again', () => {
    for (const sun of [1, null] as const) {
      const t = supernova(sun)
      expect([t.selected(), t.selector.sunChosen, t.shown.place]).toEqual([t.id, false, `s:${t.id}`])
      expect(t.crumbs()).toEqual(['Universe', 'Ada', 'Kepler'])
    }
  })

  test('a star that left no body of its own leaves the choice on the pair', () => {
    const t = pairScene(0)
    t.tick()
    t.world.frame = frameOf({ id: t.id, stage: 'single' })
    t.hear({ type: 'starDied', id: t.id, which: 0, remnantId: t.id, end: 'whiteDwarf', pair: true, supernova: false })
    t.hear({ type: 'pairBroken', id: t.id, lost: 0, cause: 'typeIa', regime: 'mid' })
    t.tick()
    expect([t.selected(), t.selector.sunChosen, t.shown.place]).toEqual([t.id, false, `s:${t.id}`])
    expect(t.crumbs()).toEqual(['Universe', 'Ada', 'Kepler'])
  })

  test('and goes to the one body that both became', () => {
    for (const sun of [0, 1, null] as const) {
      const t = pairScene(sun)
      t.tick()
      const both = frameOf({ id: t.id, stage: 'single', remnant: true })
      both.id[0] = -5
      t.world.frame = both
      t.intake.pairs.passing = { id: t.id, to: REMNANT, at: 0 }
      t.hear({ type: 'starDied', id: t.id, remnantId: REMNANT, end: 'neutronStar', supernova: true })
      t.tick()
      expect([t.selected(), t.shown.lines?.title]).toEqual([REMNANT, 'Cinder'])
    }
  })
})

describe('the swarm and the spin of a star of a pair', () => {
  const swarm = { share: 0.4 }

  test('the swarm is on the card of the star it stands round, and on the pair', () => {
    for (const [regime, rows] of [['mid', [swarm, swarm, null]], ['wide', [swarm, swarm, null]], ['close', [swarm, swarm, swarm]]] as const) {
      const got = ([null, 0, 1] as const).map((sun) => {
        const t = pairScene(sun, { id: idOf(regime) })
        t.world.swarm = swarm
        t.tick()
        return t.shown.swarm
      })
      expect(got).toEqual([...rows])
    }
  })

  test('B turns as itself before A dies and after, whatever the body stores for A', () => {
    const rot = 1e-6
    const turns = (star: Star, sun: 0 | 1): string | undefined => {
      const t = pairScene(sun, star)
      t.tick()
      return t.chip('Turns')
    }
    const lone: Star = { stage: 'pair', mA: 14, mB: 6, age: 100 }
    expect(turns({ ...lone, rot }, 0)).not.toBe(turns(lone, 0))
    expect(turns({ ...lone, rot }, 1)).toBe(turns(lone, 1))
    expect(turns({ ...lone, stage: 'wdStar', mA: 7, rot }, 1)).toBe(turns({ ...lone, stage: 'wdStar', mA: 7 }, 1))
    const omega = (stage: PairStageLabel): number | undefined => pairFactsAt(SEED, frameOf({ ...lone, stage, rot }), 0, 1, false)?.suns[1].omega
    expect(omega('wdStar')).toBe(pairFactsAt(SEED, frameOf(lone), 0, 1, false)?.suns[1].omega as number)
  })

  test('an open rename box closes as the card turns to one star', () => {
    const t = pairScene(null)
    t.shown.renaming = true
    t.tick()
    expect(t.shown.cancelled).toBe(0)
    t.world.closeShown = true
    t.selector.chooseSelf()
    t.tick()
    expect([t.shown.cancelled, t.shown.lines?.title]).toEqual([1, 'Kepler A'])
  })
})
