import { FORE } from '../ground/ground.constants'
import type { Cell } from '../here'
import { LOW } from '../land.constants'
import type { LandScene, Phase } from '../landScene'
import { crossed } from '../settle'
import { OVER } from './edge.constants'
import { Dyes } from './dyes'
import { onward, stepFor, type Onward, type Sight } from './onward'

/* While he is in her the ground beside is made ready, and only as she flies low she goes over to it. */
const READIES: ReadonlySet<Phase> = new Set(['in', 'aboard', 'low'])

/* The ends of the ground that are near, the nearest first, each as if she flew there, and then the corner between two of them. */
function nearby({ col, row, halfCols, halfRows }: Sight, { w, h }: { w: number; h: number }): Cell[] {
  const ends = [{ far: col - halfCols, col: -1, row: 0 }, { far: w - halfCols - col, col: 1, row: 0 }, { far: row - halfRows, col: 0, row: -1 }, { far: h - halfRows - row, col: 0, row: 1 }]
  const near = ends.filter((k) => k.far < OVER.near).sort((a, b) => a.far - b.far).map((k) => ({ col: k.col * LOW.fast, row: k.row * LOW.fast }))
  const [side, end] = [near.find((k) => k.col !== 0), near.find((k) => k.row !== 0)]
  return side === undefined || end === undefined ? near : [...near, { col: side.col, row: end.row }]
}

/* She flies on over the end of the ground: the one beside it lies ready, and as all of the picture is on both she is on that one from then on. Nothing one sees moves. */
export class Crossing {
  private readonly dyes = new Dyes()

  constructor(private readonly scene: LandScene) {}

  step(dt: number): void {
    const { scene } = this
    const { here: { ground }, ship, phase, lands, near } = scene
    this.dyes.step(dt)
    if (ground === null || scene.way.q < 1 || !READIES.has(phase)) {
      return
    }
    const flies = phase === 'low' && ship.goal === null
    const { col, row } = scene.camera.middle(ground, near)
    const whole = near.halfAt(near.whole)
    const { x, y } = flies ? near.half : whole
    const sight = { col, row, halfCols: Math.max(x, LOW.rim.x) + OVER.rim, halfRows: Math.max(y, LOW.rim.top) + OVER.rim }
    const v = { col: ship.vx, row: ship.vy * FORE }
    const stands = !flies || Math.hypot(ship.vx, ship.vy) < OVER.slowest * 2
    const known = { steads: lands.steads, lost: lands.pieces.lost, lots: lands.pieces.lots }
    const beyond = (way: Cell): Onward | null => onward(ground.spot, sight, way, stepFor(whole), known)
    const isReady = (to: Onward | null): boolean => to === null || to.s > OVER.ahead || lands.ready(to.spot)
    const next = stands ? null : beyond(v)
    const isMade = isReady(next)
    if (next === null || !isMade || next.s > 0) {
      /* When the one she flies to is ready, those she may turn to: a turn is quicker than a ground is made. */
      if (isMade) {
        nearby(sight, ground).every((k) => isReady(beyond(k)))
      }
      return
    }
    const by = lands.cross(next.spot)
    const on = lands.now
    if (on !== null) {
      this.dyes.carry(ground, on)
      crossed(scene, on, by, { col, row })
    }
  }
}
