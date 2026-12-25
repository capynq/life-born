import { Flag, Kind } from '../sim/bodies'
import type { SimEvent } from '../engine/events'
import { stepPairMotion } from '../render/pairMotion'
import { lodGrow } from '../render/closeup'
import { systemCollectRadiusPx } from '../render/sceneMath'
import { HALO_TABLE_PX } from '../render/star.constants'
import { partedShare } from '../render/pairPlace'
import { newPairNow, pairOpenAt, placePair, type PairNow, type PairsNow } from '../render/pairNow'
import { COMPANION_SALT } from '../render/pairs'
import type { Point } from '../render/planetGeometry'
import type { Ghost, Stray } from '../render/strays'
import type { BodyView } from '../render/view'
import type { Camera } from '../render/camera'
import { drawnOrbitRadius } from '../systems'
import { livingIsB, pairAt, stageOfCode } from '../systems/pairDisplay'
import { leadSunOf, pairStarOf, type PairBody, type SunIndex } from '../systems/pairStars'
import { KEPT_SPARE, MAP_REST_TICKS, PAIR_REACH_MOST } from './pairBook.constants'
import { PairEnds, type Beside } from './pairEnds'

/* A view whose places the page owns, so a pair may be moved in it. */
export interface OwnView extends BodyView {
  x: Float64Array
  y: Float64Array
}

export interface PairTick {
  seed: number
  /* The planets' clock and the wall seconds since the last tick. */
  t: number
  wall: number
  still: boolean
  /* The chosen body, followed even off the screen, -1 for none. */
  chosen: number
}

interface Held extends PairNow {
  stage: number
  tick: number
  /* The pair's own body in the last view. */
  bodyX: number
  bodyY: number
  /* The share of the way between its stars that it showed. */
  share: number
  body: PairBody
}

export interface Passing {
  id: number
  to: number
  at: SunIndex
}

/* The one owner of where the stars of every pair are (LB-137). Stepped once a frame, ahead of the camera and of the copy the pointer reads: it moves each pair in the frame's view to the middle of its planets' paths, so all that asks the view for a host's place (worlds, belts, craft, tags, crowns, swarms, the follow, the close-up) has the right one, and the view carries it for those that draw or point at a single star. */
export class PairBook implements PairsNow {
  private readonly held = new Map<number, Held>()
  private readonly ends = new PairEnds()
  /* The chosen body while it is a pair, on screen or not. */
  private chosen: { id: number; lead: SunIndex } | null = null
  private tick = 0
  private t = Number.NaN
  private period = 0
  zoom = 0
  span = 0
  /* What the event last noted made of a pair that is now one body under another id: that body starts where the star `at` was. */
  passing: Passing | null = null

  get strays(): ReadonlyMap<number, Stray> {
    return this.ends.strays
  }

  get gone(): readonly Ghost[] {
    return this.ends.gone
  }

  of(id: number): PairNow | undefined {
    const now = this.held.get(id)
    return now === undefined || now.tick !== this.tick ? undefined : now
  }

