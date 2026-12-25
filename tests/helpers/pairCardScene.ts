import { createCrumbPort, type CrumbWorld } from '../../src/app/crumbPort'
import { crumbAct, crumbSourceOf } from '../../src/app/hudWiring'
import type { Passing } from '../../src/app/pairBook'
import { CardPhase, type CardPhaseDeps } from '../../src/app/phases/cardPhase'
import { EventsPhase, type EventsPhaseDeps } from '../../src/app/phases/eventsPhase'
import { SelectionControl } from '../../src/app/selectionControl'
import type { TickContext } from '../../src/app/tickContext'
import type { SimEvent } from '../../src/engine/events'
import { Kind } from '../../src/sim/bodies'
import { PAIR_STAGE_CODE, regimeOf, type PairStageLabel } from '../../src/systems/binary'
import { pairAt } from '../../src/systems/pairDisplay'
import { breadcrumbParts } from '../../src/ui/breadcrumb'
import { starFacts, type CardFacts } from '../../src/ui/cardFacts'
import type { CardLines } from '../../src/ui/describeKind'
import { indexOfId, Selection } from '../../src/ui/selection'
import type { FrameData } from '../../src/worker/protocol'

export const SEED = 1
export const REMNANT = 900001
export const NAMES: Record<number, string> = { [REMNANT]: 'Cinder' }

export function idOf(regime: string): number {
  for (let id = 10; ; id++) {
    if (regimeOf(SEED, id) === regime) {
      return id
    }
  }
}

export interface Star {
  stage?: PairStageLabel
  mA?: number
  mB?: number
  flags?: number
  age?: number
  id?: number
  remnant?: boolean
  rot?: number
}

export function frameOf({ stage = 'pair', mA = 14, mB = 6, flags = 0, age = 100, id = idOf('mid'), remnant = false, rot = 0 }: Star = {}): FrameData {
  const two = (a: number, b: number): Float64Array => Float64Array.of(a, b)
  const none = two(0, 0)
  return {
    count: remnant ? 2 : 1, id: Int32Array.of(id, REMNANT), kind: Uint8Array.of(Kind.Star, Kind.NeutronStar), flags: Uint8Array.of(flags, 0), mass: two(mA + mB, 5), age: two(age, 0), life: two(0.4, 0), rot: two(rot, 0), rotAge: none,
    pairStage: Uint8Array.of(PAIR_STAGE_CODE[stage], 0), pairMassA: two(mA, 0), pairMassB: two(mB, 0), pairSep: two(2, 0), sysId: Int32Array.of(5, -1), systemId: Int32Array.of(5, -1),
    sysMask: none, sysCut: none, sysForming: none, sysBarren: none, z: none, progenitor: none, feed: none, holeJet: none, holeState: none, rogueIdx: none, x: none, y: none, radius: two(1, 1), time: 500, epochTime: 0, period: 0,
  } as unknown as FrameData
}

interface Shown {
  lines: CardLines | null
  facts: CardFacts | null
  swarm: unknown
  place: string | null
  renaming: boolean
  cancelled: number
}

