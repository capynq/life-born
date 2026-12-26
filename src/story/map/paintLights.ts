import { clamp, mix, smooth, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Kind } from '../../sim/bodies'
import type { Marks, StarNote } from './stars/chart'
import { GRAINS, PALE, RING, SIGNS } from './map.constants'
import { paintSign, SIGN_ORDER } from './signs'
import type { Spot } from './stars/room'

const GRAIN: RGB = [214, 224, 255]
const GIANT: RGB = [255, 206, 150]

/* A soft ring of light, thickest on its own line. */
export function paintRing(s: Screen, x: number, y: number, r: number, c: RGB, a: number): void {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  const out = Math.ceil(r + RING.wide)
  for (let j = -out; j <= out; j++) {
    for (let i = -out; i <= out; i++) {
      const off = Math.abs(Math.hypot(i, j) - r) / RING.wide
      if (off < 1) {
        s.add(cx + i, cy + j, c[0], c[1], c[2], a * (1 - off) ** 2)
      }
    }
  }
}

/* A star with worlds is plainly one: a faint round about it, and on that each of them. */
function grains(s: Screen, x: number, y: number, { worlds, r }: { worlds: readonly boolean[]; r: number }, a: number): void {
  const around = Math.round(TAU * r)
  for (let k = 0; k < around && worlds.length > 0; k++) {
    s.add(x + Math.cos((k / around) * TAU) * r, y + Math.sin((k / around) * TAU) * r, GRAIN[0], GRAIN[1], GRAIN[2], a * GRAINS.round)
  }
  worlds.forEach((giant, k) => {
    const at = TAU / 4 + (k - (worlds.length - 1) / 2) * GRAINS.step
    s.disc(x + Math.cos(at) * r, y + Math.sin(at) * r, giant ? 1.5 : 1, giant ? GIANT : GRAIN, a)
  })
}

export interface Noted {
  note: StarNote
  /* There is room for the round of its worlds. */
  round: boolean
  /* What she saw there, and the year it is. */
  signs: readonly (keyof Marks)[]
  year: number
  /* How wide the round of its worlds may stand, and where its signs do, in cells from it. */
  ring: number
  room: Spot
}

/* What tells of a star, by what stands in the sky now. */
export const signsOf = ({ marks }: StarNote, kind: number): (keyof Marks)[] => SIGN_ORDER.filter((what) => marks[what] || (what === 'dead' && kind !== Kind.Star))

/* Where the `k`th of so many signs stands in their row. */
export const signX = (mid: number, k: number, many: number): number => mid + (k - (many - 1) / 2) * SIGNS.apart

/* What is known of a star: its worlds as grains about it, and beside it what she saw there. */
export function paintNote(s: Screen, x: number, y: number, { note, round, signs, year, ring, room }: Noted, a: number): void {
  const pale = a * mix(1, PALE.least, clamp((year - note.year) / PALE.years))
  if (round) {
    grains(s, x, y, { worlds: note.worlds, r: ring }, pale * GRAINS.bright)
  }
  signs.forEach((what, k) => paintSign(s, what, signX(x + room.x, k, signs.length), y + room.y, smooth(0, 1, pale)))
}
