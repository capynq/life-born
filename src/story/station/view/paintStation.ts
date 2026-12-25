import { clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Carry } from '../loads/carry'
import type { Fetcher } from '../drone'
import type { Hands } from '../hands'
import { Beam, shine, type Lamp } from '../look/lights'
import { BEAM, LAMP } from '../look/look.constants'
import { inRoom, paintCut } from '../look/rooms'
import { paintSmall } from '../look/small'
import { CHART_GLOW, CHART_LIGHTS } from '../look/things'
import type { Walker } from '../walk/walker'
import { DOCK } from '../walk/walk.constants'
import type { Loose } from './loose'
import { paintPilot } from './pilotPose'
import { spriteOf, type Drawn } from './sprites'
import type { Sheets } from './sheets'
import { HELM, MOUTH } from './view.constants'

const CORD: RGB = [150, 160, 190]
const CABLE: RGB = [96, 104, 132]
const POST: RGB = [90, 80, 80]
const FLAME: RGB = [255, 240, 200]
const FLAME_RIM: RGB = [255, 214, 140]
const STRING: RGB = [255, 226, 150]

type Share = Beam['share']
const walled = (x: number, y: number): boolean => !inRoom(x, y)

export interface Shown {
  walker: Walker
  loose: Loose
  carry: Carry
  fetcher: Fetcher
  hands: Hands
  /* What still lies where it was, and how it lies. */
  lying: readonly { is: Drawn; x: number; y: number; turn: number }[]
  /* The small one lies about, without a light. */
  small: { x: number; y: number } | null
  t: number
  calm: boolean
}

/* The lamp that still burns over the mouth: it sinks and rises, slowly, like one that has not long to go. */
export function paintLamp(s: Screen, X: number, Y: number, t: number, calm: boolean): void {
  const a = calm ? 1 : 0.86 + 0.14 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1)
  s.stroke(X + MOUTH.x + 6, Y + MOUTH.y + 6, X + MOUTH.x, Y + MOUTH.y, POST)
  s.ink(X + MOUTH.x, Y + MOUTH.y + 1, FLAME)
  s.ink(X + MOUTH.x - 1, Y + MOUTH.y + 1, FLAME_RIM)
  s.ink(X + MOUTH.x, Y + MOUTH.y + 2, FLAME_RIM)
  s.glow(X + MOUTH.x, Y + MOUTH.y + 1, 30, LAMP.c, 0.55 * a, 6)
  s.glow(X + MOUTH.x, Y + MOUTH.y + 1, 7, FLAME_RIM, 0.8 * a, 4)
}

/* All there is on and in the station but the hull itself and his ship. X, Y is where its middle stands on the sheet. */
export class StationPaint {
  private readonly beam = new Beam()
  private way = 0

  constructor(private readonly sheets: Sheets) {}

  /* Which way he looks with his lamp: to the pointer, or the way he goes. */
  look(dt: number, w: Walker, at: { x: number; y: number } | null): void {
    const { x, y } = w.middle
    const to = at !== null && Math.hypot(at.x - x, at.y - y) > 14 ? Math.atan2(at.y - y, at.x - x) : w.left ? Math.PI - 0.12 : 0.12
    const d = Math.atan2(Math.sin(to - this.way), Math.cos(to - this.way))
    this.way += d * (1 - Math.exp(-dt * 6))
  }

  paint(s: Screen, X: number, Y: number, open: number, v: Shown): void {
    const { walker: w, sheets } = { walker: v.walker, sheets: this.sheets }
    sheets.lay(s, X, Y, open)
    const lamp = this.lampOf(w)
    const share = w.inside ? this.beam.share : null
    if (w.inside) {
      this.beam.cast(lamp.x, lamp.y, walled)
      this.beam.toward(this.way)
      shine(s, sheets.rooms, X, Y, lamp, share, sheets.seen)
    } else {
      shine(s, sheets.hull, X, Y, lamp)
    }
    if (open > 0) {
      this.within(s, X, Y, open, v, lamp, share)
    }
    if (v.small !== null) {
      paintSmall(s, X + v.small.x, Y + v.small.y, 0.4, 0)
    }
  }

  /* What is before the ship and the hull: him, what he tows, and what fetches him. */
  front(s: Screen, X: number, Y: number, v: Shown): void {
    this.towed(s, X, Y, v)
    this.fetch(s, X, Y, v)
    this.string(s, X, Y, v)
    paintPilot(s, v.walker, X, Y, 1)
  }

  private lampOf(w: Walker): Lamp {
    const { x, y } = w.middle
    const at = { x: Math.floor(x + (w.left ? -HELM.x : HELM.x)), y: Math.floor(y + HELM.y), c: BEAM.c }
    return w.inside ? { ...at, z: HELM.inZ, r: BEAM.r, a: HELM.in } : { ...at, z: HELM.z, r: HELM.r, a: HELM.a }
  }

