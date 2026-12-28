import { clamp, mix, smooth, turnTo } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { paintLit, ringFor } from '../../dash/answer/paintAnswer'
import type { Guides } from '../../flight/first/firstWay'
import type { Flight } from '../../flight/flight'
import { rigPrepsOf } from '../../globes/rigPreps'
import { canLand } from '../../land/ground/groundWorld'
import type { Lore } from '../../lore/lore'
import type { World } from '../../system/storySystem'
import { clearOf } from '../../view/clear'
import { edgeOf } from '../../view/farLights'
import { emblem } from '../../wish/emblem'
import type { Shown } from '../../glint/onWorld'
import { isBerth, isFound, type Aim } from '../../wish/where/goal'
import { BEACON, SMALL } from './road.constants'
import { paintTips } from './tips'

/* Where on the picture a place of a world is seen, and the button of the star map. */
export interface Sights {
  place(w: World, cell: number): Shown | null
  /* The point of its rim that is nearest to one that is turned away. */
  rim(w: World, cell: number): Shown | null
  readonly map: { readonly x: number; readonly y: number }
}

/* The one ring in space: round what he wishes for, or round its light at the edge of the picture, which is larger the nearer it is. From when her flight is first his until he first stood on a ground that is a world that has one, and tips run toward it. */
export class Beacon implements Guides {
  private at: World | null = null
  private readonly share = new Soft(0, BEACON.eager)
  /* Her nose was turned onto the course, and she does not fly yet. */
  private readonly right = new Soft(0, BEACON.lights)
  private readonly grounds: readonly World[]
  private t = 0
  /* He flies her: she does not arrive, lie cold or hang at something. */
  private his = false
  /* Seconds she has been far nearer to another. */
  private other = 0
  /* What he wishes for, and what the ring is round: it goes from the one before it comes to the other. */
  aim: Aim | null = null
  private round: Exclude<Aim, 'ground'> | null = null
  /* How far a ring that opens round it once has come. */
  private flash = 1
  /* The ring of the landing stands on the place itself: the two are one. */
  joined = false
  /* Where it was painted last and how wide, while it is seen. */
  stands: { readonly x: number; readonly y: number; readonly r: number } | null = null

  constructor(private readonly flight: Flight, private readonly lore: Pick<Lore, 'times'>, private readonly calm: boolean, private readonly sights: Sights | null = null) {
    const { system } = flight
    flight.pilot.guide = this
    const firm = (w: World): boolean => canLand(rigPrepsOf(system)[w.id].prep)
    this.grounds = system.worlds.filter((w) => firm(w) && (w.parent === null || !firm(w.parent)))
  }

  get learns(): boolean {
    return this.lore.times('land') === 0
  }

  private get on(): boolean {
    return this.his && this.learns
  }

  /* The same world as `to`, also while she comes there without him. */
  get first(): World | null {
    return this.learns ? this.at : null
  }

  /* Her first way begins off this one, or the nearest to it that has a ground: she lies where she sees it. */
  starts(by: World): World {
    this.at = this.grounds.includes(by) ? by : this.nearest(by)
    return this.at ?? by
  }

  /* From rim to place, a planet before its moon. */
  private nearest({ x, y }: { x: number; y: number }): World | null {
    const off = (w: World): number => Math.max(0, Math.hypot(w.x - x, w.y - y) - w.r)
    return this.grounds.reduce<World | null>((k, w) => (k === null || off(w) < off(k) ? w : k), null)
  }

  /* Where to go first; null once he has been on a ground. */
  get to(): World | null {
    return this.on ? this.at : null
  }

  /* The world that is ringed. */
  get world(): World | null {
    return worldOf(this.wants)
  }

  /* Where that is in space, for one who has to go there. */
  get whither(): { x: number; y: number; r: number } | null {
    const { wants: k, flight: { system } } = this
    const w = worldOf(k)
    return w ?? (k === 'sun' ? { x: 0, y: 0, r: system.sunR } : k !== null && k !== 'map' && isBerth(k) ? { x: k.x, y: k.y, r: 0 } : null)
  }

  /* The place that is ringed, once it can be told on its disc. */
  private get place(): Shown | null {
    const { round: k, sights } = this
    const at = k === null || k === 'sun' || k === 'map' || !isFound(k) ? null : (sights?.place(k.world, k.cell) ?? null)
    return at !== null && at.r > 0 ? at : null
  }

  /* It is on the far side of its world: which way round. */
  private get side(): Shown | null {
    const { round: k, sights } = this
    return k === null || k === 'sun' || k === 'map' || !isFound(k) ? null : (sights?.rim(k.world, k.cell) ?? null)
  }

  private get over(): boolean {
    const { flight: { ship }, round } = this
    const k = worldOf(round)
    return k !== null && this.place === null && this.side === null && Math.hypot(ship.x - k.x, ship.y - k.y) < k.r * BEACON.over
  }

  /* On his first way any ground will do, unless what he wishes for lies elsewhere. */
  private get wants(): Exclude<Aim, 'ground'> | null {
    const { aim, at } = this
    return !this.his ? null : aim === 'ground' || (aim === null && this.on) ? at : aim
  }

  /* It answers him who asks where it is. */
  calls(): void {
    this.flash = 0
  }

  /* How far her nose is off a place, in either way round. */
  private nose(x: number, y: number): number {
    const { ship } = this.flight
    return Math.abs(turnTo(ship.heading, Math.atan2(y - ship.y, x - ship.x)))
  }

