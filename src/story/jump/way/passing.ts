import { clamp, hash, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { inkOf, paintBody, sizeOf } from '../../map/suns'
import { SUN } from '../../map/map.constants'
import type { Light } from '../../map/stars/reach'
import { AHEAD, BEHIND, FAINT, PASSING, TAIL } from '../jump.constants'

/* Something that shines beside the way: how far along it and how far off, in ways, to which side, and how it looks. */
interface Beside {
  along: number
  off: number
  side: 1 | -1
  ink: RGB
  r: number
  bright: number
  /* The real star it is, if it is one. */
  star: Light | null
}

/* How the picture holds the way: she lies at x, y; before her it reaches so far, behind her so far, to the sides so far, in cells. */
export interface Rush {
  x: number
  y: number
  way: number
  ahead: number
  behind: number
  aside: number
}

/* One moment of the leap. `rush` 0 to 1: how far the picture is the leap's own; before and after it is the map, where `on` has the star. */
export interface Moment {
  rush: number
  how: Rush
  gone: number
  pace: number
  /* How much farther she would be if the years outside had not kept her: the faint ones went on by, and are never seen to come back. */
  more: number
  on(star: Light): { x: number; y: number }
}

/* She lies in the middle of the picture; her way ends where it still shows both suns. */
export function rushOf(x: number, y: number, way: number, w: number, h: number): Rush {
  const c = Math.cos(way)
  const n = Math.sin(way)
  const reach = (i: number, j: number): number => Math.min((i > 0 ? w - x - PASSING.edge : x - PASSING.edge) / Math.max(1e-6, Math.abs(i)), (j > 0 ? h - y - PASSING.dash : y - PASSING.edge) / Math.max(1e-6, Math.abs(j)))
  const side = Math.min(w / 2 / Math.max(1e-6, Math.abs(n)), h / 2 / Math.max(1e-6, Math.abs(c)))
  return { x, y, way, ahead: reach(c, n), behind: reach(-c, -n), aside: side * PASSING.rim }
}

/* Whether all from one spot to the other, and so far round it, lies off the picture on one side. */
const beyond = ({ w, h }: Screen, a: { x: number; y: number }, b: { x: number; y: number }, round: number): boolean =>
  Math.max(a.x, b.x) < -round || Math.max(a.y, b.y) < -round || Math.min(a.x, b.x) > w + round || Math.min(a.y, b.y) > h + round

/* The space between the two stars as she sees it: each star stands where it truly does, so it comes up before her, passes at its own moment on its own side, a near one fast and a far one slowly, and falls behind. */
export class Passing {
  private readonly all: Beside[] = []

  /* `units`: how long the way is. */
  constructor(lights: readonly Light[], to: Light, way: number, units: number) {
    const c = Math.cos(way)
    const n = Math.sin(way)
    const period = units / Math.max(1e-9, Math.hypot(to.du, to.dv))
    const one = Math.max(1, units)
    const reach = Math.max(PASSING.least / one, PASSING.wide)
    for (const star of lights) {
      const along = ((star.du * c + star.dv * n) * period) / one
      const across = ((-star.du * n + star.dv * c) * period) / one
      if (star.id !== to.id && Math.abs(across) < reach) {
        this.all.push({ along, off: Math.abs(across), side: across < 0 ? -1 : 1, ink: inkOf(star), r: sizeOf(star), bright: 1, star })
      }
    }
    this.all.sort((a, b) => a.off - b.off)
    this.faint()
  }

  /* Each star the game holds stands for many: the nearest ones' faint kin lie along the way in their colours. */
  private faint(): void {
    for (const { ink, side, star } of this.all.slice(0, FAINT.of)) {
      const id = star?.id ?? 0
      for (let k = 0; k < FAINT.each; k++) {
        const s = k % 3 === 0 ? (-side as 1 | -1) : side
        const off = 0.02 + FAINT.off * hash(id + k * 977, 72) ** 1.6
        const seen = this.seenFor(off)
        this.all.push({ along: mix(-seen, 1 + seen, hash(id + k * 977, 71)), off, side: s, ink, r: 0, bright: 0.35 + 0.65 * hash(id + k * 977, 73), star: null })
      }
    }
  }

  /* So much of the way one so far off is in the picture before her, and as much behind: a far one goes by slowly. */
  private seenFor(off: number): number {
    return PASSING.seen * (1 + off * PASSING.slow)
  }

  /* Where one is when so much of the way is behind her: 1 at the sun before her, -1 at the one behind. */
  private place(b: Beside, gone: number, more: number): number {
    const seen = this.seenFor(b.off)
    const span = 1 + 2 * seen
    const along = b.star === null && more > 0 ? ((((b.along + seen - more) % span) + span) % span) - seen : b.along
    return (along - gone) / seen
  }

  /* All goes by beside her, a little closer to the way toward both its ends. */
  private spot(b: Beside, place: number, { x, y, way, ahead, behind, aside }: Rush): { x: number; y: number } {
    const c = Math.cos(way)
    const n = Math.sin(way)
    const along = place * (place > 0 ? ahead : behind)
    const across = b.side * (PASSING.gap + aside * (b.off / (b.off + PASSING.near))) * (1 - PASSING.closes * smooth(0, 1.2, Math.abs(place)))
    return { x: x + c * along - n * across, y: y + n * along + c * across }
  }

  paint(s: Screen, { rush, how, gone, pace, more, on }: Moment): void {
    for (const b of this.all) {
      const place = this.place(b, gone, more)
      if (b.star === null && Math.abs(place) > PASSING.ends) {
        continue
      }
      const sky = this.spot(b, place, how)
      const was = this.spot(b, this.place(b, gone, more) + (TAIL.way * pace) / this.seenFor(b.off), how)
      const thin = 1 - smooth(1, PASSING.ends, Math.abs(place))
      if (b.star === null) {
        if (beyond(s, sky, was, 1)) {
          continue
        }
        const ink = this.shifted(b.ink, place, rush * pace)
        this.thread(s, sky, was, ink, FAINT.bright * b.bright * thin * rush, 1)
        continue
      }
      const at = on(b.star)
      const x = mix(at.x, sky.x, rush)
      const y = mix(at.y, sky.y, rush)
      const near = PASSING.near / (b.off + PASSING.near)
      const a = mix(0.62, thin, rush)
      const tail = { x: x + (was.x - sky.x) * rush, y: y + (was.y - sky.y) * rush }
      const glow = b.r * 2 + 4 + 8 * near * rush
      if (beyond(s, { x, y }, tail, glow)) {
        continue
      }
      const ink = this.shifted(b.ink, place, rush * pace)
      this.thread(s, { x, y }, tail, ink, a * 0.8 * rush, near > 0.3 ? TAIL.thick : 2)
      s.glow(x, y, glow, ink, 0.4 * a, 5)
      paintBody(s, x, y, b.r * mix(SUN.shut, 0.5 + 0.7 * near, rush), ink, a)
    }
  }

  private shifted(c: RGB, place: number, much: number): RGB {
    const to = place > 0 ? AHEAD : BEHIND
    const f = Math.min(1, Math.abs(place)) * PASSING.shifts * clamp(much)
    return [mix(c[0], to[0], f), mix(c[1], to[1], f), mix(c[2], to[2], f)]
  }

  /* A line of light from where it is to where it was, thinning out. */
  private thread(s: Screen, from: { x: number; y: number }, to: { x: number; y: number }, ink: RGB, a: number, thick: number): void {
    const long = Math.hypot(to.x - from.x, to.y - from.y)
    const n = Math.max(1, Math.round(Math.min(TAIL.most, long)))
    if (a < 0.02) {
      return
    }
    const c = (to.x - from.x) / Math.max(1, long)
    const e = (to.y - from.y) / Math.max(1, long)
    const flat = Math.abs(c) > Math.abs(e)
    for (let q = 0; q < thick; q++) {
      const aside = q === 0 ? 0 : q === 1 ? 1 : -1
      for (let k = 0; k < n; k++) {
        const f = 1 - k / n
        s.add(from.x + c * k + (flat ? 0 : aside), from.y + e * k + (flat ? aside : 0), ink[0], ink[1], ink[2], a * f * (q === 0 ? 1 : 0.4 * f))
      }
    }
  }
}
