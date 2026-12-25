import type { RigPrep } from '../../src/render/closeBodyRig'
import type { PlanetClass } from '../../src/systems/types'
import { bakeGround } from '../../src/story/land/ground/bakeGround'
import { FORE } from '../../src/story/land/ground/ground.constants'
import type { Ground } from '../../src/story/land/ground/ground'
import type { Cell } from '../../src/story/land/here'
import type { YonderAsk } from '../../src/story/yonder/yonder'
import { samplePlanet } from '../../src/surface'
import { NEUTRAL_LOOK } from '../../src/surface/look'
import { afootOn } from './storyAfoot'

export const prepOf = (cls: PlanetClass, seed: number): RigPrep => ({ planet: samplePlanet(cls, seed), cls, starSeed: seed, seedIndex: 1, tempK: 290, look: { ...NEUTRAL_LOOK } })

export const groundOf = (cls: PlanetClass, seed: number, cell: number, yonder?: YonderAsk): Ground => bakeGround({ prep: prepOf(cls, seed), cell, find: yonder === undefined, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, ...(yonder === undefined ? {} : { yonder }) })

type Afoot = ReturnType<typeof afootOn>

export const farOf = (a: Cell, b: Cell): number => Math.hypot(a.col - b.col, (a.row - b.row) / FORE)

/* He is taken by the mouse, pulled toward a place and let go; then it is waited until he stands again. */
export function pull(s: Afoot, to: Cell): void {
  const { input, pilot, here } = s
  const screen = (at: Cell): { x: number; y: number } => ({ x: here.x(at.col), y: here.y(at.row, at.col) })
  s.run(0.3)
  const on = screen(pilot)
  Object.assign(input, { mx: on.x, my: on.y - 8, held: true })
  s.step({ click: { x: on.x, y: on.y - 8 } })
  const aim = screen(to)
  Object.assign(input, { mx: aim.x, my: aim.y })
  s.run(0.15)
  input.held = false
  s.step()
  s.run(3.5)
}