  /* The nearest at first, a planet before its moon. It stays with that one however he passes it and while her nose is on it, unless she is right `beside` another, and goes over only where he flies to another and is there for a while. */
  private seek(dt: number): void {
    const { ship } = this.flight
    const off = (w: World): number => Math.max(0, Math.hypot(w.x - ship.x, w.y - ship.y) - w.r)
    const best = this.nearest(ship)
    const stays = best === null || (this.at !== null && ((this.nose(this.at.x, this.at.y) < BEACON.right && off(best) > best.r * BEACON.beside) || off(best) >= off(this.at) * BEACON.nearer))
    this.other = stays ? 0 : this.other + dt
    if (!stays && (this.at === null || this.other > BEACON.long)) {
      this.at = best
      this.other = 0
    }
  }

  step(dt: number, his: boolean): void {
    this.his = his
    const seeks = his && (this.on || this.aim === 'ground')
    if (!seeks && this.aim === null && this.share.x === 0) {
      return
    }
    this.t += this.calm ? 0 : dt
    if (seeks) {
      this.seek(dt)
    }
    const { wants, flight: { pilot, ship } } = this
    if (this.round !== wants && this.share.x < 0.04) {
      this.round = wants
    }
    this.right.step(pilot.turns.stands ? 1 - ship.main.x : 0, dt)
    this.share.step(wants !== null && this.round === wants && !this.over ? 1 : 0, dt)
    this.flash = Math.min(1, this.flash + dt / BEACON.flashS)
  }

  /* So large the world stands at the edge, the larger the nearer it is. */
  private sizeAt(far: number): number {
    return Math.round(mix(SMALL.near, SMALL.far, smooth(BEACON.next, BEACON.afar, far)))
  }

  /* The ringed world as it is drawn at the edge of the picture. */
  get small(): { world: World; x: number; y: number; r: number } | null {
    const { lies, share } = this
    const world = worldOf(this.round)
    return world === null || lies === null || lies.far === null || share.x * (1 - this.flight.lens.all) < 0.5 ? null : { world, x: lies.x, y: lies.y, r: this.sizeAt(lies.far) }
  }

  /* Its middle in the picture and its size there; `far`: it is out of it, and so many pictures off. */
  private get lies(): { x: number; y: number; r: number; far: number | null } | null {
    const { round: k, flight: { lens, far, system } } = this
    if (k === null) {
      return null
    }
    if (isBerth(k)) {
      const { x: i, y: j } = lens.aside(k.x, k.y)
      const all = k.about(lens.z)
      const [x, y, r] = [lens.x(all.x) + i, lens.y(all.y) + j, all.r]
      const out = x < 0 || y < 0 || x > lens.w || y > lens.h
      return out ? { ...edgeOf(lens, x, y, SMALL.in + BEACON.edge), r: 0, far: Math.hypot(x - lens.w / 2, y - lens.h / 2) / lens.w } : { x, y, r, far: null }
    }
    if (k === 'map') {
      return this.sights === null ? null : { ...this.sights.map, r: BEACON.map, far: null }
    }
    const place = this.place ?? this.side
    if (place !== null && lens.all < 0.5) {
      return { x: place.x, y: place.y, r: BEACON.place, far: null }
    }
    const w = worldOf(k)
    const light = far.of(w)
    if (light !== null) {
      const far = (light.far * lens.z) / lens.w
      const inward = SMALL.in + this.sizeAt(far)
      return { ...clearOf(lens, light.x, light.y, inward), r: 0, far }
    }
    return w === null ? { x: lens.x(0), y: lens.y(0), r: system.sunR * lens.sun * lens.z, far: null } : { x: lens.wx(w), y: lens.wy(w), r: lens.wr(w), far: null }
  }

  /* In the view of the whole system the ring is on the world itself. */
  paint(s: Screen, sill: number): void {
    const { flight: { lens, ship }, lies, on, place } = this
    /* From so far out a place is its world, and nothing lies out of the picture. */
    const a = clamp(this.share.x) * sill * (lies?.far === null ? 1 : 1 - lens.all)
    this.stands = null
    if (lies === null || a < 0.03 || (this.joined && place !== null)) {
      return
    }
    const { x, y, far } = lies
    const { flash } = this
    const drawn = far !== null && worldOf(this.round) !== null
    const r = far === null ? lies.r : drawn ? this.sizeAt(far) : BEACON.edge * (1 - smooth(BEACON.next, BEACON.afar, far))
    this.stands = { x, y, r: ringFor(r) }
    paintLit(s, [{ x, y: y - r, r }], this.t, a, place !== null || this.side !== null)
    if (flash < 1) {
      const opens = r + (this.calm ? BEACON.opens / 2 : BEACON.opens * flash)
      paintLit(s, [{ x, y: y - opens, r: opens }], this.t, a * smooth(1, 0.4, flash), true)
    }
    if (far !== null && this.round !== null && isBerth(this.round)) {
      emblem(s, { own: 'lamp' }, x, y, a)
    }
    if (on) {
      const right = this.right.x
      const off = smooth(BEACON.right, BEACON.wrong, this.nose(ship.x + (x - lens.px), ship.y + (y - lens.py)))
      paintTips(s, lens, { x, y }, { off: far === null ? r + BEACON.off : null, a: a * (1 - lens.all) * mix(BEACON.dim, 1, Math.max(off, right)), hers: off > 0.5 || right > 0.5, full: right, t: this.calm ? null : this.t })
    }
  }
}

/* The world itself, or the one a place is on. */
const worldOf = (k: Exclude<Aim, 'ground'> | null): World | null => (k === null || k === 'sun' || k === 'map' || isBerth(k) ? null : isFound(k) ? k.world : k)
