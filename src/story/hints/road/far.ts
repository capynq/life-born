import type { Act, Cue, Spot, Toward } from '../cue'
import { BRINGS, FAR } from './road.constants'

const AHEAD: Record<Toward, Spot> = { w: { x: 0, y: -1 }, a: { x: -1, y: 0 }, s: { x: 0, y: 1 }, d: { x: 1, y: 0 } }

/* The key that leads him from far off. It comes to one who stands or gets nowhere, stays a while or until he goes the way it shows, and rests then, longer each time; who walks on purpose never sees it begin. */
export class Far {
  /* Where he last got to, and the seconds since then with something to be led to. */
  private from: Spot | null = null
  private waits = 0
  /* The one that stands: for how long, the way it shows, and where he was when it began to show it. */
  private shown: { s: number; toward: Toward | undefined; from: Spot | null } | null = null
  private rest = 0
  private times = 0

  /* He took something, or brought it where it belongs: what comes next is something new. */
  did(act: Act): void {
    if (BRINGS.has(act) || act === 'take') {
      this.waits = this.rest = this.times = 0
      this.shown = null
    }
  }

  /* `cue` is what he could be led to now, `free` whether nothing nearer speaks, `at` where he stands; without a place he is taken to stand still. */
  step(dt: number, cue: Cue | null, free: boolean, at: Spot | null): Cue | null {
    this.rest -= dt
    if (at !== null) {
      this.moves(dt, at)
    }
    if (cue !== null) {
      this.waits += dt
    }
    if (this.shown !== null) {
      this.stays(dt, this.shown, cue, at)
    } else if (free && cue !== null && this.waits >= (this.rest > 0 ? FAR.again : FAR.after)) {
      this.shown = { s: 0, toward: cue.toward, from: at && { ...at } }
    }
    return free && this.shown !== null ? cue : null
  }

  /* Who creeps along gets nowhere either: the place he is measured from comes after him that slowly. */
  private moves(dt: number, at: Spot): void {
    const from = this.from ??= { ...at }
    const [x, y] = [at.x - from.x, at.y - from.y]
    const off = Math.hypot(x, y)
    if (off > FAR.gets) {
      this.from = { ...at }
      this.waits = 0
    } else if (off > 0) {
      const by = Math.min(1, (FAR.creeps * dt) / off)
      from.x += x * by
      from.y += y * by
    }
  }

  private stays(dt: number, shown: NonNullable<Far['shown']>, cue: Cue | null, at: Spot | null): void {
    shown.s += dt
    if (cue?.toward !== shown.toward) {
      Object.assign(shown, { toward: cue?.toward, from: at && { ...at } })
    }
    const { toward, from } = shown
    const goes = at !== null && from !== null && toward !== undefined && (at.x - from.x) * AHEAD[toward].x + (at.y - from.y) * AHEAD[toward].y > FAR.goes
    if (goes || shown.s >= FAR.stays) {
      this.shown = null
      this.waits = 0
      this.rest = Math.min(FAR.most, FAR.rest * 2 ** this.times++)
    }
  }
}
