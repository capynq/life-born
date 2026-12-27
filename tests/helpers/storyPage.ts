import type { SimEvent } from '../../src/engine/events'
import { memoryStorage, type SaveStore } from '../../src/save/db'
import type { SaveRecord, StoredRecord } from '../../src/save/format'
import type { StartEnv } from '../../src/save/startup'
import { Screen } from '../../src/story/base/screen'
import { Flight } from '../../src/story/flight/flight'
import { Input } from '../../src/story/flight/input'
import { Needs } from '../../src/story/flight/needs'
import { GlobeClient } from '../../src/story/globes/globeClient'
import { Journey } from '../../src/story/journey'
import type { StoryState } from '../../src/story/keep/storyState'
import { Waking } from '../../src/story/keep/waking'
import type { Ground, GroundAsk } from '../../src/story/land/ground/ground'
import { bakeGround } from '../../src/story/land/ground/bakeGround'
import { Lore } from '../../src/story/lore/lore'
import type { Scene } from '../../src/story/play/scene'
import { Wheel } from '../../src/story/map/wheel'
import { Universe } from '../../src/story/sky/universe'
import { Arrival } from '../../src/story/start/arrival'
import type { Found } from '../../src/story/start/cradle'
import { Link } from '../../src/story/start/link'
import { flownSystem } from './storyStar'
import type { SimClient } from '../../src/worker/client'
import type { FrameData } from '../../src/worker/protocol'
import { WorldTablesStore } from '../../src/worker/worldTables'

const DT = 1 / 60
const [W, H] = [720, 450]

/* A worker that never runs: what it was sent is kept, and the test answers for it. */
export class StillWorker {
  /* Only the newest of each kind: this module outlives the test files, and a worker holds what it was told by. */
  static all: StillWorker[] = []
  readonly sent: Record<string, unknown>[] = []
  closed = false
  private hear: (e: { data: unknown }) => void = () => undefined

  constructor(readonly url: URL) {
    StillWorker.all = [...StillWorker.all.filter((w) => String(w.url) !== String(url)), this]
  }

  static of(name: string): StillWorker {
    const found = StillWorker.all.filter((w) => String(w.url).includes(name)).at(-1)
    if (found === undefined) {
      throw new Error(`no worker ${name}`)
    }
    return found
  }

  addEventListener(kind: string, hear: (e: { data: unknown }) => void): void {
    this.hear = kind === 'message' ? hear : this.hear
  }

  postMessage(data: Record<string, unknown>): void {
    this.sent.push(data)
  }

  terminate(): void {
    this.closed = true
  }

  answer(data: unknown): void {
    this.hear({ data })
  }
}

/* A Journey listens to the page, and a test file holds its page to the end of the process: the answer lets go of all it was told. */
function forgetful(target: EventTarget): () => void {
  const heard: Parameters<EventTarget['addEventListener']>[] = []
  const add = target.addEventListener.bind(target)
  target.addEventListener = (...told: Parameters<EventTarget['addEventListener']>): void => {
    heard.push(told)
    add(...told)
  }
  return () => heard.splice(0).forEach((told) => target.removeEventListener(...told))
}

/* What of a browser Story asks for, until `leave` puts everything back. */
export function openPage() {
  const page = new EventTarget()
  const doc = Object.assign(new EventTarget(), { hidden: false, fonts: { load: () => new Promise<void>(() => undefined) } })
  const storage = memoryStorage()
  const forget = [forgetful(page), forgetful(doc)]
  const listen = page.addEventListener.bind(page)
  const stubs: Record<string, unknown> = {
    Worker: StillWorker, document: doc, addEventListener: listen,
    window: Object.assign(page, { localStorage: storage }), matchMedia: () => ({ matches: false, addEventListener: () => undefined }),
  }
  const were = Object.keys(stubs).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const)
  for (const [key, value] of Object.entries(stubs)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  StillWorker.all = []
  const leave = (): void => {
    forget.forEach((drop) => drop())
    StillWorker.all = []
    for (const [key, was] of were) {
      if (was === undefined) {
        Reflect.deleteProperty(globalThis, key)
      } else {
        Object.defineProperty(globalThis, key, was)
      }
    }
  }
  return { page, doc, storage, leave }
}

