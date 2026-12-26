import type { Cell, Here } from '../../land/here'
import { FORE } from '../../land/ground/ground.constants'
import type { Spot } from '../folk/errands'
import type { Person, Stop } from '../folk/person'
import { inHomes, inHut } from '../homes'
import { apart, offBy } from '../lay/lie'
import { onPlot } from '../lay/plot'
import type { Plot } from '../village'
import { FORGE } from '../village.constants'
import { greened } from './greening'
import { WORK } from './roles.constants'
import type { Sparks } from './sparks'

/* A plant one of them has set, and how many seconds ago. */
export interface Plant extends Cell {
  since: number
  n: number
}

/* Ground that gets water: how far it has turned green by now. */
interface Watered extends Cell {
  plot: Plot | null
  r: number
}

/* What those with a craft do all day, and what comes of it at once: iron on the neighbours' tools, green fields, flowers. */
export class Crafts {
  /* Where each smith works. */
  readonly anvils = new Map<number, Cell>()
  readonly plants: Plant[] = []
  private pilot: Cell | null = null
  private readonly wets: Watered[] = []
  private readonly blows = new Map<number, number>()

  constructor(private readonly place: Spot, private readonly here: Here, private readonly sparks: Sparks) {}

  /* All that was made today is part of what the days have made of the place. */
  clear(): void {
    this.anvils.clear()
    this.plants.length = 0
    this.wets.length = 0
  }

  /* One who gave his thing back has no use for an anvil. */
  gone({ id }: Person): void {
    this.anvils.delete(id)
  }

  step(dt: number, pilot: Cell | null): void {
    this.pilot = pilot
    for (const k of this.plants) {
      k.since += dt
    }
    /* From the last on: what is wet enough goes from the list. */
    for (let n = this.wets.length - 1; n >= 0; n--) {
      this.wet(n, dt)
    }
    for (const who of this.place.folk) {
      if (who.role !== null && !who.hidden && who.fallen === 0) {
        this.sound(who, dt)
      }
    }
  }

  private wet(n: number, dt: number): void {
    const k = this.wets[n]
    const g = this.here.ground
    const r = Math.min(WORK.pour.r, k.r + WORK.pour.wets * dt)
    if (g !== null && Math.floor(r) > Math.floor(k.r)) {
      greened(g, this.place.hamlet, { at: k, plot: k.plot }, Math.floor(k.r), Math.floor(r))
    }
    k.r = r
    if (r >= WORK.pour.r) {
      this.wets.splice(n, 1)
    }
  }

  /* Sparks at each blow, drops while he pours. */
  private sound(who: Person, dt: number): void {
    const way = who.left ? -1 : 1
    if (who.does === 'strike') {
      const blow = Math.floor(who.since / WORK.strike.beat - WORK.strike.falls)
      const at = this.anvils.get(who.id)
      if (blow >= 0 && blow !== this.blows.get(who.id) && at !== undefined) {
        this.sparks.fly('strike', 'smith', at, 6)
      }
      this.blows.set(who.id, blow)
    } else if (who.does === 'pour' && Math.floor((who.since + dt) * 12) > Math.floor(who.since * 12)) {
      this.sparks.fly('pour', 'carrier', offBy(who, way * 8, 1), 6)
    }
  }

  /* What one does next for his craft; nothing when he has none, or has done enough. `first`: he has only just come to it. */
  todo(who: Person, first = false): Stop[] | null {
    if (who.role === null || (!first && who.draws.next() > WORK.often)) {
      return null
    }
    return who.role === 'smith' ? this.smiths(who) : who.role === 'carrier' ? this.waters(who, first) : this.plantsOut(who, first)
  }

