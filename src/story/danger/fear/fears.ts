import { seenAt, type Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import { PACE } from '../../village/folk/folk.constants'
import type { Person } from '../../village/folk/person'
import { apart, offBy } from '../../village/lay/lie'
import type { Hamlet, Hut } from '../../village/village'
import { GUST, HITS } from '../danger.constants'
import type { Rock } from '../rock'
import { clearOfWalls } from './clear'
import { AFTER, FALLS, FEAR, FLEES, GUIDE } from './fear.constants'

/* What there is to be afraid of or glad about, as it stands. */
export interface Fright {
  home: Hamlet
  rock: Rock | null
  /* Where one came down, and seconds ago. */
  fell: { at: Cell; ago: number } | null
  /* Seconds they are still glad about him. */
  glad: number
}

const share = (who: Person, n: number): number => ((who.id * n) % 100) / 100

/* The same village, even where the ground was made anew under it. */
export const isSame = (a: Hamlet, b: Hamlet): boolean => a === b || apart(a.hearth, b.hearth) < 30

/* A village and a rock that falls on it: they look up, point, run, stumble, are thrown down by the blast and come back to look. */
export class Fears {
  private guide: Person | null = null
  private chosen = false

  constructor(private readonly bench: Bench) {}

  clear(): void {
    this.guide = null
    this.chosen = false
  }

  /* One of the grown who is near him stays by him. */
  choose(folk: readonly Person[], home: Hamlet): void {
    if (this.chosen) {
      return
    }
    this.chosen = true
    const { pilot } = this.bench
    const near = folk.filter((k) => !k.looks.child && isSame(k.home.hamlet, home) && apart(k, pilot) < GUIDE.far)
    this.guide = near.reduce<Person | null>((best, k) => (best === null || apart(k, pilot) < apart(best, pilot) ? k : best), null)
  }

  /* True while he minds nothing else. */
  leads(dt: number, who: Person, { home, rock, fell, glad }: Fright): boolean {
    if (!isSame(who.home.hamlet, home)) {
      return false
    }
    if (fell !== null && this.thrown(dt, who, fell)) {
      return true
    }
    if (rock !== null) {
      return this.sees(dt, who, rock)
    }
    if (who.called) {
      return false
    }
    if (glad > 0) {
      free(who)
      this.gather(dt, who, this.bench.pilot, true)
      return true
    }
    if (fell !== null && fell.ago < AFTER.looks) {
      free(who)
      this.gather(dt, who, fell.at, false)
      return true
    }
    return false
  }

  /* A house burns: they stand back from it, and look. */
  byFire(dt: number, who: Person, hut: Hut): boolean {
    if (who.called) {
      return false
    }
    free(who)
    if (apart(who, hut) < hut.r + FLEES.by) {
      this.away(dt, who, hut, hut.r + FLEES.by + 14 + share(who, 71) * 26)
    } else if (apart(who, hut) > hut.r + FLEES.burning + 40) {
      who.go(dt, hut, PACE.run, this.bench.here, this.bench.ship)
    } else {
      this.points(dt, who, { x: hut.col, y: hut.row - hut.floor - 20 }, share(who, 53) < 0.4)
    }
    return true
  }

  private sees(dt: number, who: Person, rock: Rock): boolean {
    const { sees, runs } = who.looks.child ? FEAR.child : FEAR.grown
    const late = share(who, 37) * FEAR.more
    if (rock.age < sees + late * 0.5) {
      return false
    }
    free(who)
    if (rock.age < runs + late) {
      this.points(dt, who, rock.seen, share(who, 53) < 0.7)
      return true
    }
    if (who === this.guide && !rock.flung && rock.left > GUIDE.leaves && this.shows(dt, who, rock)) {
      return true
    }
    const falls = runs + late + FALLS.after + share(who, 29) * FALLS.more
    if (share(who, 61) < FALLS.share && rock.age > falls && rock.age < falls + FALLS.lies) {
      lies(dt, who)
      return true
    }
    if (apart(who, rock.to) < FLEES.under * (0.85 + 0.3 * share(who, 71)) || clearOfWalls(who.home.hamlet.huts, who) !== null) {
      this.away(dt, who, rock.to, FLEES.off + share(who, 71) * FLEES.more)
    } else {
      this.points(dt, who, rock.seen, share(who, 43) < 0.55)
    }
    return true
  }

  /* He runs beside the pilot, and where he stands he shows him the place. False once the pilot is there himself. */
  private shows(dt: number, who: Person, rock: Rock): boolean {
    const { here, ship, pilot } = this.bench
    const d = apart(pilot, rock.to) || 1
    if (d < HITS.near) {
      return false
    }
    const side = offBy(pilot, ((rock.to.col - pilot.col) / d) * GUIDE.near, 9)
    if (apart(who, side) > 12) {
      who.go(dt, side, PACE.haste, here, ship)
      who.points = apart(who, side) < 50 ? rock.spot : null
    } else {
      this.points(dt, who, rock.spot, true)
      hops(who)
    }
    return true
  }

  private points(dt: number, who: Person, at: { x: number; y: number }, arm: boolean): void {
    const off = clearOfWalls(who.home.hamlet.huts, who)
    if (off !== null && !who.go(dt, off, PACE.haste, this.bench.here, this.bench.ship)) {
      who.points = null
      return
    }
    who.halt(dt)
    who.lookAt({ col: at.x, row: at.y + who.row - seenAt(this.bench.here, who) })
    who.points = arm ? at : null
  }

  /* Off from a place, as he stands to it, each a little his own way. */
  private away(dt: number, who: Person, from: Cell, far: number): void {
    const d = apart(who, from)
    const a = share(who, 61) * Math.PI * 2
    const x = d < 4 ? Math.cos(a) : (who.col - from.col) / d
    const y = d < 4 ? Math.sin(a) : (who.row - from.row) / d
    const k = share(who, 53) * 0.7 - 0.35
    const to = { col: from.col + (x - y * k) * far, row: from.row + (y + x * k * 0.75) * far }
    who.go(dt, to, who.looks.child ? FLEES.child : PACE.haste, this.bench.here, this.bench.ship)
  }

  /* The blast goes out and lays them down one after the other; the nearer, the longer. */
  private thrown(dt: number, who: Person, { at, ago }: { at: Cell; ago: number }): boolean {
    const d = apart(who, at)
    const s = ago - d / GUST.pace
    if (d > FALLS.near || who.hidden || s < 0 || s > FALLS.thrown * (1.15 - d / FALLS.near) + share(who, 43) * 0.4) {
      return false
    }
    lies(dt, who)
    return true
  }

  /* In a loose ring about it, each at his own place. */
  private gather(dt: number, who: Person, at: Cell, glad: boolean): void {
    const a = share(who, 61) * Math.PI * 2
    const off = (glad ? AFTER.hero : AFTER.about) + share(who, 43) * 15
    if (who.go(dt, offBy(at, Math.cos(a) * off, Math.sin(a) * off), glad ? PACE.haste : PACE.walk * 1.3, this.bench.here, this.bench.ship)) {
      who.lookAt(at)
      who.waves = glad && share(who, 53) < 0.75
    }
    if (glad) {
      hops(who)
    }
  }
}

/* He lets be what he was at, and comes out of his house. */
function free(who: Person): void {
  if (who.hidden) {
    who.hidden = false
    who.put(who.home.hut.out)
  }
  who.load = null
  who.waves = false
  who.does = 'stand'
}

/* One hop after the other, for as long as it is asked. */
function hops({ hop }: Person): void {
  if (!hop.going) {
    hop.start(1)
  }
}

/* He lies where he fell. */
function lies(dt: number, who: Person): void {
  who.load = null
  who.waves = false
  who.does = 'stand'
  who.down = true
  who.halt(dt * 0.4)
}
