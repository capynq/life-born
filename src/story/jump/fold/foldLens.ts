import type { Bent } from '../look/bent'
import { Lens } from '../look/lens'
import { SWING } from './fold.constants'

/* One for all her jumps: it keeps a picture's worth of cells. */
export const lens = new Lens()

/* Space swinging about its rest `t` seconds after it was let go. */
export const swung = (t: number): number => (t > SWING.restS ? 0 : Math.exp(-t * SWING.dies) * Math.cos(t * SWING.beats))

/* How much of the dark about her is left by then. */
export const darkAfter = (t: number): number => Math.exp(-t * SWING.dies * SWING.clears)

/* The ripple that runs out from her, and with it the bend, which reaches `least` far without it. */
export function ripples(bent: Bent, len: number, t: number, least: number): void {
  const runs = 1 - t / SWING.rippleS
  bent.ripple = len * (SWING.from + SWING.ripple * t)
  bent.high = runs > 0 ? SWING.high * runs : 0
  bent.reach = Math.max(least, runs > 0 ? bent.ripple + len * SWING.past : 0)
}
