import { smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { seenAt } from '../../hands/bench'
import { GROUND_CUE, INK, SIGNS } from '../../hints/hints.constants'
import { paintKey, roomOf, rowsAt } from '../../hints/keycap'
import { paintBack } from '../../hints/paintHints'
import type { LandScene } from '../../land/landScene'
import { DOFFS } from '../suit.constants'

/* Where the hint's own key stands, over him; how wide the ring is, and how far the mask is from it. */
const DOFFING = { over: 7, r: 12, thick: 2, apart: 9, back: 9 } as const

/* A line round the key, so much of it from its top on, without a gap. */
function arc(p: Screen, x: number, y: number, much: number, c: RGB, a: number): void {
  const { r, thick } = DOFFING
  const out = r + thick
  p.shed(x - out, y - out, x + out + 1, y + out + 1, c, (X, Y) => {
    const d = Math.hypot(X - x, Y - y)
    return d >= r - 0.5 && d < out - 0.5 && (Math.atan2(X - x, y - Y) / TAU + 1) % 1 < much ? a : 0
  })
}

/* E or the button is down and the mask not off yet: the drawn key goes down, and a ring fills round it. */
export function paintDoff(p: Screen, { near, here, afoot: { pilot }, works: { hands: { doff } } }: LandScene): void {
  const { share, key } = doff
  const a = smooth(DOFFS.from, DOFFS.from * 2, share * DOFFS.holds)
  if (a <= 0) {
    return
  }
  const { over, r, apart, back } = DOFFING
  const { w, h } = roomOf(key, 'large')
  const { rows, c } = SIGNS.mask
  const x = Math.round(near.across(here.x(pilot.col))) - Math.floor((w + apart + rows[0].length) / 2)
  const y = Math.round(near.down(here.flat(seenAt(here, pilot)) - GROUND_CUE.pilot)) - over - h
  const [mx, my] = [x + Math.floor(w / 2), y + Math.floor(h / 2) + 1]
  paintBack(p, x + (w + apart + rows[0].length) / 2, my, (w + apart + rows[0].length) / 2 + back, r + back, a)
  paintKey(p, key, 'large', { x, y, a, down: true })
  rowsAt(p, rows, x + w + apart, my - Math.floor(rows.length / 2), c, a)
  arc(p, mx, my, 1, INK.edge, a * 0.35)
  arc(p, mx, my, share, INK.lit, a)
}
