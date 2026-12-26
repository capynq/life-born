import type { Answerers } from '../force/answerers'
import type { Bench } from '../hands/bench'
import { PACE } from '../village/folk/folk.constants'
import type { Person } from '../village/folk/person'
import { apart } from '../village/lay/lie'
import { BUCKET } from './fire.constants'
import type { Blaze } from './fire'

interface Way {
  full: boolean
  /* Seconds he still bends over the water or the fire. */
  bends: number
}

/* One or two of them run between the water and a house that burns, a jar at a time. */
export class Buckets {
  private readonly ways = new Map<Person, Way>()

  constructor(private readonly bench: Bench, private readonly blows: Answerers) {}

  /* True while he is at it. */
  leads(dt: number, who: Person, blaze: Blaze): boolean {
    const { hut, home: { water }, helpers } = blaze
    if (water === null || who.hidden || who.called || who.looks.child || apart(water, hut) > BUCKET.far) {
      return false
    }
    if (!helpers.includes(who)) {
      if (helpers.length >= BUCKET.most) {
        return false
      }
      helpers.push(who)
      this.ways.set(who, { full: false, bends: 0 })
    }
    const way = this.ways.get(who) ?? { full: false, bends: 0 }
    who.waves = false
    if (way.bends > 0) {
      way.bends -= dt
      who.halt(dt)
      if (way.bends <= 0) {
        this.turns(who, way, blaze)
      }
      return true
    }
    who.does = 'stand'
    who.load = way.full ? 'jar' : null
    const to = way.full ? hut : water
    const near = way.full ? hut.r + BUCKET.throws : BUCKET.near
    if (apart(who, to) < near || who.go(dt, to, way.full ? PACE.run : PACE.haste, this.bench.here, this.bench.ship)) {
      way.bends = BUCKET.bends
      who.load = 'jar'
      who.does = 'draw'
      who.lookAt(to)
    }
    return true
  }

  /* His jar is full now, or empty again. */
  private turns(who: Person, way: Way, { hut }: Blaze): void {
    if (way.full && apart(who, hut) < hut.r + BUCKET.throws * 2) {
      this.blows.send({ force: 'water', at: { col: hut.col, row: hut.row }, dir: { x: 0, y: 0 }, reach: 1, strength: BUCKET.strength, by: 'world' })
      const { puffs } = this.bench
      const dx = hut.col - who.col
      const dy = hut.row - who.row
      for (let k = 0; k < 7; k++) {
        puffs.add({ x: who.col + dx * 0.2, y: who.row + dy * 0.2, z: 9, vx: dx * (0.9 + k * 0.08) + (k - 3) * 2, vy: dy * (0.9 + k * 0.08), vz: 34 + k * 3, life: 0.8, r: 1.2, grow: 2, c: BUCKET.ink, a: 0.9 })
      }
    }
    way.full = !way.full
    who.does = 'stand'
    who.load = way.full ? 'jar' : null
  }

  clear(): void {
    this.ways.clear()
  }
}
