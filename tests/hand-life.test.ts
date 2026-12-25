import { describe, expect, test } from 'bun:test'
import { HAND } from '../src/config'
import { LifeBook } from '../src/app/lifeBook'
import { LifeWatch } from '../src/app/lifeWatch'
import type { SimEvent } from '../src/engine/events'
import { handDigestOf, handStateOf, type HandPreview, type HandTarget } from '../src/features/hand'
import { GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { lifeFeature, lifeFrame, lifeRowsOf } from '../src/features/life'
import { hostFacts, isCandidate, modeAtAge, modeWith } from '../src/features/life/facts'
import { climateLife } from '../src/features/life/impact'
import { readHost } from '../src/features/life/read'
import { METALS } from '../src/features/metals'
import { planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { Kind } from '../src/sim/bodies'
import { TRAIT_SLOTS, withClimateStep } from '../src/systems/bombardment'
import type { SlotMode } from '../src/systems/habitability'
import { HAND_REFUSAL, type HandPower } from '../src/systems/hand'
import { LIFE_CAUSE, type LifeSlot } from '../src/systems/life'
import { SimHost } from '../src/worker/simHost'
import { lifeCardLines } from '../src/ui/describeLife'
import type { FeedDraft } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import type { FrameData } from '../src/worker/protocol'
import { FIXTURE_MINDS, openSave } from './helpers/civSim'
import { digestsOf, findPower, sendPower, type PowerTarget } from './helpers/handPowers'

/* The glue between LB-8's hand (P2b) and life (P2c), on the minds fixture (seed 2 at 2,400 game-s): a climate nudge reaches the life read (record.hand.climate in the host facts, the (traits, climate) seen pair, a forced read at the nudge), a spell it ends is blamed on your hand (LIFE_CAUSE.hand), a step that would switch a living world's mode is refused at preview and apply, and the comet's fall carries cause hand, which LifeWatch keeps for the card and never tells. */

const TIMEOUT = 300_000

function opened(): SimHost {
  const host = openSave(FIXTURE_MINDS)
  host.region.step()
  return host
}

const recordAt = (host: SimHost, target: HandTarget): SystemRecord => host.region.component<SystemRecord>(SYSTEM_COMPONENT).get(target.hostId) as SystemRecord
const entryAt = (host: SimHost, target: HandTarget): LifeSlot | undefined => recordAt(host, target).life?.find((e) => e.slot === target.slot)

/* The first planet target whose preview of `power` passes `pick`, given the slot's life entry. */
function findTarget(host: SimHost, power: HandPower, args: readonly number[], pick: (p: HandPreview, entry: LifeSlot | undefined) => boolean): PowerTarget {
  const found = findPower(host, power, args, (p, record, slot) => pick(p, record.life?.find((e) => e.slot === slot)))
  if (found === null) {
    throw new Error(`no ${power} target`)
  }
  return found
}

const send = sendPower

/* A lifeless open spell is rare in a grown universe, so every open spell is emptied first. */
function emptyWorlds(host: SimHost): void {
  for (const [, record] of host.region.component<SystemRecord>(SYSTEM_COMPONENT).entries()) {
    for (const entry of record.life ?? []) {
      if (entry.mode !== 0) {
        entry.rung = 0
        entry.banked = 0
      }
    }
  }
}

/* The slot's mode on the host's pure light curve now, as the grid reads, changeTime bisects and warnHomes forecast it: it must see the nudged climate word. */
function curveMode(host: SimHost, target: HandTarget): number {
  const { region } = host
  const facts = hostFacts(region, region.bodies.indexOf(target.hostId), recordAt(host, target))
  const planet = facts?.spec.planets.find((p) => p.index === target.slot)
  return facts === undefined || planet === undefined ? -1 : modeAtAge(facts, planet, facts.age)
}

const rowOf = (host: SimHost, target: HandTarget) => lifeRowsOf(lifeFrame(host.region)).find((row) => row.hostId === target.hostId && row.slot === target.slot)

describe('a climate nudge reaches the life read', () => {
  test('a nudge that ends a lifeless spell ends it exactly at the nudge, cause hand, and the card says so', () => {
    const host = opened()
    emptyWorlds(host)
    const found = findTarget(host, 'climate', [-1, 1], (p, entry) => p.refusal === 0 && p.before.mode !== 0 && p.after.mode === 0 && entry !== undefined && entry.mode !== 0 && entry.rung === 0)
    const at = send(host, 1, 'climate', found)
    expect(handStateOf(host.region)).toEqual({ spent: HAND.cost.climate, last: [1, 1, 0] })
    expect(entryAt(host, found.target)).toMatchObject({ mode: 0, rung: 0, endedAt: at, cause: LIFE_CAUSE.hand })
    expect(curveMode(host, found.target)).toBe(0)
    const row = rowOf(host, found.target)
    expect(row?.cause).toBe(LIFE_CAUSE.hand)
    expect(lifeCardLines(row, undefined, host.region.epochElapsed, host.region.time).step).toBe('No longer habitable · your hand')
  }, TIMEOUT)

  test('a nudge that opens a spell opens it exactly at the nudge', () => {
    const host = opened()
    const found = findTarget(host, 'climate', [-1, 1], (p, entry) => p.refusal === 0 && p.before.mode === 0 && p.after.mode !== 0 && (entry === undefined || entry.rung === 0))
    const at = send(host, 2, 'climate', found)
    expect(handStateOf(host.region).last).toEqual([2, 1, 0])
    expect(entryAt(host, found.target)).toMatchObject({ mode: found.preview.after.mode, since: at })
    expect(curveMode(host, found.target)).toBe(found.preview.after.mode)
  }, TIMEOUT)

  test('a nudge that would switch a living world\'s mode is refused at the preview and at apply, and writes nothing', () => {
    const host = opened()
    const found = findTarget(host, 'climate', [-1, 1], (p, entry) => p.refusal === HAND_REFUSAL.endsLife && entry !== undefined && entry.mode !== 0 && entry.rung >= 1)
    expect({ cost: found.preview.cost, after: found.preview.after.mode }).toEqual({ cost: 0, after: found.preview.before.mode })
    send(host, 3, 'climate', found)
    expect(handStateOf(host.region)).toEqual({ spent: 0, last: [3, 0, HAND_REFUSAL.endsLife] })
    /* The first press catches the world's life up to now, as every hand command does; the second finds it caught up. */
    const before = { ...(entryAt(host, found.target) as LifeSlot) }
    send(host, 4, 'climate', found)
    expect(handStateOf(host.region)).toEqual({ spent: 0, last: [4, 0, HAND_REFUSAL.endsLife] })
    expect(recordAt(host, found.target).hand).toBeUndefined()
    expect(entryAt(host, found.target)).toMatchObject({ mode: before.mode, rung: before.rung, since: before.since })
  }, TIMEOUT)
})

function watchRig() {
  const toasts: Message[] = []
  const rows: FeedDraft[] = []
  const book = new LifeBook()
  const watch = new LifeWatch({
    book,
    log: { hasPinned: () => false, push: (draft) => rows.push(draft) },
    toasts: { push: (messages) => toasts.push(...messages) },
    world: { planetName: (_host, index) => `Aurelia ${index}`, worldName: () => '' },
    saved: { planetSaved: () => true },
  })
  watch.observe({ count: 0, id: [], time: 0, epochTime: 0, lifeRows: new Float64Array(0) } as unknown as FrameData, 0)
  return { watch, book, toasts, rows }
}

describe('the comet\'s fall is your hand', () => {
  test('a reset announces its fall with cause hand; LifeWatch keeps the loss for the card and tells no toast or log row, where an impact tells one', () => {
    const host = opened()
    const found = findTarget(host, 'comet', [0], (p) => p.refusal === 0 && p.comet?.kind === 'reset' && p.civ === null && p.comet.fallTo === 0)
    const falls: SimEvent[] = []
    host.region.events.on('lifeFell', (event) => {
      falls.push(event)
    })
    send(host, 4, 'comet', found)
    const fall = falls.find((event) => event.type === 'lifeFell' && event.hostId === found.target.hostId && event.index === found.target.slot)
    expect(fall).toMatchObject({ type: 'lifeFell', cause: LIFE_CAUSE.hand, to: 0 })
    const hand = watchRig()
    hand.watch.noteEvent(fall as SimEvent, 10)
    expect({ toasts: hand.toasts.length, rows: hand.rows.length }).toEqual({ toasts: 0, rows: 0 })
    const loss = hand.book.lossOf(found.target.hostId, found.target.slot)
    expect(loss?.cause).toBe(LIFE_CAUSE.hand)
    expect(lifeCardLines(undefined, loss, 0, 10).step).toContain('· your hand')
    const impact = watchRig()
    impact.watch.noteEvent({ ...(fall as SimEvent), cause: LIFE_CAUSE.impact } as SimEvent, 10)
    expect(impact.toasts.map((t) => t.key)).toEqual(['savedWorldLifeEnded'])
  }, TIMEOUT)
})

describe('a resume after your hand', () => {
  test('a save taken after a climate step that changes a world and a shield resumes to the uninterrupted run: bodies, life, civs and hand', () => {
    const host = opened()
    const nudge = findTarget(host, 'climate', [-1, 1], (p) => p.refusal === 0 && p.before.mode !== p.after.mode)
    send(host, 1, 'climate', nudge)
    const shield = findTarget(host, 'shield', [0], (p) => p.refusal === 0)
    send(host, 2, 'shield', shield)
    expect(handStateOf(host.region)).toEqual({ spent: HAND.cost.climate + HAND.cost.shield, last: [2, 1, 0] })
    const plain = opened()
    expect(handDigestOf(host.region)).not.toBe(handDigestOf(plain.region))
    const save = structuredClone(host.takeSave(0))
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    const goal = host.region.steps + 400
    for (const h of [host, resumed]) {
      while (h.region.steps < goal) {
        h.region.step()
      }
    }
    expect(digestsOf(resumed)).toEqual(digestsOf(host))
  }, TIMEOUT)
})

const STAR_MASS = 12
const AT = 600
const NO_HAND = { comet: 0, struck: -1, shields: [], marks: [] }

interface Built {
  region: Region
  star: number
  slot: number
  word: number
  before: SlotMode
  after: SlotMode
}

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature).install(lifeFeature)
}

