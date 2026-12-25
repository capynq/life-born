import { clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Beam, shine, type Lamp } from '../look/lights'
import { BEAM, LAMP } from '../look/look.constants'
import { inRoom, paintCut } from '../look/rooms'
import { paintSmall } from '../look/small'
import type { Walker } from '../walk/walker'
import { layPlate, paintGlass, type Fore } from './fore'
import type { Loose } from './loose'
import { spriteOf, type Drawn } from './sprites'
import type { Sheets } from './sheets'
import { HELM, MOUTH } from './view.constants'

const POST: RGB = [90, 80, 80]
const FLAME: RGB = [255, 240, 200]
const FLAME_RIM: RGB = [255, 214, 140]

type Share = Beam['share']
const walled = (x: number, y: number): boolean => !inRoom(x, y)

export interface Shown extends Fore {
  loose: Loose
  /* What still lies where it was, and how it lies. */
  lying: readonly { is: Drawn; x: number; y: number; turn: number }[]
  /* The small one lies about, without a light. */
  small: { x: number; y: number } | null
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
      paintGlass(s, X + chart.x, Y + chart.y, open, v.calm ? 0 : v.t)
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
}
