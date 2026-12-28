import { clamp, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { paintBreath } from '../husk/look/breath'
import { paintFaults } from '../faults/look/paintFaults'
import type { Faults } from '../faults/faults'
import { STING } from '../faults/faults.constants'
import { Beam, shine, type Lamp } from '../look/lights'
import { BEAM, LAMP } from '../look/look.constants'
import { paintCut } from '../look/cut'
import { BURNS } from '../look/prizes'
import { paintSmall } from '../look/small'
import type { Walker } from '../walk/walker'
import { paintDust } from '../weight/dust'
import { Gloom } from '../weight/gloom'
import { inBox, inHollow, type Spot } from '../plans/plan'
import { paintGlass, type Fore } from './fore'
import type { KeeperPaint, Within } from '../keeper/look/paintKeeper'
import type { Loose } from './loose'
import { laySprite, spriteOf, type Drawn } from './sprites'
import type { Laid } from './sheets'
import { HELM } from './view.constants'

const POST: RGB = [90, 80, 80]
const FLAME: RGB = [255, 240, 200]
const FLAME_RIM: RGB = [255, 214, 140]

type Share = Beam['share']

/* The light of his lamp on what lies on the other side of a wall, and on what lies in the open. */
const DARKEN: Share = () => 0
const LIGHTEN: Share = (_dx, _dy, d) => (d < HELM.r ? 1 : 0)

export interface Shown extends Fore {
  loose: Loose
  /* What still lies where it was, and how it lies. */
  lying: readonly { is: Drawn; x: number; y: number; turn: number }[]
  /* The small one lies about, without a light. */
  small: { x: number; y: number } | null
  /* How far the walls of a house of its own stand round him and his lamp, 0 to 1. */
  housed: number
  /* What is wrong with it, if something is. */
  faults: Faults | null
  /* The old one that keeps it, if one does. */
  old: KeeperPaint | null
  /* How much of the light of his own lamp there is, and of the station's. */
  shades: number
  power: number
}

/* The lamp that still burns over the mouth: it sinks and rises, slowly, like one that has not long to go. */
export function paintLamp(s: Screen, X: number, Y: number, { t, calm, burns }: { t: number; calm: boolean; burns: number }): void {
  const a = burns * (calm ? 1 : 0.86 + 0.14 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1))
  s.stroke(X + 6, Y + 6, X, Y, POST)
  s.ink(X, Y + 1, FLAME, burns)
  s.ink(X - 1, Y + 1, FLAME_RIM, burns)
  s.ink(X, Y + 2, FLAME_RIM, burns)
  s.glow(X, Y + 1, 30, LAMP.c, 0.55 * a, 6)
  s.glow(X, Y + 1, 7, FLAME_RIM, 0.8 * a, 4)
}

/* All there is on and in the station but the hull itself and his ship. X, Y is where its middle stands on the sheet. */
export class StationPaint {
  private readonly beam = new Beam()
  private readonly gloom: Gloom
  private way = 0
  /* How many ways through there were when his lamp was last looked after. */
  private ways = 0

  /* How the rooms were lit in this picture, for what is painted after him. */
  seen: Within | null = null

  /* What stops the light of his lamp. */
  private readonly walled = (x: number, y: number): boolean => !inHollow(this.sheets.plan, x, y)

  constructor(private readonly sheets: Laid) {
    this.gloom = new Gloom(sheets)
  }

  /* Which way he looks with his lamp: to the pointer, or the way he goes. */
  look(dt: number, w: Walker, at: { x: number; y: number } | null, calm: boolean): void {
    this.gloom.step(dt, w, calm)
    const { x, y } = w.middle
    const to = at !== null && Math.hypot(at.x - x, at.y - y) > 14 ? Math.atan2(at.y - y, at.x - x) : w.left ? Math.PI - 0.12 : 0.12
    const d = Math.atan2(Math.sin(to - this.way), Math.cos(to - this.way))
    this.way += d * (1 - Math.exp(-dt * 6))
  }

