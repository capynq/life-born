import { clamp } from '../../base/math'

/* How the cloth hangs: so much of what blows at it bends it, how soon it follows, and how fast it flutters. */
const HANGS = { per: 1 / 85, most: 1.15, eases: 5, beat: 7, still: 1.6, stirs: 0.35 } as const

/* How far a place so far down and across the cloth, 0 to 1, is out of its line, in a wind from 0 to 1. */
export const flutterOf = (phase: number, wind: number, down: number, across: number): number => Math.sin(phase - down * 4 + across * 1.7) * down * (HANGS.stirs + 0.65 * wind)

/* The cloth on his back: which way it is blown, and how far open it is. */
export class Drape {
  /* Right and toward the viewer, about 1 in a gale. */
  x = 0
  y = 0
  /* Its flutter runs on, faster in more wind. */
  phase = 0
  /* 0 hangs down, 1 is spread out over him. */
  open = 0

  /* `vx`, `vy`: the air as he feels it, in cells a second. For calm eyes it leans and does not flutter. */
  step(dt: number, vx: number, vy: number, opens: boolean, calm: boolean): void {
    const much = 1 - Math.exp(-dt * HANGS.eases)
    const v = Math.hypot(vx, vy) * HANGS.per
    const k = v > HANGS.most ? (HANGS.most / v) * HANGS.per : HANGS.per
    this.x += (vx * k - this.x) * much
    this.y += (vy * k - this.y) * much
    this.open += ((opens ? 1 : 0) - this.open) * (1 - Math.exp(-dt * HANGS.beat))
    this.phase += calm ? 0 : dt * (HANGS.still + HANGS.beat * clamp(v))
  }

  flutter(down: number, across: number): number {
    return flutterOf(this.phase, clamp(Math.hypot(this.x, this.y)), down, across)
  }
}
