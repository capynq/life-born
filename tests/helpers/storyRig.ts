import type { FrameData } from '../../src/worker/protocol'
import type { SimHost } from '../../src/worker/simHost'
import { WorldTablesStore } from '../../src/worker/worldTables'
import { Screen } from '../../src/story/base/screen'
import { Needs } from '../../src/story/flight/needs'
import { Journey, type JourneyPorts } from '../../src/story/journey'
import type { Act } from '../../src/story/hints/cue'
import type { StoryState } from '../../src/story/keep/storyState'
import { Lore } from '../../src/story/lore/lore'
import type { Loop } from '../../src/story/play/loop'
import type { Scene } from '../../src/story/play/scene'
import { Universe } from '../../src/story/sky/universe'
import { Link } from '../../src/story/start/link'
import type { Found } from '../../src/story/start/cradle'
import { firstStar, openAge600 } from './storyStar'

const CANVAS = {
  fillText: () => undefined, fillRect: () => undefined, clearRect: () => undefined, measureText: () => ({ width: 5 }),
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
}

/* What the journey asks of a page, and nothing of it left behind: the suite runs in one process. */
export function standInPage(): () => void {
  const stored = new Map<string, string>()
  const put: Record<string, unknown> = {
    window: {
      addEventListener: () => undefined, matchMedia: () => ({ matches: false, addEventListener: () => undefined }),
      localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) },
    },
    document: { addEventListener: () => undefined, hidden: false, fonts: { load: () => Promise.resolve([]) }, createElement: () => ({ getContext: () => CANVAS }) },
    ImageData: class { constructor(readonly data: unknown, readonly width: number, readonly height: number) {} },
    Worker: class { onmessage = null; postMessage(): void {} addEventListener(): void {} terminate(): void {} },
  }
  const was = Object.keys(put).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
  for (const [name, value] of Object.entries(put)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  }
  return () => {
    for (const [name, before] of was) {
      Reflect.deleteProperty(globalThis, name)
      if (before !== undefined) {
        Object.defineProperty(globalThis, name, before)
      }
    }
  }
}

export interface Rig {
  host: SimHost
  journey: Journey
  link: Link
  needs: Needs
  screen: Screen
  found: Found
  loop: { now: Scene | null }
  /* What the page keeps between two visits. */
  stored: Storage
  /* The acts the hints were told of. */
  done: Act[]
  input: { mx: number; my: number; held: boolean; seen: boolean }
  keys: Set<string>
  press(code: string): void
  wheel(turns: number): void
  /* The next frame is this one instead of the simulation's. */
  show(change: ((frame: FrameData) => FrameData) | null): void
  tick(dt?: number): void
  /* How often a save was asked for. */
  saves(): number
  /* Until it is so; false when it never was in so many frames. */
  until(so: () => boolean, frames?: number): boolean
}

/* The real journey over the real simulation, with hands of the test's own and no page. `calm`: for eyes that want less motion; `pictures`: what the globes' worker gives, which else is nothing; `from`: another universe, and the star he comes to there. */
export function storyRig(calm = false, pictures: object = {}, from: { host: SimHost; frame: FrameData; seed: number; found?: Found } = openAge600()): Rig {
  const { host, frame, seed } = from
  const found = from.found ?? firstStar(frame, seed)
  let latest = frame
  let change: ((frame: FrameData) => FrameData) | null = null
  const send = (message: object): void => void host.handle(message as Parameters<SimHost['handle']>[0])
  const worlds = new WorldTablesStore()
  const client = {
    worlds,
    get latest() { return latest },
    onFrame: null as (() => void) | null, onSave: null,
    drainEvents: () => [], drainFeed: () => undefined,
    setSpeed: (speed: number) => send({ type: 'speed', speed }),
    setPace: () => undefined, setRest: (on: boolean) => send({ type: 'rest', on }),
    runTo: (year: number | null) => send({ type: 'runTo', year }),
    watchWorld: (world: { sysId: number; slot: number } | null) => send({ type: 'watchWorld', world }),
    setAutosave: () => undefined, requestSave: () => { saves++ }, command: () => undefined,
  }
  const link = new Link(client as never, seed)
  const screen = new Screen()
  screen.size(720, 450)
  const loop = { now: null as Scene | null, go(scene: Scene) { this.now = scene; scene.fit?.(screen) }, cut: () => undefined }
  const fresh = new Set<string>()
  const keys = new Set<string>()
  const input = {
    mx: 0, my: 0, px: 0, py: 0, seen: false, held: false, aim: false, clicked: false, see: () => undefined,
    down: (a: string, b = a) => (keys.has(a) || keys.has(b) ? 1 : 0), took: (code: string) => fresh.delete(code),
    click() { const was = this.clicked; this.clicked = false; return was }, forget: () => fresh.clear(), letGo: () => fresh.clear(), mouse: true,
    tap() { const was = this.clicked; this.clicked = false; return was },
  }
  let turned = 0
  let saves = 0
  const wheel = { take: () => { const t = turned; turned = 0; return t } }
  const globes = { open: () => undefined, renew: () => undefined, turnOf: () => 0, bedsOn: () => [], placesOn: () => [], world: () => null, sun: () => null, sort: () => undefined, ...pictures }
  const needs = new Needs()
  const ports = {
    loop: loop as unknown as Loop, stage: { screen, cell: 2 }, input, wheel, link, sky: new Universe(link.matter), globes, needs, lore: new Lore(), did: (act: Act) => void rig.done.push(act), burst: { paint: () => undefined }, calm,
    universe: { seed, options: { count: 10000, gasFraction: 0.75, darkEnergy: 0 }, resumed: null }, env: { store: null },
  }
  const journey = new Journey(ports as unknown as JourneyPorts)
  const rig: Rig = {
    host, journey, link, needs, screen, found, loop, stored: window.localStorage, done: [], input, keys,
    press: (code) => void fresh.add(code),
    wheel: (turns) => { turned += turns },
    saves: () => saves,
    show: (how) => { change = how },
    tick(dt = 1 / 60) {
      host.advance(16)
      const next = host.snapshot(0).frame
      latest = change === null ? next : change(next)
      worlds.take(latest)
      client.onFrame?.()
      link.step(dt)
      journey.step(dt)
      loop.now?.step(dt, 0)
      /* As in the page: a press nothing took in its step is gone. */
      fresh.clear()
      loop.now?.paint(screen, 0)
    },
    until(so, frames = 900) {
      for (let k = 0; k < frames && !so(); k++) {
        rig.tick()
      }
      return so()
    },
  }
  link.watching = true
  client.onFrame?.()
  link.step(0.02)
  return rig
}

/* A Story kept at the first star, in open space. */
export function keptAt(rig: Rig, more: Partial<StoryState> = {}): StoryState {
  const { cradle, since } = rig.found
  return { cradle, since, turn: null, flight: { t: 0, by: null, x: 4000, y: 0, vx: 0, vy: 0, heading: 0.7 }, needs: new Needs().state, grown: { jump: true }, chart: [], ...more }
}