/* A star born at time 0 and read at AT, the first whose planet slot (a life candidate, formed) changes what it carries from `before` to `after` under one climate step: built here, so the rule does not rest on any fixture. */
function builtWorld(want: (before: SlotMode, after: SlotMode) => boolean): Built {
  for (let seed = 1; seed < 4000; seed++) {
    const region = regionWith(seed)
    const star = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: STAR_MASS })
    const index = region.bodies.indexOf(star)
    region.bodies.metal[index] = STAR_MASS * METALS.solar
    ignite(region, index, 'pairs')
    region.time = AT
    region.bodies.age[region.bodies.indexOf(star)] = AT
    const record = recordOf(region, star)
    const facts = record === undefined ? undefined : hostFacts(region, region.bodies.indexOf(star), record)
    for (const planet of facts?.spec.planets ?? []) {
      if (facts === undefined || planet.index >= TRAIT_SLOTS || !isCandidate(facts, planet)) {
        continue
      }
      for (const k of [-1, 1]) {
        const word = withClimateStep(0, planet.index, k)
        const before = modeWith(facts, planet, facts.traits, 0)
        const after = modeWith(facts, planet, facts.traits, word)
        if (want(before, after)) {
          return { region, star, slot: planet.index, word, before, after }
        }
      }
    }
  }
  throw new Error('no built world')
}

