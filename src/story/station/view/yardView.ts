import { YardLife } from '../alive/yardLife'
import { bayer, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { COLD_BEAD, GAP } from '../../hands/things/inks.constants'
import { LIT } from '../look/yard/house.constants'
import { CRANE_BOX, layCrane } from '../look/yard/crane'
import { Flag } from '../look/yard/flag'
import { paintGlows } from '../look/yard/glows'
import { layAt, LoosePlates } from '../look/yard/loose'
import { People } from '../look/yard/people'
import { Veil } from '../look/yard/veil'
import type { Plate } from '../look/plate'
import type { Spot } from '../plans/plan'
import { paintHerPanes } from '../ships/panes'
import { Leaving } from '../yard/leaving'
import { NEARS, WAY_IN } from '../lock/lock.constants'
import { paintMouth, paintSign } from '../lock/wayIn'
import { HomeView } from '../within/homeView'
import { painted, Piece } from '../yard/piece'
import type { Yard } from '../yard/yard'
import { CRANE, PLATE, SEATS } from '../yard/yard.constants'
import { Faraway } from './faraway'

const CORD: RGB = [150, 160, 190]
const CABLE: RGB = [108, 117, 144]
const HOOK: RGB = [217, 164, 65]
const SEAT: RGB = [255, 214, 150]
const FLAME: RGB = [255, 250, 226]
const HEAT: RGB = [255, 170, 80]
const BLUE: RGB = [150, 205, 255]
const FIRE: RGB = [176, 214, 255]

/* From white over gold to silver, as a bead cools. */
const beadInk = (h: number): RGB => (h > 0.6 ? [255, mix(214, 252, (h - 0.6) / 0.4), mix(120, 236, (h - 0.6) / 0.4)] : h > 0.25 ? [250, mix(110, 214, (h - 0.25) / 0.35), 70] : COLD_BEAD)

/* All that moves and shines about a living yard, at any size. X, Y is where its middle stands in the picture, `g` how large it is there. */
export class YardView {
  private readonly people: People
  private readonly flag: Flag
  private readonly crane = new Piece({ box: CRANE_BOX })
  private readonly craneFar = new Faraway(this.crane, true)
  private readonly loose = new LoosePlates()
  private readonly veil = new Veil()
  private readonly life: YardLife
  readonly rooms: HomeView
  private lone: { seat: number; p: Plate; cells: Uint32Array } | null = null

  constructor(private readonly yard: Yard, private readonly calm: boolean) {
    const { look: { dyes, sign } } = yard
    this.people = new People(dyes)
    this.flag = new Flag(dyes, sign)
    this.life = new YardLife(dyes, calm)
    this.rooms = new HomeView(yard.home, dyes, sign)
  }

  *make(sun: Spot): Generator<void> {
    yield* this.crane.make(sun, [], (p) => layCrane(p, this.yard.look.dyes))
    yield* this.craneFar.make()
    yield* this.life.make(sun)
    yield* this.rooms.make()
  }

  /* The wheel, what passes far off, and a ship that has gone out of the slip: behind all of it. */
  behind(s: Screen, X: number, Y: number, g: number): void {
    const { leaving } = this.yard
    this.life.behind(s, X, Y, g, this.yard.t)
    if (leaving?.out === true) {
      this.ship(s, X, Y, g, leaving)
    }
  }

  private ship(s: Screen, X: number, Y: number, g: number, leaving: Leaving): void {
    const { x, y, k } = leaving.at
    const z = g * k
    const [cx, cy] = [X + x * g, Y + y * g]
    const [sx, sy] = [cx - Leaving.middle.x * z, cy - Leaving.middle.y * z]
    const [rx, ry] = [Math.round(sx), Math.round(sy)]
    if (z === 1) {
      leaving.ship.lay(s, rx, ry)
    } else {
      leaving.shipFar.paint(s, rx, ry, z, 1)
    }
    if (z > 0.06) {
      paintHerPanes(s, leaving.look, rx, ry, z)
    }
    const { burns, look: { make: how } } = leaving
    for (const at of z > 0.05 ? how.burns : how.burns.slice(0, 1)) {
      const [i, j] = [sx + at.x * z, sy + at.y * z]
      s.glow(i, j, 3 + 90 * z * at.k, FIRE, 0.75 * burns, 6)
      s.glow(i, j, 1.5 + 34 * z * at.k, FLAME, 0.8 * burns, 4)
    }
    if (z < 0.05) {
      s.glow(cx, cy, 5, FIRE, 0.7 * burns, 4)
      s.ink(cx, cy, FLAME, Math.min(1, burns * 1.2))
    }
  }

  /* Over the yard as it is painted: a ship on her way out behind the posts, the crane, the folk, the flag, what shines, and the plate he is busy with. */
  over(s: Screen, X: number, Y: number, g: number, him: Spot | null): void {
    const { yard, yard: { leaving, look, folk, t } } = this
    if (leaving?.loose === true && !leaving.out) {
      this.ship(s, X, Y, g, leaving)
      if (g === 1) {
        leaving.posts.lay(s, X, Y)
      } else {
        leaving.postsFar.paint(s, X, Y, g, 1)
      }
    }
    paintGlows(s, leaving?.loose === true ? { ...look, hull: yard.hull } : look, X, Y, g, this.calm ? 0 : t)
    this.life.over(s, X, Y, g, t)
    this.veil.take(s, yard.sheets.veil, X, Y, g)
    if (g > 0.25) {
      this.lift(s, X, Y, g)
      this.sits(s, X, Y, g)
      if (him !== null) {
        this.seats(s, X, Y, g, him)
        this.towed(s, X, Y, g, him)
      }
      folk.all.forEach((one) => this.people.paint(s, one, X, Y, g))
      folk.all.forEach((one) => {
        if (one.arc && leaving?.t == null) {
          this.people.arc(s, one, X, Y, g)
        }
      })
    }
    this.flag.paint(s, X, Y, g, this.calm ? 0 : t)
    yard.clamp.paint(s, X, Y, g)
    if (g === 1) {
      paintSign(s, X, Y, look.dyes, { near: him === null ? 0 : smooth(NEARS.from, NEARS.to, Math.abs(him.x - NEARS.x)), t: this.calm ? 0 : t, at: WAY_IN })
      paintMouth(s, X, Y, yard.home.lock.outer)
      this.rooms.paint(s, X, Y, this.calm, him)
    }
  }

  /* What stands before all who are on her back, once more over them: the last call of each picture, after he is painted. */
  before(s: Screen): void {
    this.veil.put(s)
  }

  /* The crane, and what hangs in it. */
  private lift(s: Screen, X: number, Y: number, g: number): void {
    const { crane } = this.yard
    if (!this.crane.ready) {
      return
    }
    const { x, y } = crane.hook
    const [hx, hy] = [Math.round(X + x * g), Math.round(Y + y * g)]
    s.stroke(hx, Y + (CRANE.up - 8) * g, hx, hy, CABLE)
    if (g === 1) {
      this.crane.lay(s, X + Math.round(crane.x), Y)
      for (let k = 0; k < 9; k++) {
        s.ink(hx + (k < 5 ? 0 : k < 8 ? 5 - k : -3), hy + Math.min(k, 6) + (k > 7 ? -2 : 0), HOOK)
      }
    } else {
      this.craneFar.paint(s, Math.round(X + crane.x * g), Y, g, 1)
    }
    if (crane.loaded) {
      const cy = Y + (y + CRANE.cord) * g
      for (const side of [-1, 1]) {
        s.stroke(hx, hy + 6 * g, hx + side * (PLATE.wide - 3) * g, cy - (PLATE.high - 3) * g, CABLE)
      }
      layAt(s, this.loose.at(0), hx, cy, g)
    }
  }

  /* A plate that sits, or was just made fast, as long as it is not painted with all the rest. */
  private sits(s: Screen, X: number, Y: number, g: number): void {
    const { yard: { plates: { rim }, fresh } } = this
    const seat = rim?.seat ?? fresh
    if (seat === null) {
      this.lone = null
      return
    }
    if (this.lone?.seat !== seat) {
      this.lone = this.alone(seat)
    }
    layAt(s, this.lone.p, X, Y, g)
  }

  private alone(seat: number): { seat: number; p: Plate; cells: Uint32Array } {
    const { yard: { look, sun } } = this
    const { x0, x1, top, foot } = look.make.seat(seat)
    const from = Math.floor(Math.min(top(x0), top(x1 - 1)))
    const steps = painted({ left: x0, top: from, w: x1 - x0, h: Math.ceil(Math.max(foot(x0), foot(x1 - 1))) - from + 1 }, sun, LIT, function* one(q) { look.make.lone(q, seat) })
    let step = steps.next()
    while (step.done !== true) {
      step = steps.next()
    }
    const { p, cells } = step.value
    p.lit.set(cells)
    return { seat, p, cells }
  }

  /* Where a plate is wanted, while he has one with him: its edge, drawn thin and dim. */
  private seats(s: Screen, X: number, Y: number, g: number, him: Spot): void {
    const { yard, yard: { plates: { towed }, t } } = this
    if (towed === null) {
      return
    }
    const off = (k: number): number => Math.abs(yard.how.seat(k).x0 + PLATE.wide - him.x)
    const near = [...yard.seats].filter((k) => off(k) < SEATS.near).sort((a, b) => off(a) - off(b)).slice(0, SEATS.shown)
    near.forEach((k, n) => {
      const { x0, x1, top, foot } = yard.how.seat(k)
      const a = (n === 0 ? 0.75 : 0.4) * (this.calm ? 1 : 0.8 + 0.2 * Math.sin(t * 1.6))
      const dot = (x: number, y: number): void => {
        if ((Math.round(x + y) & 3) < 2) {
          s.ink(X + x * g, Y + Math.round(y) * g, SEAT, a)
        }
      }
      for (let x = x0; x < x1; x++) {
        dot(x, top(x) + 1)
        dot(x, foot(x))
      }
      for (const x of [x0, x1 - 1]) {
        for (let y = top(x); y < foot(x); y++) {
          dot(x, y)
        }
      }
    })
  }

  /* His plate on its cord, behind him. */
  private towed(s: Screen, X: number, Y: number, g: number, him: Spot): void {
    const { yard: { plates: { towed, going } }, loose } = this
    const k = towed ?? going
    if (k === null) {
      return
    }
    layAt(s, loose.at(k.turn), Math.round(X + k.x * g), Math.round(Y + k.y * g), g)
    if (towed !== null) {
      s.stroke(X + him.x * g, Y + him.y * g, X + towed.x * g, Y + towed.y * g, CORD, 0.7)
    }
  }

  /* What he has in hand, before him and all else: the gap he closes, the flame and its sparks. Cell for cell. */
  hand(s: Screen, X: number, Y: number, him: Spot, left: boolean): void {
    const { yard: { plates: { rim }, weld } } = this
    this.before(s)
    this.rooms.hand(s, X, Y, him, left)
    if (rim !== null) {
      this.gap(s, X, Y)
    }
    if (weld.from !== null) {
      s.stroke(X + weld.from.x, Y + weld.from.y - 2, X + him.x, Y + him.y, CORD, 0.8)
    }
    for (const q of weld.sparks) {
      s.ink(X + q.x, Y + q.y, q.left > 0.4 ? FLAME : HEAT, Math.min(1, q.left * 3))
    }
    const { flame } = weld
    if (flame !== null) {
      s.stroke(X + him.x, Y + him.y + 1, X + flame.x, Y + flame.y, CORD, 0.5)
      s.glow(X + flame.x, Y + flame.y, 26, flame.hot ? HEAT : BLUE, 0.7, 6)
      s.glow(X + flame.x, Y + flame.y, 7, FLAME, 0.9, 4)
    }
  }

  private gap(s: Screen, X: number, Y: number): void {
    const { yard: { plates: { rim }, t } } = this
    rim?.way.forEach(({ x, y }, n) => {
      const h = rim.bead[n]
      const [i, j] = [X + x, Y + y]
      if (h === 0) {
        s.ink(i, j, GAP)
        s.ink(i + 1, j, GAP, 0.8)
        s.add(i, j, 255, 110, 50, 0.55 + (this.calm ? 0 : 0.2 * Math.sin(t * 3 + n * 0.12)))
        return
      }
      const c = beadInk(h)
      s.ink(i, j, c)
      s.ink(i + 1, j, c, 0.6)
      if (h > 0.3 && bayer(i, j) < h) {
        s.add(i, j - 1, 255, 170, 80, 0.35 * h)
        s.add(i - 1, j, 255, 170, 80, 0.35 * h)
      }
    })
  }
}
