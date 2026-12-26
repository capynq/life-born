import { clamp, hash } from '../../../base/math'
import type { Plate } from '../../look/plate'
import { barIn } from '../../look/yard/clip'
import { SHIP_BOX, SLIP } from '../../plans/yard.constants'
import type { Hull } from '../../yard/growth'
import { GROWS, ROWS } from '../../yard/growth.constants'
import type { Burn, HerPane, Moment } from '../make'
import { Body, newCell, type BodyPlan, type Bounds } from './body'
import { cage } from './cage'
import type { Dice } from './dice'
import type { Dress } from './dress'
import { skin } from './skin'

/* What lies over what: the far side of her, what is behind her, within her, her ribs, her skin, and what is set on it. */
export const DEPTH = { behind: 0, bones: 10, within: 20, ribs: 30, skin: 40, on: 50, front: 60 } as const

/* So far a claw or a thick bar may reach out of the bounds that are given for it. */
export const REACH = 24

/* Her skin is painted in strips so wide, each a step of its own. */
const STRIP = 48

/* One thing of her. */
export interface Thing extends Bounds { z: number; limb?: boolean; lay(p: Plate, hull: Hull): void }
/* A window of hers: it is lit once its plate is on, or once she is so far. */
export interface Lit { pane: HerPane; seat: number | null; at: number }

/* What a sign is painted on, and how large: where it begins, and how many cells one of its own is. */
export interface SignAt { x: number; y: number; px: number }

/* The beam she is built along: from where to where, and how thick. */
export interface Axis { x0: number; x1: number; y: number; half: number }

/* A ship on the drawing board: all her things, before they are put in order. */
export class Draft {
  readonly things: Thing[] = []
  readonly moments: Moment[] = []
  readonly bodies: Body[] = []
  readonly lights: Lit[] = []
  readonly burns: Burn[] = []

  /* `folk` throws the same for every ship of a people, `dice` for this one. */
  constructor(readonly dress: Dress, readonly folk: Dice, readonly dice: Dice) {}

  /* About when they are at work at a place, nose to tail. */
  when(x: number, later = 0.08): number {
    return clamp(GROWS.plates + later + ((x - SHIP_BOX.left) / SHIP_BOX.w) * 0.8, 0.02, 0.965)
  }

  /* Something that stands there once she is so far. She cannot rest on a limb: a fin, a dish. */
  put(z: number, at: number, { x0, y0, x1, y1 }: Bounds, lay: (p: Plate, hull: Hull) => void, limb = false): void {
    this.moments.push({ at, x0: x0 - REACH, x1: x1 + REACH })
    this.things.push({ x0, y0, x1, y1, z, limb, lay: (p, hull) => { if (hull.grown > at) { lay(p, hull) } } })
  }

  /* The beam that is there first, and that her engines push on. */
  keel({ x0, x1, y, half }: Axis): void {
    const { bone } = this.dress
    this.things.push({ x0, x1, y0: y - half - 2, y1: y + half + 2, z: DEPTH.within - 2, lay: (p) => {
      barIn(p, x0, y, x1, y, half * 2 - 1, bone[1])
      for (let x = x0 + 24; x < x1 - 4; x += 31) {
        barIn(p, x, y - half, x, y + half, 4, bone[2])
      }
    } })
  }

  /* A round body with its ribs and its skin. */
  body(plan: BodyPlan, z = 0): Body {
    const body = new Body(plan, this.bodies.length, z)
    this.bodies.push(body)
    const box = { x0: body.x0, y0: Math.min(...body.top.filter((_, k) => body.has(k + SHIP_BOX.left))), x1: body.x1, y1: Math.max(...body.foot.filter((_, k) => body.has(k + SHIP_BOX.left))) }
    const { bone, shade } = this.dress
    if (plan.ribbed !== null && plan.ribbed !== undefined) {
      const wide = { ...box, x0: box.x0 - 30, x1: box.x1 + 30 }
      this.things.push({ ...wide, z: z + DEPTH.bones, lay: (p, { bays }) => cage(p, body, this.tail(bays), true, shade) })
      this.things.push({ ...wide, z: z + DEPTH.ribs, lay: (p, { bays }) => cage(p, body, this.tail(bays), false, bone) })
    }
    for (let x = body.x0; x < body.x1; x += STRIP) {
      const x1 = Math.min(body.x1, x + STRIP)
      this.things.push({ ...box, x0: x, x1, z: z + DEPTH.skin, lay: (p, { on }) => skin(p, body, on, null, x, x1) })
    }
    return body
  }

  /* A window on a body: it needs the plate it is in. */
  window(body: Body, kind: HerPane['kind'], x: number, y: number, w: number, h: number): void {
    if (!body.has(x - w) || !body.has(x + w) || y - h < body.topAt(x) + 2 || y + h > body.footAt(x) - 2) {
      return
    }
    const cell = newCell()
    body.find(Math.floor(x), Math.floor(y), cell)
    if (body.plan.open?.(cell.bay, cell.row) !== true) {
      this.lights.push({ pane: { kind, x, y, w, h, salt: this.lights.length }, seat: cell.seat, at: 0 })
    }
  }

  /* A light that needs no plate. */
  light(at: number, kind: HerPane['kind'], x: number, y: number, w: number, h: number): void {
    this.lights.push({ pane: { kind, x, y, w, h, salt: this.lights.length }, seat: null, at })
    this.moments.push({ at, x0: x - w, x1: x + w })
  }

  /* How far she reaches with the first of her ribs. */
  tail(bays: number): number {
    const [{ plan: { ribs } }] = this.bodies
    return ribs[clamp(bays, 0, ribs.length - 1)]
  }

  /* All plates in the order they are put on: from the nose on, not in rows; a few on her back are always the last. */
  order(isBack: (seat: number) => boolean): number[] {
    const [main] = this.bodies
    const keyed = this.bodies.flatMap((body) => body.rows.flatMap((n, bay) => Array.from({ length: n }, (_, row) => {
      const x = (body.plan.ribs[bay] + body.plan.ribs[bay + 1]) / 2
      return { s: body.seat(bay, row), out: body.plan.open?.(bay, row) === true, key: (x - main.x0) / (main.x1 - main.x0) - hash(body.seat(bay, row), 8) / ROWS.per }
    }))).filter(({ out }) => !out).sort((a, b) => a.key - b.key)
    const all = keyed.map(({ s }) => s)
    const last = all.filter(isBack).slice(-ROWS.last)
    return [...all.filter((s) => !last.includes(s)), ...last]
  }

  /* The plates on her back that a pilot could weld: not at her very ends, and not behind a post of the slip. */
  backs(): number[] {
    const [main] = this.bodies
    const { ribs, open } = main.plan
    return ribs.map((_, bay) => bay).filter((bay) => bay >= ROWS.from && bay <= ribs.length - 3 && open?.(bay, 0) !== true && !SLIP.posts.some((x) => x >= ribs[bay] - 6 && x < ribs[bay + 1] + 6)).map((bay) => main.seat(bay, 0))
  }
}
