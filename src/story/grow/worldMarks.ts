import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Flight } from '../flight/flight'
import type { GlobeClient } from '../globes/globeClient'
import { hangNow } from '../glint/onWorld'
import type { Finds } from '../hands/finds'
import { rowsAt } from '../hints/keycap'
import { placeOf } from '../land/spot'
import type { World } from '../system/storySystem'
import { BACK, DISC, DISH, MARKS } from './grow.constants'
import type { Place } from './places'

const ROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

function dish(p: Screen, x: number, y: number, r: number, c: RGB, a: number): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j)
      if (d <= r + 0.3) {
        p.ink(x + i, y + j, d > r - 0.7 ? c : BACK, a * (d > r - 0.7 ? 0.8 : DISH.a))
      }
    }
  }
}

/* With her eye she shows on the disc of a world she has read where water, iron and gleaming things lie. */
export class WorldMarks {
  /* How far the marks of a world have come, by its number. */
  private readonly shown = new Map<number, number>()

  constructor(private readonly flight: Flight, private readonly globes: GlobeClient, private readonly finds: Finds, private readonly since: number) {}

  private seen(w: World): boolean {
    const { lens, system } = this.flight
    const r = w.r * lens.z
    return r >= DISC.gleam && lens.sees(w.x, w.y, w.r) && this.finds.scanned(system.facts.planets[w.planet].slot, w.moon)
  }

  step(dt: number): void {
    const { needs, system } = this.flight
    if (!needs.grown.has('eye')) {
      return
    }
    for (const w of system.worlds) {
      this.shown.set(w.id, this.seen(w) ? Math.min(1, (this.shown.get(w.id) ?? 0) + dt / DISC.comes) : 0)
    }
  }

  paint(p: Screen): void {
    const { flight, shown } = this
    const { worlds } = flight.system
    for (const [id, a] of shown) {
      if (a > 0) {
        this.world(p, worlds[id], a)
      }
    }
  }

  /* What its globe tells, and the cleft, which is one of the story's own and lies on one world only: the hoops before it, and once he has them the lump. */
  private places(w: World): readonly Place[] {
    const { flight, finds, globes } = this
    const all = globes.placesOn(w.id)
    if (flight.needs.grown.owns('gleam')) {
      return all
    }
    const cell = finds.cleftOn(flight.system.facts.planets[w.planet].slot, w.moon)?.spot ?? -1
    return cell < 0 ? all : [...all, { kind: finds.lore.grown.springs === true ? 'gleam' : 'hoops', cell }]
  }

  private world(p: Screen, w: World, a: number): void {
    const { flight, globes, since } = this
    const { lens } = flight
    const r = w.r * lens.z
    const hang = hangNow({ flight, globes, since }, w)
    this.places(w).forEach(({ kind, cell }, k, all) => {
      const at = placeOf(hang, cell)
      const cleft = kind === 'gleam' || kind === 'hoops'
      const near = cleft ? 1 : Math.min(1, Math.max(0, r - DISC.least + 1))
      const show = Math.min(1, Math.max(0, a * (all.length + 2) - k)) * near * DISC.a
      if (!at.front || Math.hypot(at.x, at.y) > DISC.rim || show <= 0) {
        return
      }
      const { rows, c } = MARKS[kind]
      const [mx, my] = [Math.round(lens.x(w.x) + at.x * r), Math.round(lens.y(w.y) + at.y * r)]
      const x = mx - Math.floor(rows[0].length / 2)
      const y = my - Math.floor(rows.length / 2)
      if (r > DISH.from || cleft) {
        dish(p, mx, my, r > DISH.from ? DISH.r : DISH.small, c, show)
      }
      for (const [i, j] of ROUND) {
        rowsAt(p, rows, x + i, y + j, BACK, 0.6 * show)
      }
      rowsAt(p, rows, x, y, c, show)
    })
  }
}