/* The simulation's side of the line: one frame that holds still, and what the page told it. */
export class StillClient {
  readonly told: (readonly unknown[])[] = []
  readonly events: SimEvent[] = []
  readonly worlds = new WorldTablesStore()
  onFrame: () => void = () => undefined
  onSave: (save: never) => void = () => undefined

  constructor(public latest: FrameData) {}

  /* The newest thing it was told of this kind. */
  last(what: string): readonly unknown[] | undefined {
    return this.told.filter((k) => k[0] === what).at(-1)?.slice(1)
  }

  drainEvents(): SimEvent[] {
    return this.events.splice(0)
  }

  drainFeed(): never[] {
    return []
  }

  setSpeed(...a: unknown[]): void { this.told.push(['speed', ...a]) }
  setPace(...a: unknown[]): void { this.told.push(['pace', ...a]) }
  setRest(...a: unknown[]): void { this.told.push(['rest', ...a]) }
  runTo(...a: unknown[]): void { this.told.push(['runTo', ...a]) }
  requestSave(): void { this.told.push(['save']) }
  setAutosave(...a: unknown[]): void { this.told.push(['autosave', ...a]) }
  command(...a: unknown[]): void { this.told.push(['command', ...a]) }
  watchWorld(...a: unknown[]): void { this.told.push(['watchWorld', ...a]) }
}

/* Her place beside the first world of a star, as a save would have it. */
export function storyAt(found: Found): StoryState {
  const needs = new Needs()
  const flight = new Flight(flownSystem(found), needs)
  flight.berth(flight.system.worlds[0], W, H)
  return { cradle: found.cradle, since: found.since, turn: null, flight: flight.state, needs: needs.state }
}

/* A whole Story on a page without a browser, woken at a kept place. It is stepped by hand, and paints only what goes on by its pictures: a waking, and the last one of an arrival, which ends it. */
export function wakeStory(frame: FrameData, seed: number, story: StoryState, storage = memoryStorage()) {
  const puts: StoredRecord[] = []
  const store: SaveStore = { put: async (r) => void puts.push(r), get: async () => undefined, delete: async () => undefined, clear: async () => undefined }
  const env: StartEnv = { store, mode: 'story', notice: null }
  const client = new StillClient(frame)
  const link = new Link(client as never as SimClient, seed)
  const screen = new Screen()
  screen.size(W, H, false)
  const canvas = new EventTarget()
  const input = new Input(canvas as never as HTMLElement, () => 1)
  const loop = { now: null as Scene | null, go(scene: Scene): void { loop.now = scene; scene.fit?.(screen) }, cut: (): void => undefined }
  const needs = new Needs()
  const lore = new Lore()
  const globes = new GlobeClient()
  const options = { count: 10000, gasFraction: 0.75, darkEnergy: 0 }
  const journey = new Journey({
    loop: loop as never, stage: { screen, cell: () => 1 } as never, input, wheel: new Wheel(canvas as never as HTMLElement), link, sky: new Universe(link.matter), globes, needs, lore, did: () => undefined,
    burst: {} as never, thrown: () => ({ x: W / 2, y: H / 2, size: 40, lean: 0 }), calm: false, universe: { seed, options: options as never, resumed: null }, env,
  })
  const step = (seconds: number): void => {
    for (let t = 0; t < seconds; t += DT) {
      link.step(DT)
      journey.step(DT)
      loop.now?.step(DT, t)
      if (loop.now instanceof Waking || (loop.now instanceof Arrival && loop.now.share >= 1)) {
        loop.now.paint(screen, t)
      }
    }
  }
  link.matter.take(frame, 0)
  loop.go(journey.waking({ savedAt: 1, page: { story } } as never as SaveRecord, () => undefined))
  return { client, link, loop, input, canvas, needs, lore, globes, journey, step, puts, storage }
}

/* The ground worker's work, done here for the newest ask. */
export function answerGround(): Ground {
  const worker = StillWorker.of('ground.worker')
  const ask = worker.sent.filter((k) => k.kind === 'ground').at(-1) as never as GroundAsk
  const ground = bakeGround(ask)
  worker.answer({ kind: 'ground', key: ask.key, ground })
  return ground
}
