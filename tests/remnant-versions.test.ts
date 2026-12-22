import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { FEED_FROM, SIP_FROM } from '../src/render/remnant.constants'
import { holeFactsOf, neutronFactsOf } from '../src/render/remnantFacts'
import { coolStage, holeVersion, NEUTRON_PARTS, neutronParts, neutronTurnS, neutronVersion, type NeutronFacts } from '../src/render/remnantLook'
import type { CardLines } from '../src/ui/describeKind'
import { describeHole, describeNeutron, holeFlowLine, holeKindOf, neutronKindOf, neutronSpinLine, RemnantWords } from '../src/ui/remnantWords'
import { HOLE_NOTES, HOLE_WORDS, NEUTRON_NOTES, NEUTRON_WORDS } from '../src/ui/remnantWords.constants'
import { hoverTextOf } from '../src/ui/tooltip'
import { NS_BIRTH_MASS, nsBeta, nsDeathPeriod, SEC_PER_GAME_S } from '../src/systems/spin'

const YOUNG: NeutronFacts = { mass: NS_BIRTH_MASS, age: 30, progenitor: 30, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }

describe('which black hole is drawn', () => {
  test('its feeding decides between quiet, sipping and feeding, whichever way its disc turns', () => {
    for (const s of [1, -1]) {
      expect(holeVersion({ lambda: s * SIP_FROM * 0.9, jet: false, torn: false })).toBe('quiet')
      expect(holeVersion({ lambda: s * SIP_FROM, jet: false, torn: false })).toBe('sipping')
      expect(holeVersion({ lambda: s * FEED_FROM * 0.9, jet: false, torn: false })).toBe('sipping')
      expect(holeVersion({ lambda: s * FEED_FROM, jet: false, torn: false })).toBe('feeding')
    }
  })

  test('a jet outranks feeding and a torn star outranks both', () => {
    expect(holeVersion({ lambda: 0.5, jet: true, torn: false })).toBe('jets')
    expect(holeVersion({ lambda: 0.5, jet: true, torn: true })).toBe('torn')
  })

  test('the facts come from the frame columns: a wind only from a full-grown hole that feeds', () => {
    const at = (holeState: number, feed: number): boolean => holeFactsOf({ feed: [feed], holeJet: [0], holeState: [holeState] }, 0, 0).wind
    expect(at(2, 0.5)).toBe(true)
    expect(at(2, 0.001)).toBe(false)
    expect(at(1, 0.5)).toBe(false)
    expect(holeFactsOf({ feed: [0.2], holeJet: [1] }, 0, 0.4)).toEqual({ lambda: 0.2, jet: true, wind: false, axis: 0.4 })
    expect(holeFactsOf({}, 0, 0)).toEqual({ lambda: 0, jet: false, wind: false, axis: 0 })
  })
})