  private within(s: Screen, X: number, Y: number, open: number, v: Shown, lamp: Lamp, share: Share | null): void {
    for (const k of [...v.loose.all, ...v.lying]) {
      this.sprite(s, X, Y, k, open, lamp, share)
    }
    const chart = v.lying.find((k) => k.is === 'chart')
    if (chart !== undefined) {
      this.glass(s, X + chart.x, Y + chart.y, open, v.calm ? 0 : v.t)
    }
    paintCut(s, X, Y, 0.42 * open)
  }

  private sprite(s: Screen, X: number, Y: number, k: { is: Drawn; x: number; y: number; turn: number }, open: number, lamp: Lamp, share: Share | null): void {
    const x = Math.floor(k.x)
    const y = Math.floor(k.y)
    const p = spriteOf(k.is, k.turn)
    const mid = share === null ? 0 : share(clamp(x - lamp.x, -lamp.r, lamp.r), clamp(y - lamp.y, -lamp.r, lamp.r), Math.hypot(x - lamp.x, y - lamp.y))
    if (open >= 1) {
      layPlate(s, p, X + x, Y + y)
    }
    if (mid > 0) {
      shine(s, p, X + x, Y + y, { ...lamp, x: lamp.x - x, y: lamp.y - y, a: lamp.a * mid })
    }
  }

  /* The chart shines a little of itself. */
  private glass(s: Screen, x: number, y: number, a: number, t: number): void {
    CHART_LIGHTS.forEach((l, k) => s.ink(x + l.x, y + l.y, l.c, a * (0.8 + 0.2 * Math.sin(t * 0.9 + k * 2))))
    s.glow(x, y, 34, CHART_GLOW, 0.3 * a, 6)
  }

  private towed(s: Screen, X: number, Y: number, { carry, walker, t, calm }: Shown): void {
    let { x, y } = walker.middle
    for (const k of carry.behind) {
      s.stroke(X + x, Y + y, X + k.x, Y + k.y, CORD, 0.7)
      this.carried(s, X, Y, k, 1, calm ? 0 : t)
      ;({ x, y } = k)
    }
    if (carry.going !== null) {
      this.carried(s, X, Y, carry.going, 1 - carry.going.f ** 3, calm ? 0 : t)
    }
  }

  private carried(s: Screen, X: number, Y: number, { load, x, y, turn }: Carry['behind'][number], a: number, t: number): void {
    const [cx, cy] = [Math.floor(X + x), Math.floor(Y + y)]
    if (load === 'small') {
      paintSmall(s, cx, cy, 0.8, 0)
      return
    }
    const p = spriteOf(load, load === 'chart' ? 0 : turn)
    if (a > 0.3) {
      layPlate(s, p, cx, cy)
      shine(s, p, cx, cy, { x: 0, y: -10, z: 16, r: 44, c: BEAM.c, a: 1.1 })
    }
    if (load === 'chart') {
      this.glass(s, cx, cy, a, t)
    }
  }

  private fetch(s: Screen, X: number, Y: number, { fetcher: f, walker: w }: Shown): void {
    const { x, y } = w.middle
    if (f.hook && f.state !== 'waits') {
      s.stroke(X + DOCK.x, Y + DOCK.y - 20, X + f.x, Y + f.y, CABLE, 0.8)
    }
    if (f.has) {
      s.stroke(X + f.x, Y + f.y + 3, X + x, Y + y, CORD, 0.8)
    }
    if (f.state === 'waits' && f.lamp <= 0) {
      return
    }
    if (f.hook) {
      s.stroke(X + f.x - 2, Y + f.y + 2, X + f.x + 2, Y + f.y + 2, CORD)
      s.stroke(X + f.x, Y + f.y - 2, X + f.x, Y + f.y + 3, CORD)
      s.glow(X + f.x, Y + f.y, 14, FLAME_RIM, 0.7, 4)
      s.ink(X + f.x, Y + f.y, FLAME)
      return
    }
    paintSmall(s, X + f.x, Y + f.y, 0.4 + 0.6 * f.lamp, f.lamp)
    s.glow(X + f.x, Y + f.y, 40, FLAME_RIM, 0.3 * f.lamp, 5)
  }

  /* The mouse has him: a string from him to it, warmer the harder it is drawn. */
  private string(s: Screen, X: number, Y: number, { hands, walker }: Shown): void {
    if (hands.pull === null) {
      return
    }
    const { x, y } = walker.middle
    const { x: px, y: py, power } = hands.pull
    const n = Math.max(1, Math.round(Math.hypot(px - x, py - y) / 4))
    for (let k = 2; k <= n; k++) {
      s.ink(X + x + ((px - x) * k) / n, Y + y + ((py - y) * k) / n, STRING, 0.25 + 0.7 * power)
    }
  }
}

function layPlate(s: Screen, p: ReturnType<typeof spriteOf>, X: number, Y: number): void {
  const { left, top, w, h } = p.box
  for (let j = 0; j < h; j++) {
    const y = Y + top + j
    if (y < 0 || y >= s.h) {
      continue
    }
    for (let i = 0; i < w; i++) {
      const x = X + left + i
      const c = p.lit[j * w + i]
      if (c !== 0 && x >= 0 && x < s.w) {
        s.px32[y * s.w + x] = c
      }
    }
  }
}