  step(view: OwnView, camera: Pick<Camera, 'zoom' | 'worldToScreenX' | 'worldToScreenY' | 'viewW' | 'viewH' | 'period'>, k: PairTick): void {
    const { zoom } = camera
    this.zoom = zoom
    this.span = Math.min(camera.viewW, camera.viewH)
    this.period = camera.period
    const { id, pairStage, pairSep, pairMassA, pairMassB } = view
    const was = this.tick++
    this.ends.step(view, k.wall, k.t !== this.t, k.still, camera.period)
    this.chosen = null
    const from = Number.isNaN(this.t) ? k.t : this.t
    this.t = k.t
    view.pairs = this
    if (id === undefined || pairStage === undefined || pairSep === undefined) {
      return
    }
    const step = { t: k.t, wall: k.wall, open: pairOpenAt(zoom), still: k.still, from }
    let seen = 0
    /* A system is followed from where its worlds begin to be drawn, so none of it steps as it comes into view. */
    const own = systemCollectRadiusPx(zoom) + HALO_TABLE_PX * lodGrow(zoom)
    for (let i = 0; i < view.count; i++) {
      if (!(pairStage[i] > 0) || view.kind[i] !== Kind.Star) {
        continue
      }
      if (id[i] === k.chosen) {
        this.chosen = { id: id[i], lead: livingIsB({ stage: stageOfCode(pairStage[i]) }) ? 1 : 0 }
      }
      if (view.radius[i] * zoom < 1) {
        continue
      }
      const pad = PAIR_REACH_MOST * drawnOrbitRadius(pairSep[i]) * zoom + own
      const x = camera.worldToScreenX(view.x[i])
      const y = camera.worldToScreenY(view.y[i])
      if (id[i] !== k.chosen && (x < -pad || y < -pad || x > camera.viewW + pad || y > camera.viewH + pad)) {
        continue
      }
      let now = this.held.get(id[i])
      const same = now !== undefined && now.stage === pairStage[i] && now.pair.mA === pairMassA?.[i] && now.pair.mB === pairMassB?.[i] && now.pair.sep === pairSep[i]
      const read = same && now !== undefined ? now.pair : pairAt(k.seed, view, i, id[i])
      if (read === null) {
        continue
      }
      if (now === undefined || now.tick !== was) {
        now = { ...newPairNow(id[i], read, k.t, step.open > 0), tick: 0, stage: pairStage[i], bodyX: 0, bodyY: 0, share: 1, body: { age: 0, life: 0, giant: false } }
        this.held.set(id[i], now)
      } else if (same && step.open === 0 && now.motion.settled && ((id[i] + this.tick) & (MAP_REST_TICKS - 1)) !== 0) {
        now.motion.asleep = true
      } else {
        now.pair = read
        now.stage = pairStage[i]
        stepPairMotion(now.motion, read, step)
        now.at = Number.NaN
      }
      now.tick = this.tick
      seen++
      placePair(now, view, i, zoom, k.seed)
      const share = partedShare(view, i, zoom)
      now.dx = now.places.cx * share
      now.dy = now.places.cy * share
      now.share = share
      now.bodyX = view.x[i]
      now.bodyY = view.y[i]
      now.body.age = view.age?.[i] ?? 0
      now.body.life = view.life?.[i] ?? 0
      now.body.giant = ((view.flags?.[i] ?? 0) & Flag.Giant) !== 0
      view.x[i] += now.dx
      view.y[i] += now.dy
    }
    if (this.held.size > 2 * seen + KEPT_SPARE) {
      for (const [key, now] of this.held) {
        if (now.tick !== this.tick) {
          this.held.delete(key)
        }
      }
    }
  }

  /* Where in the world a star of a pair was last drawn. */
  private lastOf(id: number, sun: SunIndex): Point | undefined {
    const now = this.shown(id)
    if (now === undefined || now.discs.b === 0) {
      return undefined
    }
    const { places: at, bodyX, bodyY, share } = now
    return sun === 0 ? { x: bodyX + at.ax * share, y: bodyY + at.ay * share } : { x: bodyX + at.bx * share, y: bodyY + at.by * share }
  }

  /* A world torn from its star, which sets out from where in the world it was drawn: beside `host`, so far from it, where that star lives on. */
  setOut(id: number, at: Point, host: Beside | null): void {
    const now = host === null ? undefined : this.shown(host.id)
    this.ends.leave(id, { star: at, middle: at, beside: host === null ? undefined : { id: host.id, x: host.x + (now?.dx ?? 0), y: host.y + (now?.dy ?? 0) } })
  }

  private shown(id: number): Held | undefined {
    const now = this.held.get(id)
    return now === undefined || now.tick !== this.tick ? undefined : now
  }

  /* The middle its worlds were drawn round. */
  private middleOf(id: number): Point | undefined {
    const now = this.shown(id)
    return now && { x: now.bodyX + now.dx, y: now.bodyY + now.dy }
  }

