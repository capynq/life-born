import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Lore } from '../lore/lore'
import type { Act, Cue, Place, Tells } from './cue'
import { AFTER, MANNERS, RESTS, THERE, TIMES } from './hints.constants'
import { paintHint, paintLine } from './paintHints'

/* One drawn hint at a time beside the thing it is about, until one has done that act a few times; it comes back beside someone who hesitates. The line of keys stands above all the while. */
export class Hints {
  cue: Cue | null = null
  private place: Place = 'none'
  /* Seconds each act could have been done and was not. */
  private readonly idle = new Map<Act, number>()
  /* Seconds each has been shown in vain, and how long it then gives way to others. */
  private readonly shown = new Map<Act, number>()
  private readonly share = new Soft(0, TIMES.fades)
  private readonly line = new Soft(0, 4)
  private t = 0

  /* `hand` tells whether the mouse steers now, or the keys. */
  constructor(private readonly lore: Lore, private readonly hand: { byMouse: boolean }) {}

  /* It was done, by the pilot's own hand. */
  readonly did = (act: Act): void => {
    this.lore.did(act)
    this.idle.delete(act)
    this.shown.delete(act)
  }

  /* Whether it is time to show it. */
  private due({ act }: Cue): boolean {
    const waits = this.lore.times(act) < (RESTS[act] ?? TIMES.rests) ? (AFTER[act] ?? TIMES.after) : TIMES.back
    return (this.idle.get(act) ?? 0) >= waits && (this.shown.get(act) ?? 0) < TIMES.stays
  }

  private count(dt: number, cues: readonly Cue[]): void {
    for (const act of this.idle.keys()) {
      if (!cues.some((k) => k.act === act)) {
        this.idle.delete(act)
        this.shown.delete(act)
      }
    }
    for (const { act } of cues) {
      this.idle.set(act, (this.idle.get(act) ?? 0) + dt)
      const was = this.shown.get(act) ?? 0
      const more = was >= TIMES.stays ? was + dt : this.cue?.act === act ? was + dt : was
      this.shown.set(act, more > TIMES.stays + TIMES.away ? 0 : more)
    }
  }

  step(dt: number, scene: Tells): void {
    const { place = 'none' } = scene
    this.t += dt
    const now = scene.cues?.() ?? []
    this.count(dt, now)
    const want = now.find((k) => this.due(k)) ?? null
    const same = want !== null && want.act === this.cue?.act
    const share = this.share.step(same ? 1 : 0, dt)
    if (same || (want !== null && share < 0.06)) {
      this.cue = want
    } else if (share < 0.06) {
      this.cue = null
    }
    const line = this.line.step(place === this.place && place !== 'none' ? 1 : 0, dt)
    if (line < 0.06) {
      this.place = place
    }
  }

  paint(s: Screen): void {
    if (this.line.x > 0.03) {
      paintLine(s, this.place, clamp(this.line.x))
    }
    if (this.cue !== null && this.share.x > 0.03) {
      const { mouse, keys, sign } = MANNERS[this.cue.act]
      paintHint(s, this.cue, this.hand.byMouse ? mouse : this.cue.far === true ? THERE : keys, sign, clamp(this.share.x), this.t)
    }
  }
}
