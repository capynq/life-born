import type { Gear } from '../../src/story/gear/gear'
import type { RigPrep } from '../../src/render/closeBodyRig'
import { Input } from '../../src/story/flight/input'
import { Needs } from '../../src/story/flight/needs'
import { QUIET } from '../../src/story/land/aboard/steer/night'
import { Finds, noFinds } from '../../src/story/hands/finds'
import { bakeGround } from '../../src/story/land/ground/bakeGround'
import type { DeskAsk, GroundAsk } from '../../src/story/land/ground/ground'
import { LandScene } from '../../src/story/land/landScene'
import type { Fall, LandPorts, News } from '../../src/story/land/ports'
import { MAP } from '../../src/story/land/spot'
import type { People, Village } from '../../src/story/village/village'
import { samplePlanet } from '../../src/surface'
import { LAND_RUNG } from '../../src/surface/lifeGate'
import { NEUTRAL_LOOK } from '../../src/surface/look'
import { MODE } from '../../src/systems/world/config'

const CELLS = MAP.cols * MAP.rows

export const greenPrep: RigPrep = { planet: samplePlanet('temperate', 4242), cls: 'temperate', starSeed: 4242, seedIndex: 1, tempK: 288, look: { ...NEUTRAL_LOOK, life: LAND_RUNG } }
export const farming = (cell: number, over: Partial<Village> = {}): Village => ({ id: 3, cell, size: 0.03, era: 1, purpose: 1, ...over })
export const peopleWith = (villages: readonly Village[], ruins: readonly Village[] = []): People => ({
  seed: 4242, hue: 12, lean: 0, villages, ruins,
  land: { mode: MODE.surface, habList: Array.from({ length: CELLS }, (_, k) => k), temp: new Float64Array(CELLS).fill(0.55), area: new Float64Array(CELLS), hab: new Uint8Array(CELLS).fill(1), habCells: new Int32Array(0) },
})

/* The worker that makes grounds, on the page's own thread: `asked` is what waits, and `answer` makes all of it. The ages of a sleep are never made. */
export class SlowWorker {
  /* Only the newest: a worker holds its whole ground, and this module outlives the test files. */
  static last: SlowWorker
  readonly asked: DeskAsk[] = []
  readonly grounds: GroundAsk[] = []
  private hear: (e: { data: unknown }) => void = () => undefined

  constructor() {
    SlowWorker.last = this
  }

  addEventListener(what: string, hear: (e: { data: unknown }) => void): void {
    if (what === 'message') {
      this.hear = hear
    }
  }

  postMessage(ask: DeskAsk): void {
    this.asked.push(ask)
    if (ask.kind === 'ground') {
      this.grounds.push(ask)
    }
  }

  /* `most`: only so many, the oldest first. */
  answer(most = Infinity): void {
    for (const ask of this.asked.splice(0, most)) {
      if (ask.kind !== 'ages') {
        this.hear({ data: { kind: ask.kind, key: ask.key, ground: bakeGround(ask) } })
      }
    }
  }

  /* Nothing that is asked for can be made. */
  fail(): void {
    for (const { kind, key } of this.asked.splice(0)) {
      this.hear({ data: { kind: 'lost', of: kind, key } })
    }
  }

  terminate(): void {
    this.asked.length = 0
  }
}

/* Runs `what` with grounds made on this thread, and gives it the worker of the last scene. */
export function withWorker<T>(what: (worker: () => SlowWorker) => T): T {
  const was = globalThis.Worker
  Object.assign(globalThis, { Worker: SlowWorker })
  try {
    return what(() => SlowWorker.last)
  } finally {
    Object.assign(globalThis, { Worker: was })
  }
}

export const quietNews = (over: Partial<News> = {}): News => ({ year: 100, turn: null, turns: [], prep: greenPrep, mode: 1, rung: LAND_RUNG, peopled: false, lived: false, people: null, acts: [], star: 'burns', arrived: false, night: QUIET, sun: [255, 240, 200], ...over })

export const FALL: Fall = {
  prep: greenPrep, sysId: 5, slot: 2, moon: -1, u: 0.1, v: -0.05, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, air: [120, 160, 220], glow: 0.32, slide: { x: 0, y: 0 },
  ship: { x: 360, y: 200, heading: 0, len: 16 }, world: { x: 360, y: 225, r: 90 },
}

const step = 1 / 30

/* A landing as the page runs it, without a picture: `news` is what the sim says from now on. */
export function landing(worker: () => SlowWorker, first: News = quietNews(), fall: Fall = FALL, gear?: Gear) {
  const input: Input = Object.assign(Object.create(Input.prototype), { mx: 0, my: 0, held: false, aim: false, clicked: false, seen: true, byMouse: true, fresh: new Set<string>(), keys: new Set<string>() })
  const says = { news: first, ran: [] as (number | null)[] }
  const ports = { input, gear, needs: new Needs(), dash: { step: () => undefined }, finds: new Finds(noFinds(null)), calm: true, face: () => null, behind: () => undefined, before: () => undefined, pane: () => undefined, sow: () => undefined, runTo: (year: number | null) => void says.ran.push(year), news: () => says.news, done: () => undefined, oldWorld: () => null } as unknown as LandPorts
  const scene = new LandScene(ports)
  scene.begin(fall)
  const desk = worker()
  const go = (seconds: number, until: () => boolean = () => false): void => {
    for (let t = 0; t < seconds && !until(); t += step) {
      desk.answer()
      scene.step(step)
    }
  }
  const click = (x: number, y: number): void => {
    Object.assign(input, { mx: x, my: y, clicked: true })
    scene.step(step)
    Object.assign(input, { mx: -999, my: -999 })
  }
  return { scene, desk, says, go, click, input }
}