  private ghostOf(id: number, sun: SunIndex): Ghost[] {
    const now = this.shown(id)
    const from = this.lastOf(id, sun)
    if (now === undefined || from === undefined) {
      return []
    }
    const { mass, dwarf, age, cooled } = pairStarOf(now.pair, sun, now.body)
    const giant = now.discs.giant && leadSunOf(now.pair) === sun
    return [{ id: sun === 0 ? id : id ^ COMPANION_SALT, sun, mass, age: dwarf ? cooled : age, dwarf, giant, disc: sun === 0 ? now.discs.a : now.discs.b, dx: from.x, dy: from.y }]
  }

  /* A pair that ends: each of its stars, and what a dead one left, go on from where they stood, wherever the sim sets them down, and its worlds from where they were; a burst is where its star was drawn, not where the sim, some steps ahead of the picture, has it. */
  note(event: SimEvent): SimEvent {
    this.passing = null
    switch (event.type) {
      case 'starDied':
        return event.which === undefined ? this.lastDeath(event) : this.firstDeath(event, event.which)
      case 'pairBroken': {
        /* A supernova throws the worlds out; after a Type Ia they go over to the star that is left. */
        const star = this.lastOf(event.id, event.lost === 0 ? 1 : 0)
        this.ends.leave(event.id, { star, middle: event.cause === 'supernova' ? star : this.middleOf(event.id) })
        this.forget(event.id)
        return event
      }
      case 'typeIa':
      case 'nova':
        return { ...event, ...this.lastOf(event.id, 0) }
      case 'starCollision':
        this.meeting(event)
        return event
      case 'blackHoleCapture':
        this.ends.leave(event.holeId, { ghosts: this.bothOf(event.starId).map((g) => ({ ...g, lost: true })) })
        return event
      default:
        return event
    }
  }

  /* The pair is over: what is left of it can die in the same frame, and that is its own death, not the pair's second. */
  private forget(id: number): void {
    this.held.delete(id)
    if (this.chosen?.id === id) {
      this.chosen = null
    }
  }

  private bothOf(id: number): Ghost[] {
    return [...this.ghostOf(id, 0), ...this.ghostOf(id, 1)]
  }

  private firstDeath(event: SimEvent & { type: 'starDied' }, which: SunIndex): SimEvent {
    const star = this.lastOf(event.id, which)
    if (event.remnantId !== event.id) {
      this.ends.leave(event.remnantId, { star, middle: star })
    }
    return { ...event, ...star }
  }

  /* The other star is a dwarf by now, and the sim makes one body of the two (stellarEvolution collapse), with no word of a pair. That body starts where the star died, and the dwarf, with the worlds that went round it, goes over to it. */
  private lastDeath(event: SimEvent & { type: 'starDied' }): SimEvent {
    const lead = this.leadOf(event.id)
    if (lead === null) {
      return event
    }
    const { id, remnantId } = event
    const star = this.lastOf(id, lead)
    this.ends.leave(remnantId, { star, middle: this.middleOf(id), ghosts: this.ghostOf(id, lead === 0 ? 1 : 0) })
    this.passing = { id, to: remnantId, at: lead }
    return { ...event, ...star }
  }

  /* Two bodies ran into each other: the heavier, with its worlds, is what is left, if anything but dust is. */
  private meeting({ x, y, aId, bId, heavyId, remnantId }: SimEvent & { type: 'starCollision' }): void {
    if (remnantId < 0) {
      this.ends.vanish(x, y, [...this.bothOf(aId), ...this.bothOf(bId)], this.period)
      return
    }
    const lead = this.leadOf(heavyId)
    const other = this.bothOf(heavyId === aId ? bId : aId)
    if (lead === null) {
      this.ends.leave(remnantId, { ghosts: other })
      return
    }
    this.ends.leave(remnantId, { star: this.lastOf(heavyId, lead), middle: this.middleOf(heavyId), ghosts: [...this.ghostOf(heavyId, lead === 0 ? 1 : 0), ...other] })
    this.passing = { id: heavyId, to: remnantId, at: lead }
  }

  /* The star that shines in a pair on screen or chosen, null for no pair. */
  private leadOf(id: number): SunIndex | null {
    const now = this.shown(id)
    return now !== undefined ? leadSunOf(now.pair) : this.chosen?.id === id ? this.chosen.lead : null
  }
}
