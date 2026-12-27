import { hash, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Cell, Here, Standing } from '../../land/here'
import { NearScreen } from '../../land/near/nearScreen'
import { spark } from '../../land/near/rings'
import { hasRoof } from '../lay/coming'
import type { Hamlet, Hut } from '../village'
import { AIR, COMES, DOOR } from '../village.constants'
import { EMBER, FIRE, FLAME, SMOKE, SWAY } from './folk.constants'
import { fineFlame } from './near/fineFlame'
import { paintPlume } from './smoke'

/* How high the flame stands at a place across it, in shares: tongues that come and go. */
export function flameAt(across: number, t: number, seed: number): number {
  const beat = t * FIRE.flick
  const k = Math.floor(beat)
  const col = Math.round(across * 3)
  const at = (n: number): number => hash(n * 31 + col * 7, seed)
  const flick = at(k) + (at(k + 1) - at(k)) * (beat - k)
  return Math.max(0, 1 - across * across) * (0.45 + 0.55 * flick)
}

/* A fire's light sways slowly and never flickers hard. */
export const swayOf = (t: number, seed: number): number => SWAY.reduce((sum, { goes, much }, k) => sum + much * Math.sin(t * goes + seed * (k + 1)), 1)

/* Fires of the villages: what they look like, and the smoke over them and over the roofs. */
export class Fires {
  constructor(private readonly here: Here) {}

  /* Those of which anything can be on the picture, their smoke with them. */
  private about(p: Screen, homes: readonly Hamlet[]): Hamlet[] {
    const { here } = this
    return homes.filter(({ hearth, reach }) => {
      const x = here.x(hearth.col)
      const y = here.flat(hearth.row)
      return x > -reach - AIR.side && x < p.w + reach + AIR.side && y > -reach - AIR.top && y < p.h + reach + AIR.foot
    })
  }

  /* Where something on the ground shows whose floor is known, also one that lies over the end of this ground. */
  private on({ row }: Cell, floor: number): number {
    return this.here.flat(row) - floor * this.here.view.z
  }

  /* The columns of smoke. `grown`: how much of a village stands; its first smoke is that of its fire. */
  smoke(p: Screen, homes: readonly Hamlet[], t: number, grown: number): Standing[] {
    const { here } = this
    return this.about(p, homes).flatMap((h) => {
      const { hearth, huts, seed, floor } = h
      const rises = smooth(COMES.worn.at, COMES.worn.at + 0.08, grown)
      if (rises <= 0) {
        return []
      }
      const fire: Standing = { row: hearth.row + 1.5, paint: () => paintPlume(p, { x: here.x(hearth.col), y: this.on(hearth, floor) - 9, ...SMOKE.fire, high: SMOKE.fire.high * rises, seed, row: hearth.row }, t, here) }
      const roofs = huts.filter((k) => smokes(k) && hasRoof(h, k, grown))
      return [fire, ...roofs.map((k) => ({ row: k.row + k.r, paint: () => paintPlume(p, { x: here.x(k.col), y: here.flat(k.row) - topOf(k), ...SMOKE.roof, seed: k.seed, row: k.row + k.r }, t, here) }))]
    })
  }

  standing(p: Screen, homes: readonly Hamlet[], t: number, grown: number): Standing[] {
    const { here } = this
    return (grown < COMES.worn.at ? [] : this.about(p, homes)).map(({ hearth, seed, floor }) => ({ row: hearth.row + 1, paint: () => {
      const x = Math.round(here.x(hearth.col))
      const y = Math.round(this.on(hearth, floor))
      p.glow(x, y - 3, FIRE.glow, FLAME[1], FIRE.strong * swayOf(t, seed))
      const hides = (i: number, j: number): boolean => here.hides(i, j, hearth.row + 4)
      if (p instanceof NearScreen && p.fine > 1) {
        fineFlame(p, { x, y, half: FIRE.half, high: FIRE.high }, t, seed, hides)
      } else {
        paintFlame(x, y, FIRE.half, FIRE.high, t, seed, (i, j, c) => {
          if (!hides(i, j)) {
            p.ink(i, j, c)
          }
        })
      }
      const up = (t * FIRE.spark + hash(seed, 1)) % 1
      spark(p, x + Math.sin(t * 2 + seed) * 3 + up * 5, y - 8 - up * 22, EMBER, (1 - up) * 0.9)
    } }))
  }

  /* By night the fire and the open doors light the ground before them. */
  glow(p: Screen, homes: readonly Hamlet[], t: number, { grown, night }: { grown: number; night: number }): void {
    if (night < 0.05 || grown < COMES.worn.at) {
      return
    }
    const { here } = this
    for (const h of this.about(p, homes)) {
      const { hearth, huts, seed, floor } = h
      const x = Math.round(here.x(hearth.col))
      const y = Math.round(this.on(hearth, floor))
      const sway = swayOf(t, seed)
      p.glow(x, y - 2, FIRE.far, FLAME[1], FIRE.night * night * sway, 6)
      p.glow(x, y - 4, FIRE.glow * 0.5, FLAME[2], FIRE.night * night * sway, 5)
      for (const hut of huts.filter((k) => k.way.y > DOOR.seen && hasRoof(h, k, grown))) {
        p.glow(here.x(hut.door.col), this.on(hut.door, hut.floor) - 3, FIRE.door, EMBER, FIRE.night * 0.8 * night, 4)
      }
    }
  }
}

/* Which roofs smoke by day. */
export const smokes = (h: Hut): boolean => hash(h.seed, 12) < SMOKE.share

export const topOf = (h: Hut): number => h.floor + h.posts + h.wall + h.rise

/* A flame `half` wide to each side and `high`, with its foot at (x, y). */
export function paintFlame(x: number, y: number, half: number, high: number, t: number, seed: number, put: (i: number, j: number, c: RGB) => void): void {
  for (let i = -Math.ceil(half); i <= half; i++) {
    const tall = flameAt(i / (half + 0.6), t, seed) * high
    for (let j = 0; j < tall; j++) {
      const heart = (1 - j / Math.max(1, tall)) * (1 - Math.abs(i) / (half + 1))
      put(x + i, y - j, FLAME[Math.min(3, Math.floor(heart * 5))])
    }
  }
}