describe('which neutron star is drawn', () => {
  test('mass it gained, then birth, then a heavy progenitor, then its spin decide', () => {
    expect(neutronVersion(YOUNG)).toBe('pulsar')
    expect(neutronVersion({ ...YOUNG, mass: NS_BIRTH_MASS + 0.6 })).toBe('spunUp')
    expect(neutronVersion({ ...YOUNG, mass: NS_BIRTH_MASS + 0.6, pulsar: false })).toBe('quiet')
    expect(neutronVersion({ ...YOUNG, age: 1, progenitor: 60 })).toBe('newborn')
    expect(neutronVersion({ ...YOUNG, progenitor: 60 })).toBe('magnetar')
    expect(neutronVersion({ ...YOUNG, progenitor: 60, age: 100 })).toBe('pulsar')
    expect(neutronVersion({ ...YOUNG, progenitor: 0 })).toBe('pulsar')
    expect(neutronVersion({ ...YOUNG, pulsar: false, beam: 0 })).toBe('quiet')
  })

  test('from the frame columns it beams until the sim death line and not after', () => {
    const born = 0.11
    const offAt = (nsDeathPeriod(NS_BIRTH_MASS) ** 2 - born ** 2) / (nsBeta(NS_BIRTH_MASS) * SEC_PER_GAME_S)
    const at = (age: number): NeutronFacts => neutronFactsOf({ mass: [NS_BIRTH_MASS], age: [age], rot: [(-2 * Math.PI) / born], rotAge: [0], progenitor: [30] }, 0)
    expect(neutronVersion(at(offAt * 0.5))).toBe('pulsar')
    expect(neutronVersion(at(offAt * 1.5))).toBe('quiet')
    expect(at(offAt * 0.5).sense).toBe(-1)
    expect(at(1).progenitor).toBe(30)
  })

  test('a view without spin columns shows a young pulsar', () => {
    expect(neutronVersion(neutronFactsOf({}, 0))).toBe('pulsar')
    expect(Kind.NeutronStar).toBeGreaterThan(0)
  })

  test('every strength stays between 0 and 1, and only a cold one is not hot', () => {
    for (const f of [YOUNG, { ...YOUNG, mass: 5 }, { ...YOUNG, age: 1 }, { ...YOUNG, progenitor: 60 }, { ...YOUNG, pulsar: false }]) {
      const p = neutronParts(f)
      for (const k of NEUTRON_PARTS) {
        expect(p[k]).toBeGreaterThanOrEqual(0)
        expect(p[k]).toBeLessThanOrEqual(1)
      }
      expect(p.hot).toBe(neutronVersion(f) === 'quiet' ? 0 : 1)
    }
  })

  test('a quiet one cools without a step from just quiet to ages old', () => {
    expect(coolStage(0)).toBe(2)
    expect(coolStage(200)).toBe(2)
    expect(coolStage(1000)).toBe(0)
    expect(coolStage(5000)).toBe(0)
    for (let age = 100; age < 1200; age += 5) {
      const step = coolStage(age) - coolStage(age + 5)
      expect(step).toBeGreaterThanOrEqual(0)
      expect(step).toBeLessThan(0.05)
    }
  })

  test('a drawn turn takes 2.6 s or longer whatever the true spin, so no beam can strobe', () => {
    for (const periodS of [0.001, 0.0015, 0.1, 1, 8, Infinity]) {
      for (const f of [YOUNG, { ...YOUNG, mass: 5 }, { ...YOUNG, age: 1 }, { ...YOUNG, progenitor: 60 }, { ...YOUNG, pulsar: false }]) {
        expect(neutronTurnS({ ...f, periodS })).toBeGreaterThanOrEqual(2.6)
        expect(neutronTurnS({ ...f, periodS })).toBeLessThanOrEqual(6)
      }
    }
  })
})

describe('the card words', () => {
  test('a neutron star drawn from its facts is called by their version', () => {
    const facts: NeutronFacts[] = [YOUNG, { ...YOUNG, mass: 5 }, { ...YOUNG, age: 1 }, { ...YOUNG, progenitor: 60 }, { ...YOUNG, pulsar: false, beam: 0 }, { ...YOUNG, age: 4.5 }]
    for (const f of facts) {
      expect(neutronKindOf(neutronParts(f))).toBe(neutronVersion(f))
    }
    expect(Object.values(NEUTRON_WORDS)).toEqual(['Newborn neutron star', 'Pulsar', 'Spun-up pulsar', 'Magnetar', 'Cooling neutron star'])
    expect(Object.values(HOLE_WORDS)).toEqual(['Quiet', 'Sipping gas', 'Feeding', 'Firing jets', 'Tearing a star apart'])
  })

  test('a word holds while its cause hovers at a threshold, and each body has its own', () => {
    const words = new RemnantWords()
    const at = (lambda: number, jet = 0): string => words.hole(1, { lambda, jet, torn: 0 })
    expect(at(FEED_FROM * 1.01)).toBe('feeding')
    expect(at(FEED_FROM * 0.95)).toBe('feeding')
    expect(at(FEED_FROM * 0.7)).toBe('sipping')
    expect(at(FEED_FROM * 1.05)).toBe('sipping')
    expect(at(FEED_FROM * 1.3)).toBe('feeding')
    expect(at(0.5, 0.55)).toBe('feeding')
    expect(at(0.5, 0.65)).toBe('jets')
    expect(at(0.5, 0.45)).toBe('jets')
    expect(at(0.5, 0.35)).toBe('feeding')
    expect(words.hole(2, { lambda: FEED_FROM * 0.95, jet: 0, torn: 0 })).toBe('sipping')
    expect(at(0.5, 0.45)).toBe('feeding')
    expect(holeKindOf({ lambda: SIP_FROM * 0.9, jet: 0, torn: 0 }, 'sipping')).toBe('sipping')
    expect(holeKindOf({ lambda: SIP_FROM * 0.9, jet: 0, torn: 0 }, 'quiet')).toBe('quiet')
    const pulsar = neutronParts(YOUNG)
    expect(neutronKindOf({ ...pulsar, hot: 0.5 }, 'pulsar')).toBe('pulsar')
    expect(neutronKindOf({ ...pulsar, hot: 0.5 }, 'quiet')).toBe('quiet')
  })
})

