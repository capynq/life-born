import { clamp, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Beast } from '../../beasts/herd/beast'
import { faceOf } from '../../beasts/paint/paintBeast'
import type { Cell, Here } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { SHINE } from './paint.constants'

/* Where its eyes are in the picture and how far apart, as it holds its head; null where it is not painted. */
export function eyesOf(here: Here, who: Beast): { readonly x: number; readonly y: number; readonly wide: number; readonly faces: number } | null {
  const face = faceOf(who)
  const way = who.pose.yaw + who.pose.look
  const faces = Math.sin(way)
  return face === null ? null : {
    x: here.x(who.col) + face.x + Math.cos(way) * 1.1, y: here.flat(who.row) - (who.high + who.up) * here.view.z + who.sunk - face.u - 0.5,
    wide: SHINE.apart * clamp(0.35 + faces * 0.75), faces,
  }
}

/* What their eyes give back of his light: two points at the edge of the dark that shut now and then, but never on one that comes on. Painted over the night. */
export function paintEyes(p: Screen, here: Here, who: Beast, c: RGB, { dark, him, winds, comes, t }: { readonly dark: number; readonly comes: boolean; readonly him: Cell | null; readonly winds: number; readonly t: number }): void {
  const eyes = eyesOf(here, who)
  const glint = winds > 0 ? SHINE.glints : comes ? SHINE.creeps : 0
  if (eyes === null || who.pose.fallen > 0.3 || (eyes.faces < SHINE.turned && glint === 0) || who.does === 'lie') {
    return
  }
  const { x, y, wide, faces } = eyes
  if (x < -9 || y < -9 || x > p.w + 9 || y > p.h + 9 || here.hides(Math.round(x), Math.round(y), Math.round(who.row))) {
    return
  }
  const beat = (t + who.id * 1.9) % SHINE.blinks
  const open = comes ? 1 : smooth(0, SHINE.shut, beat) * (1 - smooth(SHINE.blinks - SHINE.shut, SHINE.blinks, beat))
  const near = him === null ? 0 : clamp(1 - apart(him, who) / SHINE.far)
  const much = Math.max(dark * open * (SHINE.dark + SHINE.near * Math.sqrt(near)) * smooth(SHINE.turned, 0.1, faces), dark * glint)
  if (much < SHINE.least) {
    return
  }
  p.glow(x, y, SHINE.r * (1 + winds * SHINE.winds), c, much * 0.4, 5)
  for (const side of wide < 0.6 ? [0] : [-1, 1]) {
    p.oval(x + side * wide, y, 0.85 + winds * SHINE.grows, 0.75 + winds * SHINE.grows * 0.7, 1, c, Math.min(1, much * 1.25))
  }
}
