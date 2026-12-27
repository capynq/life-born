import type { Person } from '../../village/folk/person'
import { apart, offBy, ringSearch } from '../../village/lay/lie'
import { moved } from '../edge/moved'
import { FORE, WET } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import type { Tracks } from '../view/tracks'
import { nearestShallow } from '../footing'
import { SOUL } from './souls.constants'

/* What the line has to do with those who live here: one of them swam out too far and treads water till he is drawn out, or paddles home at last; and one it caught on land is spun about and minds it. */
export class Souls {
  private waited = 0
  private rings = 0
  private home: Cell | null = null
  /* Who is on the rope, or was drawn by it last and still treads water. */
  private towed: Person | null = null
  private readonly spun = new Map<Person, number>()

  constructor(private readonly here: Here, private readonly tracks: Tracks, private readonly cheers: (who: Person) => void = () => undefined) {}

  /* She comes to a ground, still high over it or over its edge: one of the grown ones may be out there already, if that is out of sight. Never later, when one would see him put there. */
  arrive(folk: readonly Person[], unseen: (at: Cell) => boolean = () => true): void {
    this.spun.clear()
    this.towed = null
    const who = folk.find((k) => !k.looks.child && k.role === null && !k.called)
    if (who === undefined || !unseen(who) || folk.some((k) => k.swims)) {
      return
    }
    const at = this.deepBy(who.home.hamlet.hearth)
    if (at === null || !unseen(at)) {
      return
    }
    who.set([])
    who.put(at)
    who.swims = true
    this.waited = 0
    this.home = null
  }

  /* The ground she flies on to lies `by` from this one. */
  carry(by: Cell): void {
    this.home = this.home && moved(this.home, by)
  }

  /* Out of his depth, but no farther from where one stands than a shot of the line. */
  private deepBy(hearth: Cell): Cell | null {
    const { here } = this
    const wide = (at: Cell, r: number, least: number): boolean => [0, 1, 2, 3, 4, 5].every((k) => {
      const c = offBy(at, Math.cos(k * 1.05) * r, Math.sin(k * 1.05) * r)
      return here.at(c.col, c.row) >= 0 && here.wet(c.col, c.row) >= least
    })
    const at = ringSearch(hearth, 14, SOUL.seeks, (c) => here.wet(c.col, c.row) >= WET.deep && wide(c, SOUL.free, WET.deep))
    return at !== null && apart(nearestShallow(here, at), at) < SOUL.off ? at : null
  }

  /* The hook had him by the belt: he turns about, and looks at who did it. */
  spin(who: Person): void {
    this.spun.set(who, SOUL.spins)
  }

  /* The rope has him: he waits for it, and paddles nowhere. */
  tows(who: Person): void {
    this.towed = who
    this.waited = 0
    this.home = null
  }

  /* On his feet again because he was drawn out. */
  rescued(who: Person): void {
    this.saved(who)
    this.cheers(who)
  }

  /* On his feet again. */
  saved(who: Person): void {
    this.towed = null
    who.swims = false
    who.waves = false
    who.set([])
    who.hop.start(3, 0.15, 1)
    who.heed = SOUL.thanks
  }

  /* Whether one of them has no mind for anything else now. */
  minds(dt: number, who: Person): boolean {
    const left = this.spun.get(who)
    if (left !== undefined) {
      who.halt(dt)
      const n = Math.floor(left * SOUL.turns)
      who.face = (['front', 'side', 'back', 'side'] as const)[n % 4]
      who.left = n % 4 === 1
      this.spun.set(who, left - dt)
      if (left <= dt) {
        this.spun.delete(who)
        who.refuses = SOUL.minds
      }
      return true
    }
    if (!who.swims) {
      return false
    }
    who.halt(dt)
    this.treads(dt, who)
    return true
  }

  private treads(dt: number, who: Person): void {
    const { here } = this
    who.waves = Math.sin(this.waited * 1.7) > -0.3
    this.waited += dt
    this.rings -= dt
    if (this.rings <= 0) {
      this.rings = SOUL.rings
      this.tracks.ring(who.col, who.row)
    }
    if (here.wet(who.col, who.row) < WET.knee) {
      if (this.towed === who) {
        this.rescued(who)
      } else {
        this.saved(who)
      }
      return
    }
    if (this.waited < SOUL.waits) {
      return
    }
    this.towed = null
    this.home ??= nearestShallow(here, who)
    const d = apart(who, this.home) || 1
    who.put({ col: who.col + ((this.home.col - who.col) / d) * SOUL.paddles * dt, row: who.row + ((this.home.row - who.row) / d) * SOUL.paddles * dt })
    who.turn(this.home.col - who.col, (this.home.row - who.row) / FORE)
    if (d < 1) {
      who.put(this.home)
      this.saved(who)
    }
  }
}