  paint(s: Screen, X: number, Y: number, open: number, v: Shown): void {
    const { walker: w, sheets } = { walker: v.walker, sheets: this.sheets }
    sheets.lay(s, X, Y, open)
    const lamp = this.lampOf(w, v.faults)
    lamp.a *= v.shades
    this.seen = null
    /* The house of a yard has lamps of its own, and is painted by it. */
    const rooms = w.inside && sheets.plan.kind !== 'yard'
    const share = rooms ? this.beam.share : null
    if (rooms) {
      if (sheets.plan.doors.length !== this.ways) {
        this.ways = sheets.plan.doors.length
        this.beam.forget()
      }
      this.beam.cast(lamp.x, lamp.y, this.walled)
      this.beam.toward(this.way)
      this.gloom.forgets()
      shine(s, sheets.rooms, X, Y, lamp, share, sheets.seen)
    } else if (v.housed < 1) {
      shine(s, sheets.hull, X, Y, v.housed === 0 ? lamp : { ...lamp, a: lamp.a * (1 - v.housed) })
    }
    for (const k of v.lying) {
      if (this.outside(k)) {
        this.sprite(s, X, Y, k, 1, lamp, rooms ? DARKEN : LIGHTEN)
      }
    }
    if (open > 0) {
      this.within(s, X, Y, open, v, lamp, share)
    }
    if (sheets.plan.kind === 'husk' && open < 1) {
      paintBreath(s, X, Y, 1 - open, v.calm ? 0 : v.t)
    }
    if (v.small !== null) {
      paintSmall(s, X + v.small.x, Y + v.small.y, 0.4, 0)
    }
  }

  /* Struck, it is dim for a while. */
  private lampOf(w: Walker, faults: Faults | null): Lamp {
    const { x, y } = w.middle
    const at = { x: Math.floor(x + (w.left ? -HELM.x : HELM.x)), y: Math.floor(y + HELM.y), c: BEAM.c }
    return w.inside ? { ...at, z: HELM.inZ, r: BEAM.r, a: HELM.in * mix(1, STING.low, smooth(0, 1, faults?.harms.dim ?? 0)) } : { ...at, z: HELM.z, r: HELM.r, a: HELM.a }
  }

  private within(s: Screen, X: number, Y: number, open: number, v: Shown, lamp: Lamp, share: Share | null): void {
    this.gloom.lamp(s, X, Y, open, { t: v.t, calm: v.calm, burns: (v.faults?.unease.lamps ?? 1) * v.power })
    if (v.faults !== null) {
      paintFaults(s, X, Y, v.faults, { t: v.t, calm: v.calm, open })
    }
    this.seen = { open, lamp, share, dark: this.sheets.plan.gloom?.some((k) => inBox(k.room, v.walker.middle.x, v.walker.middle.y)) === true }
    v.old?.within(s, X, Y, this.seen)
    const { flutters } = this.gloom
    for (const k of [...v.loose.all, ...(flutters.y > -Infinity ? [flutters] : []), ...v.lying.filter((q) => !this.outside(q))]) {
      this.sprite(s, X, Y, k, open, lamp, share ?? DARKEN)
    }
    v.old?.over(s, X, Y, this.seen)
    const chart = v.lying.find((k) => k.is === 'chart')
    if (chart !== undefined) {
      paintGlass(s, X + chart.x, Y + chart.y, open, v.calm ? 0 : v.t)
    }
    const crumbs = v.faults?.crumbs ?? null
    crumbs?.paint(s, X, Y, { lamp, share, open })
    if (share !== null) {
      paintDust(s, X, Y, v.walker.on, { lamp, share, t: v.calm ? 0 : v.t, sunk: (x, y) => (crumbs !== null && inBox(crumbs.box, x, y) ? crumbs.sunk : null) })
    }
    paintCut(s, X, Y, this.sheets.plan, 0.42 * open)
  }

  private outside({ x, y }: Spot): boolean {
    return !inHollow(this.sheets.plan, x, y)
  }

  private sprite(s: Screen, X: number, Y: number, k: { is: Drawn; x: number; y: number; turn: number }, open: number, lamp: Lamp, share: Share): void {
    const x = Math.floor(k.x)
    const y = Math.floor(k.y)
    const p = spriteOf(k.is, k.turn)
    const mid = share(clamp(x - lamp.x, -lamp.r, lamp.r), clamp(y - lamp.y, -lamp.r, lamp.r), Math.hypot(x - lamp.x, y - lamp.y))
    /* In the dark room a thing is there only while his light is on it, or it has its own. */
    if (open >= 1 && (mid > 0 || BURNS[k.is] !== undefined || !this.gloom.has(x, y))) {
      laySprite(s, p, X + x, Y + y)
    }
    if (mid > 0) {
      shine(s, p, X + x, Y + y, { ...lamp, x: lamp.x - x, y: lamp.y - y, a: lamp.a * mid })
    }
  }
}
