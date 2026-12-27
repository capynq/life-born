import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { BAR, FILL, HINT, HINT_INKS, MOUSE_DOWN, MOUSE_UP, NUDGE } from './touchScene.constants'

/* What the hint shows now, each 0 to 1: how far it is there, how far a press of the wrong thing still shakes it, and how far the pilot is on his way once it was pressed (below 0 before); `hush`: how still it has become once he is there. */
export interface HintPose {
  time: number
  hint: number
  nudge: number
  reach: number
  hush: number
  mouse: boolean
  calm: boolean
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v))

/* The Space bar with its sign, up or held down. */
function bar(fb: Framebuffer, cx: number, y: number, down: boolean, lit: boolean, shown: number): void {
  const { half, high, deep, sign } = BAR
  const top = down ? y + BAR.down : y
  const edge = lit ? C.starYellow : C.mist
  const mark = down || lit ? C.starYellow : C.mist
  for (let j = 0; j < high + deep; j++) {
    for (let i = -half; i <= half; i++) {
      const row = y + j
      const corner = Math.abs(i) === half
      const on = row - top
      if (on < 0 || shown <= bayer(cx + i, row) || (corner && (on === 0 || j === high + deep - 1))) {
        continue
      }
      const face = on < high
      const rim = corner || on === 0 || on === high - 1
      const s = Math.abs(i) === sign.half && on >= sign.y && on < sign.y + sign.high
      const foot = Math.abs(i) <= sign.half && on === sign.y + sign.high - 1
      fb.set(cx + i, row, !face ? C.slate : rim ? edge : s || foot ? mark : C.deep)
    }
  }
}

/* The ring of the hole, bright from its lowest place up both sides as far as `share` of it. */
function ring(fb: Framebuffer, x: number, y: number, r: number, share: number, shown: number): void {
  const n = Math.round(FILL.steps * 0.5 * share)
  for (let k = 0; k <= n; k++) {
    const a = (k / FILL.steps) * Math.PI * 2
    for (const side of [-1, 1]) {
      for (let d = 0; d < FILL.thick; d += 0.7) {
        const px = Math.round(x + Math.sin(a) * (r + d) * side)
        const py = Math.round(y + Math.cos(a) * (r + d))
        if (shown > bayer(px, py)) {
          fb.set(px, py, n - k < 14 ? C.white : C.starYellow)
        }
      }
    }
  }
}

function mouse(fb: Framebuffer, x: number, y: number, down: boolean, shown: number): void {
  const art = down ? MOUSE_DOWN : MOUSE_UP
  art.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '.' && shown > bayer(i, j)) {
        fb.set(x + i, y + j, HINT_INKS[row[i]])
      }
    }
  })
}

/* Space, held down in a loop while the ring of the hole fills; the mouse beside it only where it is switched on. Once it was pressed the ring goes on filling with his way. `r`: the radius of the hole's shadow. */
export function drawTouchHint(fb: Framebuffer, x: number, y: number, r: number, { time, hint, nudge, reach, hush, mouse: both, calm }: HintPose): void {
  if (reach >= 0) {
    ring(fb, x, y, r, clamp(reach), Math.max(clamp(hint * 3), clamp(reach * FILL.comes)) * (1 - clamp(hush)))
  }
  if (hint <= 0) {
    return
  }
  const beat = calm ? HINT.still : (time / HINT.beatS) % 1
  const down = reach >= 0 || (nudge <= 0 && beat >= HINT.down && beat < HINT.up)
  const aside = calm ? 0 : Math.round(Math.sin((1 - nudge) * Math.PI * 2 * NUDGE.times) * NUDGE.far * nudge)
  const top = Math.round(y + r * HINT.y - BAR.high / 2)
  if (reach < 0 && nudge <= 0) {
    const goes = clamp((1 - beat) / HINT.goes - 0.6)
    ring(fb, x, y, r, clamp((beat - HINT.down) / (HINT.up - HINT.down)), hint * goes)
  }
  bar(fb, Math.round(x) + aside, top, down, nudge > NUDGE.lit, hint)
  if (both) {
    mouse(fb, Math.round(x) + BAR.half + BAR.mouse, top + 1, down, hint)
  }
}
