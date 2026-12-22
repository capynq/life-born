import { FIRST_ID, GAP_EASE_S, MARK, MAX_STEP_S } from './galaxyForm.constants'
import { easeShare, FormTrack, tideOn } from './galaxyFormTrack'
import type { GalaxyBody, GalaxyReading } from './galaxyReading'
import { wrapDelta } from '../sim/period'

/* Which picture is which galaxy's (LB-134). A galaxy keeps its track, and with it its seed, its shape and its place, for as long as the page tracks it, also when its record names another halo. A halo that is already painted beside it keeps its own picture, so nothing on the map changes places. */
export class FormTracks {
  readonly all = new Map<number, FormTrack>()
  private next = FIRST_ID
  private bodies: readonly GalaxyBody[] = []
  private readonly held = new Map<GalaxyBody, FormTrack>()

  /* Gives each body of this frame the track it had, by its halo first and then by its galaxy. */
  assign(bodies: readonly GalaxyBody[]): void {
    this.bodies = bodies
    this.held.clear()
    const free = new Set(this.all.values())
    const give = (body: GalaxyBody, t: FormTrack | undefined): void => {
      if (t !== undefined && !this.held.has(body) && free.delete(t)) {
        this.held.set(body, t)
      }
    }
    const find = (test: (t: FormTrack) => boolean): FormTrack | undefined => [...free].find(test)
    for (const body of bodies) {
      give(body, find((t) => !t.gone && t.body.key === body.key))
    }
    for (const body of bodies) {
      if (body.main) {
        give(body, find((t) => !t.gone && t.body.main && t.body.uid === body.uid))
      }
    }
    for (const body of bodies) {
      give(body, find((t) => t.gone && t.body.key === body.key))
    }
  }

  of(body: GalaxyBody): FormTrack | undefined {
    return this.held.get(body)
  }

  /* A galaxy keeps the seed it was born with, so a later one made from the same number takes another: no two are twins. */
  add(body: GalaxyBody, reading: GalaxyReading, worldSeed: number, gameTime: number, presence: number): FormTrack {
    const t = new FormTrack(body, reading, gameTime, presence, worldSeed, this.next++, new Set([...this.all.values()].map((o) => o.seed)))
    this.all.set(t.id, t)
    this.held.set(body, t)
    return t
  }

  /* One frame: every track follows its body, one that has none fades where it was, and the living ones pull at each other. Returns the ids of those that are gone. */
  step(dt: number, turnDt: number, period: number): number[] {
    const now = new Map<FormTrack, GalaxyBody>()
    for (const body of this.bodies) {
      const t = this.held.get(body)
      if (t !== undefined) {
        now.set(t, body)
      }
    }
    const ended: number[] = []
    for (const [id, t] of this.all) {
      const body = now.get(t)
      t.gone = body === undefined
      t.step(body ?? t.body, dt, turnDt, period)
      if (t.gone && t.presence <= 0) {
        this.all.delete(id)
        ended.push(id)
      }
    }
    const living = [...this.all.values()].filter((t) => !t.gone)
    for (const t of this.all.values()) {
      t.tide(t.gone ? null : tideOn(t, living, period), dt)
      if (!t.gone) {
        t.crowd = crowdStep(t.crowd, crowdOf(t, living, period), dt)
      }
    }
    return ended
  }
}

/* How near the nearest neighbour stands, one over its distance in world units, nearer for a heavier one: a galaxy's least size on screen gives way to it. */
export function crowdOf(t: FormTrack, others: Iterable<FormTrack>, period: number): number {
  let crowd = 0
  const root = Math.sqrt(t.mass)
  for (const o of others) {
    if (o !== t) {
      const dx = period > 0 ? wrapDelta(o.x - t.x, period) : o.x - t.x
      const dy = period > 0 ? wrapDelta(o.y - t.y, period) : o.y - t.y
      crowd = Math.max(crowd, 1 / Math.max(1, Math.hypot(dx, dy) * Math.min(MARK.gapMost, (2 * root) / (root + Math.sqrt(o.mass)))))
    }
  }
  return crowd
}

/* Eased, so that a neighbour that appears or goes never resizes a mark in one frame; whole on first sight. */
function crowdStep(now: number, next: number, dt: number): number {
  return Number.isNaN(now) ? next : now + (next - now) * easeShare(Math.min(MAX_STEP_S, Math.max(0, dt)), GAP_EASE_S)
}
