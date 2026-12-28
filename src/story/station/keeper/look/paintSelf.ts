import { hash, mix, packed, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { shine } from '../../look/lights'
import { Plate } from '../../look/plate'
import type { Spot } from '../../plans/plan'
import { laySprite } from '../../view/sprites'
import { GUARDS, INKS } from '../keeper.constants'
import type { Keeper } from '../keeper'
import { stoodAt, turned } from '../ways/lain'
import { DARKNESS } from '../ways/ways.constants'
import { CHEST, HANGS, LAIN, RIM, SEEN, SHADE, SHEET, SHEET_S } from './body.constants'
import type { Within } from './paintKeeper'
import { poseOf, stridesOf } from './poses'
import { lays } from './puppet'

const DARK_LINE = packed(...RIM.dark)
/* The cells of its own shadow on the wall, and how much light each one loses. */
const SHADOW = (() => {
  const { rx, ry, core, much, y } = SHADE
  const cells: number[] = []
  for (let j = -ry; j <= Math.min(ry, -y - 1); j++) {
    for (let i = -rx; i <= rx; i++) {
      const d = (i / rx) ** 2 + (j / ry) ** 2
      if (d < 1) {
        cells.push(i, j, much * Math.min(1, (1 - d) / (1 - core)))
      }
    }
  }
  return Float32Array.from(cells)
})()

/* How it was drawn last, when, and where on that sheet its lamp and what burns in it are. */
interface Stands { body: Plate; t: number; left: boolean; lamp: Spot; chest: Spot }

/* The old one itself, so that one sees it at a glance: light on a dark wall, a thin line of its own lamp's light along it, and something warm in its chest. */
export class SelfPaint {
  /* What its lamp burns with just now, on its way from one to another. */
  readonly ink: [number, number, number] = [...INKS.calm]
  private readonly body = new Plate(SHEET)
  /* The same as it lies on the deck. */
  private readonly lain = new Plate(LAIN)
  /* Where its foremost hand is, in the room. */
  readonly hand: Spot = { x: 0, y: 0 }
  private stands: Stands | null = null
  private hangs = 0
  private strides = 0

  constructor(private readonly of: Keeper) {}

  step(dt: number): void {
    const { of: { hangs, mind }, ink } = this
    const to = INKS[mind.sight]
    for (let k = 0; k < 3; k++) {
      ink[k] += (to[k] - ink[k]) * (1 - Math.exp(-dt * 5))
    }
    this.hangs += ((hangs ? 1 : 0) - this.hangs) * (1 - Math.exp(-dt * 3))
    this.strides += (stridesOf(mind.vx) - this.strides) * (1 - Math.exp(-dt * 6))
  }

  /* It takes the light from the wall behind it. */
  shades({ px, w, h }: Screen, X: number, Y: number, open: number): void {
    const [cx, cy] = [X + Math.round(this.of.mind.x), Y + this.of.home.floor + SHADE.y]
    for (let k = 0; k < SHADOW.length; k += 3) {
      const [x, y] = [cx + SHADOW[k], cy + SHADOW[k + 1]]
      if (x >= 0 && x < w && y >= 0 && y < h) {
        const left = 1 - SHADOW[k + 2] * open
        const q = (y * w + x) * 4
        px[q] *= left
        px[q + 1] *= left
        px[q + 2] *= left
      }
    }
  }

  /* Its sheet as it stands now: it is slow, so that is drawn anew only so often. */
  private drawn(): Stands {
    const { of, of: { mind, home: { floor }, at: { seed }, t, shines, ways }, ink, stands: was } = this
    const { over, left } = mind
    if (was !== null && was.left === left && t >= was.t && t - was.t < SHEET_S) {
      return was
    }
    let { body } = this
    body.there.fill(0)
    body.lit.fill(0)
    const pose = poseOf(of, { hangs: this.hangs, strides: this.strides, lame: hash(seed, GUARDS.lame) > 0.5 })
    const stood = lays(body, pose)
    const at = { lamp: turned(stood.lamp, over), chest: turned(stood.chest, over) }
    at.lamp.y = Math.min(at.lamp.y, -2)
    const hold = pose.hands[0] ?? HANGS[0]
    Object.assign(this.hand, { x: mind.x + (mind.left ? -1 : 1) * (hold.x + 1), y: floor + hold.y - 2 })
    if (over !== 0) {
      body = this.lain
      topples(this.body, body, over)
    }
    if (left) {
      flips(body)
    }
    shows(body, mix(DARKNESS.body, 1, ways?.power ?? 1))
    rims(body, ink, shines)
    const side = left ? -1 : 1
    this.stands = { body, t, left, lamp: { x: Math.floor(side * at.lamp.x), y: Math.floor(at.lamp.y) }, chest: { x: Math.floor(side * at.chest.x), y: Math.floor(at.chest.y) } }
    return this.stands
  }

  paint(s: Screen, X: number, Y: number, { open, lamp, share }: Within): void {
    const { of: { mind, home: { floor }, at: { calm }, t, shines }, ink } = this
    const { body, chest: burns, lamp: { x: lx, y: ly } } = this.drawn()
    const [x, y] = [Math.round(mind.x), floor]
    if (open >= 1) {
      laySprite(s, body, X + x, Y + y)
    }
    const mid = share === null ? 0 : share(x - lamp.x, y - 14 - lamp.y, Math.hypot(x - lamp.x, y - 14 - lamp.y))
    if (mid > 0) {
      shine(s, body, X + x, Y + y, { ...lamp, x: lamp.x - x, y: lamp.y - y, a: lamp.a * SEEN.his * mid * open })
    }
    shine(s, body, X + x, Y + y, { x: lx, y: ly, z: 5, r: SEEN.reach, c: ink, a: SEEN.own * shines * open })
    chest(s, X + x + burns.x, Y + y + burns.y, (calm ? CHEST.calm : breath(t)) * open)
    this.face(s, X + x + lx, Y + y + ly, open * shines)
  }

  private face(s: Screen, x: number, y: number, open: number): void {
    const { ink } = this
    const pale: RGB = [mix(ink[0], 255, 0.6), mix(ink[1], 255, 0.6), mix(ink[2], 255, 0.6)]
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        s.ink(x + i, y + j, i === 0 || j === 0 ? pale : ink, open)
      }
    }
    s.glow(x, y, 9, ink, 0.5 * open, 4)
  }
}

