import { CloseBodyRig, OWES, type Owes, type RigPrep } from './closeBodyRig'
import type { Light } from './closeFrame'

/* The close-up's bodies and the system view's worlds share the rigs (LB-134), so a world keeps its picture across Z0; the system view asks for fewer than this, or the two would push each other out. */
export const RIGS_MAX = 44

/* Worlds worked on in one frame. */
export const BUILDS_PER_FRAME = 1

/* One world that is not the view's own moves on to its next season in this many frames. */
const TURN_FRAMES = 24

interface Held {
  rig: CloseBodyRig
  asked: number
  /* The frame since which it owes what it owes now. */
  since: number
}

export class CloseRigs {
  private readonly rigs = new Map<string, Held>()
  private frame = 0
  private frameBuilds = 0
  private made = 0
  private lastTurn = 0
  /* The world whose next season is being made. */
  private turning: Held | null = null
  /* The one world that is not urgent and may be worked on in this frame. */
  private next: Held | null = null

  beginFrame(): void {
    this.next = this.pickNext()
    for (const { rig, asked } of this.rigs.values()) {
      if (asked === this.frame - 1) {
        rig.rest()
      }
    }
    this.frame++
    this.frameBuilds = 0
    this.made = 0
  }

  /* Of the worlds asked for in the last frame: one already begun, then one with no picture yet, then one whose facts have changed, then a new look or season; in each, the one that has waited longest. */
  private pickNext(): Held | null {
    let best: Held | null = null
    for (const held of this.rigs.values()) {
      const { owes } = held.rig
      if (held.asked !== this.frame || owes === OWES.nothing || (owes === OWES.season && this.frame - this.lastTurn < TURN_FRAMES)) {
        continue
      }
      if (best === null || rankOf(owes) < rankOf(best.rig.owes) || (rankOf(owes) === rankOf(best.rig.owes) && held.since < best.since)) {
        best = held
      }
    }
    return best
  }

  /* A world's globe as it stands, null for one that is not made: a look that asks for no work. */
  peek(key: string): CloseBodyRig | null {
    const rig = this.rigs.get(key)?.rig
    return rig?.ready === true ? rig : null
  }

  /* The world `key` goes on as `to`, with its globe. */
  passOn(key: string, to: string): void {
    const held = this.rigs.get(key)
    if (held !== undefined) {
      this.rigs.delete(key)
      this.rigs.set(to, held)
    }
  }

  /* Every body whose key begins with `from` goes on under `to` in its place, its globe with it. */
  passAll(from: string, to: string): void {
    for (const key of [...this.rigs.keys()]) {
      if (key.startsWith(from)) {
        this.passOn(key, `${to}${key.slice(from.length)}`)
      }
    }
  }

  acquire(key: string, urgent: boolean, prep: () => RigPrep, light: Light, time: number): CloseBodyRig | null {
    let held = this.rigs.get(key)
    if (held === undefined) {
      if (!urgent && this.made >= BUILDS_PER_FRAME) {
        return null
      }
      if (this.rigs.size >= RIGS_MAX) {
        const oldest = this.rigs.keys().next().value
        if (oldest !== undefined) {
          this.rigs.delete(oldest)
        }
      }
      held = { rig: new CloseBodyRig(), asked: this.frame, since: this.frame }
      this.made++
    } else {
      this.rigs.delete(key)
    }
    this.rigs.set(key, held)
    const { rig } = held
    const first = !rig.ready
    const owed = rig.owes
    const made = rig.prepare(prep(), light, time, urgent, held === this.next && this.frameBuilds < BUILDS_PER_FRAME)
    if (made && urgent) {
      this.frameBuilds += first ? 1 : 0
    } else if (made) {
      this.frameBuilds++
      this.turning = owed === OWES.season ? held : this.turning
      this.lastTurn = held === this.turning ? this.frame : this.lastTurn
    }
    if (held === this.turning && rig.owes !== OWES.begun) {
      this.turning = null
    }
    held.asked = this.frame
    held.since = rankOf(rig.owes) === rankOf(owed) ? held.since : this.frame
    return rig
  }
}

/* A new look and a new season take turns with each other. */
function rankOf(owes: Owes): number {
  return owes === OWES.season ? OWES.look : owes
}
