import { smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import type { Works } from '../../hands/works'
import { paintPointer } from '../../paint/pointer'
import { newWear, readWear } from '../../paint/shipWear'
import type { Glass } from '../../scan/glass'
import type { Aboard } from '../aboard/aboard'
import type { Afoot } from '../afoot'
import type { Descent } from '../craft/descent'
import type { Puffs } from '../craft/puffs'
import type { Shuttle } from '../craft/shuttle'
import { FORE } from '../ground/ground.constants'
import type { Ground } from '../ground/ground'
import type { Cell, Here } from '../here'
import { ALOFT, FACE, LADDER, SHIP } from '../land.constants'
import type { Lands } from '../lands'
import type { Phase } from '../landScene'
import type { Fall, LandPorts, News } from '../ports'
import type { Spread } from '../spread'
import { paintDark } from './dark'
import { paintFeet, paintWay } from './hints'
import { KeptGround } from './keptGround'
import type { Stand } from './ship/hull'
import { footSpots, paintLander } from './ship/lander'
import { paintHeat, paintLift, paintShade } from './ship/lift'
import { standOf } from './ship/standOf'
import { paintClouds, type Rim } from './sky/clouds'
import { paintStarless } from './sky/starless'
import type { Tracks } from './tracks'
import { underLight } from './underLight'

/* What of a landing is painted. */
export interface Seen {
  readonly phase: Phase
  readonly t: number
  readonly wait: number
  readonly dark: number
  readonly starless: { readonly x: number }
  readonly here: Here
  readonly ship: Shuttle
  readonly way: Descent
  readonly board: Aboard
  readonly lands: Lands
  readonly spread: Spread
  readonly news: News
  readonly puffs: Puffs
  readonly tracks: Tracks
  readonly works: Works
  readonly glass: Glass
  readonly afoot: Afoot
  readonly ports: LandPorts
  onShip(x: number, y: number): boolean
  even(at: Cell): Cell
}

/* A landing as it is seen: the ground, what stands on it, and she. */
export class Picture {
  private readonly kept = new KeptGround()
  private readonly wear = newWear()

  constructor(private readonly scene: Seen) {}

  paint(p: Screen, fall: Fall, nowS: number): void {
    const { here, way, board, lands, spread, news, t } = this.scene
    const life = spread.shown(news)
    const { q } = way
    const g = here.ground
    const show = g === null ? 0 : smooth(0.46, 0.6, q)
    let rim: Rim = { x: 0, y: 0, r: Infinity }
    if (show < 1) {
      rim = way.paint(p, here, fall, this.scene.ports.face(FACE.r, nowS), this.scene.ports.behind, nowS)
    }
    if (g !== null && show > 0) {
      const { was } = lands
      const slow = q < 1 ? ALOFT : 1
      if (was !== null && board.dream.share < 1) {
        this.kept.paint(p, was, here.view, t, life, show, slow)
      }
      if (board.dream.share < 1) {
        this.kept.paint(p, g, here.view, t, life, was === null ? show : Math.min(show, lands.show), slow)
      }
      board.dream.paint(p, here.view)
    }
    const stand = standOf(this.scene, fall)
    paintClouds(p, here, q, { x: stand.x, y: stand.y - stand.z }, rim, g?.dry ?? true, g?.dust ?? fall.air)
    readWear(this.wear, this.scene.ports.needs)
    if (g !== null && q > 0.62) {
      this.stood(p, g, stand)
    } else {
      this.craft(p, stand)
    }
    const cold = this.scene.starless.x * show
    if (cold > 0.01) {
      paintStarless(p, cold)
    }
    board.window(p, { ...stand, home: stand.home * (1 + cold * 0.7) })
    this.over(p)
  }

  private craft(p: Screen, stand: Stand): void {
    const { ship, here, way, t } = this.scene
    if (stand.heat > 0.05) {
      paintHeat(p, stand, t)
    }
    paintLift(p, stand, ship.power.x * smooth(0.5, 0.8, way.q), t, here.wet(ship.col, ship.row) > 0)
    paintLander(p, stand, this.wear, t)
  }

  /* What stands on the ground in the light of the hour, her shadow before it and her own small light after it. */
  private stood(p: Screen, g: Ground, stand: Stand): void {
    const { ship, way, board } = this.scene
    const { dream } = board
    paintShade(p, stand, Math.max(ship.z.x, dream.share * SHIP.shade) + (way.q < 1 ? stand.z - SHIP.leg : 0), dream.sun ?? g.sun, smooth(0.62, 0.78, way.q))
    underLight(p, dream.tint, () => this.standing(p, g, stand))
  }

  /* All that stands on the ground, from the furthest row to the nearest. */
  private standing(p: Screen, g: Ground, stand: Stand): void {
    const { here, ship, puffs, way, phase, wait, tracks, works, afoot, glass } = this.scene
    if (way.q >= 1) {
      tracks.paint(p, here)
    }
    const out = phase === 'foot' || (phase === 'in' && wait < LADDER.seen)
    const things = [{ row: ship.row, paint: () => this.craft(p, stand) }, ...works.standing(p, g), ...(out ? afoot.things(p, () => this.borne(p)) : [])].sort((a, b) => a.row - b.row)
    let from = -Infinity
    for (const k of things) {
      puffs.paint(p, (c) => here.x(c), (r) => here.flat(r), from, k.row)
      k.paint()
      from = k.row
    }
    puffs.paint(p, (c) => here.x(c), (r) => here.flat(r), from, Infinity)
    works.over(p, phase === 'foot')
    glass.over(p)
  }

  private borne(p: Screen): void {
    this.scene.works.borne(p)
    this.scene.glass.borne(p)
  }

  /* Last of all the dark of the doorway and the pointer. */
  private over(p: Screen): void {
    const { here, ship, way, board, ports, phase, dark } = this.scene
    const night = Math.max(dark, way.dusk)
    if (night > 0) {
      paintDark(p, night)
    }
    board.over(p, ports, { x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x }, phase === 'aboard')
    if (ports.input.seen) {
      this.pointer(p, ports.input)
    }
  }

  private pointer(p: Screen, { mx, my, held }: Input): void {
    const { here, ship, way, phase, t } = this.scene
    const low = phase === 'low'
    if (way.q >= 1 && (low || phase === 'foot') && this.scene.onShip(mx, my)) {
      paintWay(p, here.x(ship.col), here.y(ship.row, ship.col) - ship.z.x - 45, low ? 1 : -1, t)
    } else if (way.q >= 1 && low) {
      const at = this.scene.even(here.under(mx, my))
      paintFeet(p, footSpots(ship.heading, SHIP.len).map((f) => ({ x: here.x(at.col + f.x), y: here.y(at.row + f.y * FORE, at.col + f.x) })))
    }
    paintPointer(p, mx, my, held)
  }
}