/* In slowly and out slowly. */
const breath = (t: number): number => mix(CHEST.least, 1, 0.5 - 0.5 * Math.cos((t / CHEST.everyS) * Math.PI * 2))

function chest(s: Screen, x: number, y: number, a: number): void {
  for (const [i, j] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) {
    s.ink(x + i, y + j, i === 0 && j === 0 ? CHEST.core : CHEST.c, 0.3 + 0.7 * a)
  }
  s.glow(x, y, CHEST.glow, CHEST.c, 0.6 * a, 5)
}

function flips(p: Plate): void {
  const { there, ink, lean, box: { w, h, left } } = p
  for (let j = 0; j < h; j++) {
    for (let i = 0; i <= -left; i++) {
      const [a, b] = [j * w + i, j * w + (-left * 2 - i)]
      if (-left * 2 - i >= w || a >= b) {
        continue
      }
      const at = there[a]
      there[a] = there[b]
      there[b] = at
      for (let k = 0; k < 3; k++) {
        const [c, d] = [ink[a * 3 + k], lean[a * 3 + k]]
        ink[a * 3 + k] = ink[b * 3 + k]
        ink[b * 3 + k] = c
        lean[a * 3 + k] = k === 0 ? -lean[b * 3 + k] : lean[b * 3 + k]
        lean[b * 3 + k] = k === 0 ? -d : d
      }
    }
  }
}

/* It lies over: each cell of the deck asks what of it is there. */
function topples(from: Plate, to: Plate, over: number): void {
  const { left, top, w, h } = to.box
  to.there.fill(0)
  to.lit.fill(0)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const at = stoodAt({ x: left + i + 0.5, y: top + j + 0.5 }, over)
      const [o, q] = [j * w + i, from.at(at.x, at.y)]
      if (q >= 0 && from.there[q] === 1 && top + j <= 0) {
        to.there[o] = 1
        for (let k = 0; k < 3; k++) {
          to.ink[o * 3 + k] = from.ink[q * 3 + k]
          to.lean[o * 3 + k] = from.lean[q * 3 + k]
        }
      }
    }
  }
}

/* Its shell is light, wherever it is: one sees it on the dark wall by itself. */
function shows({ there, ink, lean, lit }: Plate, much: number): void {
  for (let o = 0; o < lit.length; o++) {
    if (there[o] === 1) {
      const k = much * (SEEN.least + (SEEN.up * Math.max(0, -lean[o * 3 + 1])) / 127)
      lit[o] = packed(ink[o * 3] * k, ink[o * 3 + 1] * k, ink[o * 3 + 2] * k)
    }
  }
}

/* A dark line round it, and inside of that the light one, on all that looks up or out. */
function rims({ there, ink, lit, box: { w, h, top } }: Plate, [r, g, b]: RGB, shines: number): void {
  for (let o = w; o < w * (h - 1); o++) {
    const up = there[o - w] === 0
    const side = there[o - 1] === 0 || there[o + 1] === 0
    if (there[o] === 0) {
      if (!up || there[o + w] === 1 || there[o - 1] === 1 || there[o + 1] === 1) {
        lit[o] = DARK_LINE
      }
    } else if (up || side) {
      const much = shines * (Math.floor(o / w) + top >= RIM.from ? RIM.legs : 1) * (up ? RIM.top : RIM.side)
      const by = 0.55 + (0.45 * ink[o * 3 + 1]) / 255
      const was = lit[o]
      lit[o] = packed(mix(was & 255, r * by, much), mix((was >> 8) & 255, g * by, much), mix((was >> 16) & 255, b * by, much))
    }
  }
}