  /* Free dry ground near to a place, off the fields: best in full view with no house on the way there. */
  private free(from: Cell, near: number, r: number, turn: number): Cell | null {
    const { here, place: { hamlet } } = this
    const open = (at: Cell): boolean => !hamlet.huts.some((k) => WORK.behind.some((d) => inHut(k, offBy(at, 0, d), WORK.clear))) && [0.25, 0.5, 0.75].every((f) => !inHomes([hamlet], { col: from.col + (at.col - from.col) * f, row: from.row + (at.row - from.row) * f }))
    let hid: Cell | null = null
    const good = (at: Cell): boolean => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => {
      const k = offBy(at, a, b)
      return here.at(k.col, k.row) >= 0 && here.wet(k.col, k.row) === 0 && !inHomes([hamlet], k)
    }) && [...this.anvils.values(), ...this.plants].every((k) => apart(k, at) > r) && apart(hamlet.hearth, at) > r + WORK.fire && (this.pilot === null || apart(this.pilot, at) > r + WORK.room)
    for (let far = near; far < near + 70; far += 7) {
      for (let k = 0; k < 10; k++) {
        const a = turn + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.63
        const at = offBy(from, Math.cos(a) * far, Math.sin(a) * far)
        if (good(at)) {
          hid ??= { col: Math.round(at.col), row: Math.round(at.row) }
          if (open(at)) {
            return { col: Math.round(at.col), row: Math.round(at.row) }
          }
        }
      }
    }
    return hid
  }

  /* Before the workshop; as long as there is none, or it is another's, where he stands. */
  private anvilOf(who: Person): Cell | null {
    const forge = this.place.hamlet.keepsakes?.forge ?? null
    const known = this.anvils.get(who.id)
    const taken = forge !== null && [...this.anvils.values()].some((k) => apart(k, forge) < FORGE.r * 2)
    const at = known ?? (forge !== null && !taken ? { col: forge.col - 3, row: forge.row + (FORGE.hd + FORGE.before) * FORE } : this.free(who, WORK.strike.off, WORK.strike.ring, WORK.before))
    if (at !== null) {
      this.anvils.set(who.id, at)
    }
    return at
  }

  /* A round of blows, and one of the others brings his tool for it. */
  private smiths(who: Person): Stop[] | null {
    const at = this.anvilOf(who)
    if (at === null) {
      return null
    }
    const { strike } = WORK
    const side = who.col > at.col ? 1 : -1
    const next = this.place.folk.filter((k) => k.role === null && !k.bright && !k.looks.child && !k.hidden && !k.called && k.bears === null && apart(k, at) < WORK.near).sort((a, b) => apart(a, at) - apart(b, at)).at(0)
    if (next !== undefined) {
      next.called = true
      next.load = 'hoe'
      next.set([{ at: offBy(at, -side * (strike.off + 1), 2), does: 'stand', lasts: strike.beat * 3, to: at, run: true, then: () => {
        next.bright = true
        next.called = false
        next.hop.start(2)
      } }])
    }
    return [{ at: offBy(at, side * strike.off, 1), does: 'strike', lasts: strike.beat * strike.blows, to: at, run: true }, { at: offBy(at, side * (strike.off + 1), 1), does: 'stand', lasts: who.draws.within([0.6, 2]), to: at }]
  }

  /* From one place of a field to the next with full buckets, then to the water for more. */
  private waters(who: Person, first: boolean): Stop[] {
    const { place: { hamlet, shore, well }, here } = this
    const { draws } = who
    const { pour } = WORK
    const near = [...hamlet.plots].sort((a, b) => apart(a, who) - apart(b, who))
    const plot = near.length === 0 ? null : near[first ? 0 : Math.floor(draws.next() * near.length)]
    const from = draws.next() - 0.5
    const spots = Array.from({ length: pour.places }, (_, k) => {
      const a = (k - (pour.places - 1) / 2) * pour.step + from * 6
      return plot === null ? (this.free(who.home.hut.out, 8 + k * pour.step * 0.7, 3, 0.6 + k) ?? who.home.hut.out) : onPlot(plot, Math.max(-plot.long, Math.min(plot.long, a)), from * plot.wide)
    })
    const sorted = apart(spots[0], who) <= apart(spots[pour.places - 1], who) ? spots : spots.reverse()
    const out: Stop[] = sorted.filter((at) => here.wet(at.col, at.row) === 0).map((at, k, all) => ({ at, does: 'pour', lasts: pour.lasts, to: all[k + 1] ?? offBy(at, 10, 0), run: first, begins: () => this.wets.push({ col: at.col, row: at.row, plot, r: 0 }) }))
    const source = well.length > 0 ? well : shore
    const at = source.length === 0 ? null : source[Math.floor(draws.next() * source.length)]
    return at === null ? out : [...out, { at, does: 'draw', lasts: 2, to: hamlet.keepsakes?.well ?? offBy(at, 0, 4) }]
  }

  /* A few plants in a loose group, by his own house or where he is, and they come up while one looks. */
  private plantsOut(who: Person, first: boolean): Stop[] | null {
    const { plant } = WORK
    const { draws } = who
    const garden = this.place.hamlet.keepsakes?.garden ?? null
    if (garden !== null && draws.next() < 0.6) {
      return [0, 1, 2].map((k) => ({ at: onPlot(garden, (draws.next() * 2 - 1) * garden.long, (k - 1) * garden.wide * 0.7), does: 'plant' as const, lasts: draws.within([1.2, 2.4]) }))
    }
    const mid = this.plants.length >= plant.most ? null : this.free(first ? who : who.home.hut.out, 13, 11, first ? WORK.before : draws.next() * 6)
    return mid === null ? null : Array.from({ length: plant.many }, (_, k) => {
      const a = k * 2.4 + draws.next()
      const far = Math.sqrt(k) * plant.apart * 0.75
      const at = offBy(mid, Math.cos(a) * far, Math.sin(a) * far)
      return { at: offBy(at, -plant.off, 0), does: 'plant' as const, lasts: plant.lasts, to: at, run: first && k === 0, begins: () => {
        this.plants.push({ ...at, since: 0, n: this.plants.length + who.id })
        this.sparks.fly('plant', 'gardener', at, 2)
      } }
    })
  }
}
