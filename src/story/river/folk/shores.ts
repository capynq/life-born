import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import type { By } from '../../force/force'
import type { Folk } from '../../village/folk/folk'
import type { Person, Stop } from '../../village/folk/person'
import type { Place } from '../../village/folk/place'
import { apart } from '../../village/lay/lie'
import type { Hut } from '../../village/village'
import { bankAt } from '../keep/course'
import type { Stream } from '../run/stream'
import { COMES, FLOODS, GLAD } from './shores.constants'

/* One that runs on this ground, and who set it free. */
interface Flow {
  readonly s: Stream
  readonly by: By
}

/* The people, when water comes to them: they run to it, drink and are glad; where it goes through a house they run from it. */
export class Shores {
  /* The villages that have seen it, the houses it went through, by what stays theirs when the ground is made anew, and who is glad for how long. */
  private readonly seen = new Set<string>()
  private readonly wet = new Set<string>()
  private readonly glad = new Map<Person, number>()
  private readonly fled = new Set<Person>()
  private due = 0

  constructor(private readonly here: Here, private readonly folk: Pick<Folk, 'places'>, private readonly wronged: (who: Person, by: By) => void) {}

  leave(): void {
    this.seen.clear()
    this.wet.clear()
    this.glad.clear()
    this.fled.clear()
  }

  step(dt: number, flows: readonly Flow[]): void {
    this.due -= dt
    if (this.due <= 0 && flows.length > 0) {
      this.due = COMES.looks
      for (const place of this.folk.places) {
        for (const flow of flows) {
          this.look(place, flow)
        }
      }
    }
    for (const [who, left] of this.glad) {
      this.dance(dt, who, left)
    }
  }

  private dance(dt: number, who: Person, left: number): void {
    if (left <= 0 || !who.called) {
      who.waves = false
      this.glad.delete(who)
    } else if (who.todo.length === 1 && who.does === 'stand' && who.since > 0) {
      who.waves = true
      who.gait += dt * GLAD.hop
      this.glad.set(who, left - dt)
    }
  }

  private look(place: Place, { s, by }: Flow): void {
    const { hamlet, folk } = place
    const nameOf = (h: Hut): string => `${place.key}:${h.seed}`
    const drowned = hamlet.huts.find((h) => !this.wet.has(nameOf(h)) && s.way.some((k) => apart(k, h) < h.r - FLOODS.wall))
    if (drowned !== undefined && folk.length > 0) {
      this.wet.add(nameOf(drowned))
      this.wronged(folk.find((k) => k.home.hut === drowned) ?? folk[0], by)
    }
    if (s.runs) {
      folk.filter((k) => !k.hidden && !this.fled.has(k) && apart(k, s.head) < FLOODS.near).forEach((k) => this.flee(k, s.head))
    }
    const ruined = hamlet.huts.some((h) => this.wet.has(nameOf(h)))
    if (ruined) {
      folk.filter((k) => this.glad.has(k)).forEach((k) => this.flee(k, s.head))
    } else if (!this.seen.has(place.key)) {
      this.greet(place, s)
    }
  }

  private greet({ key, hamlet, folk }: Place, s: Stream): void {
    let near = -1
    let least: number = COMES.near
    s.way.forEach((k, n) => {
      const d = apart(k, hamlet.hearth)
      if (d < least) {
        least = d
        near = n
      }
    })
    /* It has gone by a little: they have a bank to stand on. */
    if (near < 0 || (s.runs && s.way.length - near < COMES.spread)) {
      return
    }
    this.seen.add(key)
    for (const who of folk) {
      if (!who.called && (who.looks.child || who.draws.next() < COMES.share)) {
        this.go(who, s, near)
      }
    }
  }

  private go(who: Person, s: Stream, near: number): void {
    const { draws } = who
    const n = Math.max(0, Math.min(s.way.length - 1, near + Math.round((draws.next() - 0.5) * 2 * COMES.spread)))
    const at = this.bank(s, n, who)
    if (at === null) {
      return
    }
    const to = s.way[n]
    const todo: Stop[] = [
      { at, does: 'stand', lasts: draws.within(GLAD.looks), run: true, to },
      { at, does: 'draw', lasts: draws.within(GLAD.drinks), to },
      { at, does: 'stand', lasts: draws.within(GLAD.lasts), to, then: () => (who.called = false) },
    ]
    who.set([{ at: { col: who.col, row: who.row }, does: 'stand', lasts: draws.next() * COMES.late, to }, ...todo])
    who.called = true
    this.glad.set(who, GLAD.lasts[1])
  }

  /* A dry place on its bank, on the side one comes from. */
  private bank(s: Stream, n: number, from: Cell): Cell | null {
    const { here } = this
    const k = s.way[n]
    const next = s.way[Math.min(s.way.length - 1, n + 3)]
    const x = next.col - k.col
    const y = (next.row - k.row) / FORE
    const long = Math.hypot(x, y) || 1
    const out = bankAt(n, s.flood) + COMES.off
    const both = [out, -out].map((d) => ({ col: k.col - (y / long) * d, row: k.row + (x / long) * d * FORE }))
    return both.filter((c) => here.at(c.col, c.row) >= 0 && here.wet(c.col, c.row) === 0).sort((a, b) => apart(a, from) - apart(b, from))[0] ?? null
  }

  private flee(who: Person, from: Cell): void {
    this.glad.delete(who)
    this.fled.add(who)
    const d = apart(who, from) || 1
    const at = { col: who.col + ((who.col - from.col) / d) * FLOODS.far, row: who.row + ((who.row - from.row) / d) * FLOODS.far }
    who.waves = false
    who.set([{ at, does: 'stand', lasts: who.draws.within(GLAD.drinks), run: true, to: { ...from }, then: () => (who.called = false) }])
    who.called = true
  }
}