describe('the card agrees with its picture', () => {
  const lines = (): CardLines => ({ title: 'x', age: 'Age', stage: 'Stage pulsar for 5 years', naming: { name: 'x', tag: '', generated: 'x', editable: true } })
  const said = (facts: NeutronFacts): CardLines => {
    const made = lines()
    describeNeutron(made, neutronVersion(facts), neutronParts(facts), 8, facts.age)
    return made
  }

  test('each neutron star has its own word, stage and sentence, and says beaming only where a beam is drawn', () => {
    const cases: [NeutronFacts, string, string, string][] = [
      [{ ...YOUNG, age: 1 }, 'Newborn neutron star', 'newborn neutron star', ' · beaming'],
      [YOUNG, 'Pulsar', 'pulsar', ' · beaming'],
      [{ ...YOUNG, mass: 5 }, 'Spun-up pulsar', 'neutron star', ' · beaming'],
      [{ ...YOUNG, progenitor: 60 }, 'Magnetar', 'magnetar', ''],
      [{ ...YOUNG, pulsar: false, beam: 0 }, 'Cooling neutron star', 'neutron star', ' · no longer beaming'],
    ]
    for (const [facts, word, stage, beam] of cases) {
      const made = said(facts)
      expect(made.kind).toBe(word)
      expect(made.stage?.startsWith(`Stage ${stage} for `)).toBe(true)
      expect(made.remnant).toBe(NEUTRON_NOTES[neutronVersion(facts)])
      expect(made.spin).toBe(`Spin once every 8 seconds${beam}`)
    }
  })

  test('a beam still fading is neither called beaming nor gone', () => {
    const parts = { ...neutronParts(YOUNG), hot: 0.1, beam: 0.6 }
    expect(neutronSpinLine('quiet', parts, 8)).toBe('Spin once every 8 seconds')
    expect(neutronSpinLine('magnetar', parts, 8)).toBe('Spin once every 8 seconds')
    expect(neutronSpinLine('pulsar', { ...parts, beam: 0.1 }, 8)).toBe('Spin once every 8 seconds')
  })

  test('a hole gives its word, sentence and feeding line together, with no made-up figure', () => {
    const made = lines()
    describeHole(made, 'torn', 0.1, 0)
    expect([made.feed, made.remnant, made.spin]).toEqual(['Tearing a star apart', HOLE_NOTES.torn, 'Feeding on a torn star'])
    expect(holeFlowLine('quiet', 0, 0)).toBe('Quiet · not feeding')
    expect(holeFlowLine('sipping', 0.002, 0.002)).toBe('Feeding a trickle')
    expect(holeFlowLine('feeding', -0.3, -0.3)).toBe('Feeding 30% of its limit')
    expect(holeFlowLine('feeding', 0.009, 0)).toBe('Feeding 1% of its limit')
    expect(holeFlowLine('jets', 0.01, 0)).toBe('Feeding · jets')
    expect(holeFlowLine('jets', 0.5, 0.5)).toBe('Feeding 50% of its limit · jets')
  })

  test('a hover or a list names the body as it is drawn, and nothing else', () => {
    const words = new RemnantWords()
    expect(words.nameOf(1, { neutron: neutronParts({ ...YOUNG, progenitor: 60 }) })).toBe('Magnetar')
    expect(words.nameOf(2, { hole: { lambda: 0.001, jet: 0, torn: 0 } })).toBe('Black hole · sipping gas')
    expect(words.nameOf(3, {})).toBeUndefined()
    expect(hoverTextOf(Kind.NeutronStar, 4.2, 0, 0, null, false, 'Magnetar')).toBe('Magnetar · 1.4 Sun')
  })
})