/* The grid's read at AT under no nudge, then the hand's word set and the hook's read at the same time with `seen` as the word the worlds were last read with. */
function nudge(world: Built, seen: number): LifeSlot | undefined {
  const { region, star, slot, word } = world
  const index = region.bodies.indexOf(star)
  const record = recordOf(region, star) as SystemRecord
  readHost(region, hostFacts(region, index, record)!, AT, record.traits ?? 0)
  record.life = (record.life ?? []).map((e) => (e.slot === slot ? { ...e, rung: 0, banked: 0 } : e))
  record.hand = { climate: word, ...NO_HAND }
  climateLife(region, star, record, seen)
  return record.life.find((e) => e.slot === slot)
}

describe('the climate rule on a built world', () => {
  test('a step that ends a lifeless spell ends it at the nudge with cause hand; a read that has already seen the word changes nothing', () => {
    const ends = (before: SlotMode, after: SlotMode): boolean => before !== 0 && after === 0
    expect(nudge(builtWorld(ends), 0)).toMatchObject({ mode: 0, rung: 0, endedAt: AT, cause: LIFE_CAUSE.hand })
    const seen = builtWorld(ends)
    expect(nudge(seen, seen.word)).toMatchObject({ mode: seen.before, endedAt: -1 })
  })

  test('a step that opens a spell opens it at the nudge', () => {
    const world = builtWorld((before, after) => before === 0 && after !== 0)
    expect(nudge(world, 0)).toMatchObject({ slot: world.slot, mode: world.after, since: AT, rung: 0 })
  })
})