/* The real event and card phases round a real selection, with a card that only notes what it is given. */
export function pairScene(sun: 0 | 1 | null, start: Star = {}) {
  const id = start.id ?? idOf('mid')
  const world = { frame: frameOf({ ...start, id }), events: [] as SimEvent[], swarm: null as unknown, closeShown: false, galaxyOf: new Map<number, { uid: number; name: string }>([[id, { uid: 1, name: 'Ada' }]]) }
  const client = {
    get latest() {
      return world.frame
    },
    drainEvents: () => world.events.splice(0),
  }
  const model = new Selection()
  const calls: string[] = []
  const selector = new SelectionControl({
    model, galaxyWatch: { sel: null, drop: () => {}, setFollowing: () => {} } as never, milestones: { markDone: () => {} },
    lookup: { systemAround: () => ({ planets: [] }) as never, pairOf: (star: number) => (star !== id ? null : pairAt(SEED, world.frame, 0, star)) },
    names: { endingOf: () => undefined }, client: client as never, now: () => 0,
  })
  selector.selectStar(id, sun ?? undefined)
  const closeUp = { closeShown: () => world.closeShown, passGoal: () => {}, worlds: { passAll: () => {} }, easeToCap: () => {}, stop: () => (world.closeShown ? 'close' : 'system'), leave: () => calls.push('leave'), travelTo: () => false, city: null }
  const cam = { passFocus: () => {}, followStar: () => {}, followGalaxy: () => {}, job: null, cancelMotion: () => {}, flyToSelection: () => {}, remember: () => {} }
  const none = (): void => {}
  const intake: { pairs: { passing: Passing | null; note: (event: SimEvent) => SimEvent }; massOf: () => undefined } = { pairs: { passing: null, note: (event) => event }, massOf: () => undefined }
  const events = new EventsPhase({
    client, intake, selector, cam, closeUp, scene: { cloudLevel: 'off', effects: { add: none } }, galaxyWatch: { noteEvent: none }, lifeWatch: { noteEvent: none }, civs: { noteEvent: none }, civPage: { noteEvent: none, stepWatch: none }, hand: { noteEvent: none }, feedWiring: { noteEvent: none },
    opening: { onEvent: none }, hud: { flashDust: none }, bangFx: { bang: none }, onboarding: { notify: none }, milestones: { notify: none, has: () => true }, titleCard: { request: none }, input: { noteBang: none },
  } as unknown as EventsPhaseDeps)
  const shown: Shown = { lines: null, facts: null, swarm: null, place: null, renaming: false, cancelled: 0 }
  const card = new Proxy({} as Record<string, unknown>, {
    get: (_, key: string) => {
      if (key === 'renaming') {
        return shown.renaming
      }
      if (key === 'show') {
        return (lines: CardLines) => {
          shown.lines = lines
          shown.facts = starFacts(lines, false, undefined)
        }
      }
      if (key === 'hide') {
        return () => {
          shown.lines = null
          shown.facts = null
        }
      }
      if (key === 'cancelRename') {
        return () => {
          shown.renaming = false
          shown.cancelled++
        }
      }
      if (key === 'setSwarm') {
        return (swarm: unknown) => (shown.swarm = swarm)
      }
      if (key === 'setPlace') {
        return (place: { key: string } | null) => (shown.place = place?.key ?? null)
      }
      return none
    },
  })
  const nameOf = (body: number): string => NAMES[body] ?? 'Kepler'
  const phase = new CardPhase({
    params: { seed: SEED }, camera: { zoom: 1 }, scene: {}, cam, selection: model, card, selector, closeUp, speed: { paused: false }, settingsUi: { clouds: true }, rogueCauses: { get: () => undefined }, fateEnd: { ended: false }, ended: { offer: () => null },
    savedBook: { hasRef: () => false, planetSaved: () => false }, galaxyWatch: { sel: null, heartTitle: () => null }, markers: { bodyMarker: () => ({ x: 0, y: 0, r: 1 }) },
    naming: { renameStale: () => false, namingOf: (body: number) => ({ name: nameOf(body), tag: 'LG-1', generated: nameOf(body), editable: true }), notesOf: () => [] },
    lookup: { hostSpecOf: () => ({ designation: 'LG-1', planets: [], belts: [] }), quietFlag: () => 0, siblingStrip: () => undefined, worldStateOf: () => ({}) },
    civPage: { layer: { swarms: { of: () => undefined }, hues: new Map() }, cardFor: () => ({ view: null, swarm: world.swarm }), trafficFor: () => null },
    hand: { cardOf: () => null }, worldViews: { sync: none, cardFor: () => null, paintFor: () => null, nameAt: () => '' },
  } as unknown as CardPhaseDeps)
  const port = createCrumbPort({
    selection: model, selector, closeUp, cam, latest: () => world.frame,
    galaxyWatch: { sel: null, ofStar: (star: number) => world.galaxyOf.get(star) ?? null }, ended: { hostOfEnded: () => undefined }, naming: { bodyTitle: nameOf, rogueTitle: () => '' }, rogueCauses: { get: () => undefined },
    lookup: { systemIdOfBody: () => 5 },
  } as unknown as CrumbWorld)

  return {
    id,
    world,
    selector,
    shown,
    calls,
    intake,
    tick(): void {
      events.playEvents({ at: 0, realTime: 0 } as TickContext)
      const frame = world.frame
      const selected = model.id
      const index = selected === null ? -1 : indexOfId(frame.id, frame.count, selected)
      phase.show({ at: 0, realTime: 0, index, status: index >= 0 ? 'live' : 'none', systemAlpha: 0, systemTime: 3, view: {}, galaxyNow: null } as unknown as TickContext, frame)
    },
    hear(event: Record<string, unknown>): void {
      world.events.push({ x: 0, y: 0, time: world.frame.time, mass: 12, ejectaMass: 1, ...event } as unknown as SimEvent)
    },
    chip(label: string): string | undefined {
      return shown.facts?.chips.find((c) => c.label === label)?.text
    },
    crumbs: (): string[] => breadcrumbParts(crumbSourceOf(port)).map((p) => p.label),
    crumb: (level: 'star'): void => crumbAct(port, level),
    selected: (): number | null => model.id,
  }
}
