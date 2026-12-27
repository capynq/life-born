import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { FRAME, MIDDLE } from '../src/story/land/ground/ground.constants'
import type { Fall } from '../src/story/land/ports'
import { FALL as OVER, landing, withWorker } from './helpers/storyGround'
import { plainSheet } from './helpers/roundOf'
import { standInPage } from './helpers/storyRig'

/* Space, the world as it is seen from there, and a cell nobody has painted: none of them may be seen beside the ground. */
const SPACE = 0xff00ff00
const WORLD = 0xffff00ff
const NOTHING = 0xff0000ff

/* The windows in cells: 1440 by 900, 2560 by 1440, 3440 by 1440, the widest there is, and one much higher than wide. */
const WINDOWS = [[720, 450], [854, 480], [1147, 480], [1200, 338], [500, 480]] as const

/* From here on the ground is seen, and from there on well enough to tell it from the world behind it. */
const SEEN = 0.462
const CLEAR = 0.5

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

type Landed = ReturnType<typeof landing>

function grounded(worker: Parameters<typeof landing>[0]): Landed {
  const l = landing(worker)
  const sheet = plainSheet(300)
  Object.assign(l.scene.ports, { calm: false, dash: { step: () => undefined, paint: () => undefined, narrow: { paint: () => undefined }, chart: { paint: () => undefined } }, face: () => sheet, behind: (s: Screen) => void s.px32.fill(SPACE) })
  Object.assign(l.scene.way, { calm: false })
  l.go(20, () => l.scene.here.ground !== null)
  expect(l.scene.here.ground).not.toBeNull()
  return l
}

function sheetOf(w: number, h: number): Screen {
  const s = new Screen()
  s.size(w, h, false)
  return s
}

const count = (s: Screen, ink: number): number => s.px32.reduce((n, c) => n + (c === ink ? 1 : 0), 0)

/* A fall to a place of the disc, `(u, v)` of its middle, by a ship that hangs over the middle, over the place itself, or beside the world. */
function fallTo(w: number, h: number, r: number, u: number, v: number, hangs: number): Fall {
  const ship = { ...OVER.ship, x: w / 2, y: h / 2 }
  return { ...OVER, u, v, ship, world: { x: ship.x - u * r * hangs, y: ship.y - v * r * hangs, r } }
}

/* What is wrong with the picture at `q`: null when nothing is. */
function wrongAt({ scene }: Landed, s: Screen, fall: Fall, q: number): string | null {
  const { way } = scene
  Object.assign(scene, { fall })
  way.q = q
  way.look(scene.here, scene.ship, fall, s.w, s.h, scene.phase === 'down')
  s.px32.fill(NOTHING)
  scene.paint(s, 0)
  const seen = { nothing: count(s, NOTHING), space: q > SEEN ? count(s, SPACE) : 0, world: q > CLEAR ? count(s, WORLD) : 0 }
  return seen.nothing + seen.space + seen.world === 0 ? null : JSON.stringify({ q, ...seen, w: s.w, u: fall.u, v: fall.v, r: fall.world.r })
}

const AROUND = Array.from({ length: 8 }, (_, k) => (k / 8) * Math.PI * 2 + 0.2)
const WAY = Array.from({ length: 28 }, (_, k) => 0.44 + (k / 28) * 0.56)

describe('the ground on her way through the air', () => {
  test('never stands beside space, wherever on the disc she comes down', () => {
    withWorker((worker) => {
      const l = grounded(worker)
      const wrong: string[] = []
      for (const [w, h] of WINDOWS) {
        const s = sheetOf(w, h)
        for (const [k, a] of AROUND.entries()) {
          const far = [0.97, 0.9, 0.6][k % 3]
          const fall = fallTo(w, h, [40, 90, 210, 420][(k >> 1) % 4], Math.cos(a) * far, Math.sin(a) * far, [0, 1, 1.5][k % 3])
          l.scene.ship.reset(0)
          Object.assign(l.scene.ship, MIDDLE)
          l.scene.phase = 'down'
          l.scene.way.begin(fall, { u: fall.u, v: fall.v })
          wrong.push(...WAY.flatMap((q) => wrongAt(l, s, fall, q) ?? []))
        }
      }
      expect(wrong.slice(0, 5)).toEqual([])
    })
  }, 120000)

  test('shows no edge of its own when she leaves it near one', () => {
    withWorker((worker) => {
      const l = grounded(worker)
      const wrong: string[] = []
      for (const [w, h] of WINDOWS) {
        const s = sheetOf(w, h)
        for (const [col, row] of [[60, 90], [FRAME.w - 60, 90], [60, FRAME.h - 70], [FRAME.w - 60, FRAME.h - 70], [300, 350]]) {
          const fall = fallTo(w, h, 90, 0.93, 0.2, 1)
          Object.assign(l.scene.ship, { col, row })
          Object.assign(l.scene.here.view, { cx: Math.max(w / 2, Math.min(FRAME.w - w / 2, col)), cy: Math.max(h / 2, Math.min(FRAME.h - h / 2, row)), sx: w / 2, sy: h / 2, z: 1 })
          l.scene.phase = 'up'
          l.scene.way.begin(fall, { u: fall.u, v: fall.v })
          l.scene.way.lift(l.scene.here, l.scene.ship)
          wrong.push(...WAY.flatMap((q) => wrongAt(l, s, fall, q) ?? []))
        }
      }
      expect(wrong.slice(0, 5)).toEqual([])
    })
  }, 120000)
})
