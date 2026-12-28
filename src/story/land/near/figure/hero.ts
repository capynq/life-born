import { mix, TAU } from '../../../base/math'
import { crackAt, tornAt } from '../../../hurt/paint/near'
import { cloakLimbs, maskAt, maskLimbs } from '../../../suit/look/near'
import type { Pilot, Tells } from '../../pilot/pilot'
import { BUILT, EASE, GAIT, SHINE, SLANT, STUFF, VISOR } from './figure.constants'
import type { Pose } from './pose'
import type { Mark, Place, Puppet } from './puppet'

const { hip, hips, shoulder, shoulders, collar, head, helmet, flat, leg, arm, hand, boot } = BUILT
const CLIMBS = 0.9
const RIGHT = -1
/* The push glove: how far up his arm it goes, how thick its cuff and its fist are, and how large the lamp in it. */
const GAUNTLET = { up: 0.45, cuff: 1.62, fist: 1.6, lamp: 0.62 } as const

/* The reel on his belt, a little to his right, as on the small one: where, how thick, which way its face looks, and from its middle to its rim: the lamp, the rope, a dark gap, the rim. */
const REEL = { l: -1.2, f: 2.1, r: 1.95, to: -0.42, lamp: 0.2, rope: 0.6, gap: 0.09, rim: 0.93, coils: 24 } as const

/* Where the hand is that says something: to his left, up, ahead. The palm goes on her side again and again. */
const SAYS: Record<Tells, (side: number, pats: number) => [number, number, number]> = {
  sight: (side) => [side * 1.9, head + 2.2, 4.9],
  pat: (side, pats) => [side * 2.4, shoulder + 0.4, 5.6 + 0.9 * Math.sin(pats * 7)],
  throat: (side) => [side * 0.5, collar - 0.4, 3.9],
}

/* On the back of a beast: how far out his knees and boots are, and how far ahead and down. */
const ASTRIDE = { wide: 1.7, knee: 2.2, foot: 1.2, hangs: 4.2 } as const

/* He from near, limb by limb; the places are the ones the small drawing has. */
export class Hero {
  /* The way he looks and his left, over the ground. */
  private c = 0
  private n = 1
  private lift = 0
  private bow = 0
  private drop = 0

  draw(k: Puppet, q: Pilot, pose: Pose): void {
    const walks = q.sits ? 0 : pose.going * (q.climb > 0 && !q.aloft ? 0 : 1)
    const swing = Math.sin(pose.phase * TAU)
    const yaw = pose.yaw + swing * GAIT.sway * walks
    this.c = Math.cos(yaw)
    this.n = Math.sin(yaw)
    this.lift = q.springs && !q.sits ? (q.aloft ? 3 : 2 - q.bend) : 0
    this.bow = pose.bend * 1.05 + pose.spent * 0.75 + (q.aloft ? 0.18 * pose.trail : 0) + 0.07 * walks
    this.drop = pose.bend * 1.6 + pose.spent * 1.1 - Math.abs(swing) * -GAIT.bob * walks * 0.6 - (1 - Math.abs(swing)) * GAIT.bob * walks + Math.max(0, Math.sin(pose.phase * TAU - Math.PI / 2)) * q.lame * 1.1 * walks
    this.legs(k, q, pose, walks)
    this.trunk(k, pose)
    if (q.reel !== null) {
      this.reel(k, q.reel.full)
    }
    this.arms(k, q, pose, walks)
    if (q.suit?.wears('cloak') === true) {
      cloakLimbs(k, q, (l, u, f) => this.over(l, u, f))
    }
    this.helmet(k, q, pose)
  }

  /* A place of his: to his left, up, ahead. */
  private at(l: number, u: number, f: number): Place {
    return { x: l * this.n + f * this.c, u: u + this.lift, d: f * this.n - l * this.c }
  }

  /* One over his hips, bowed with him. */
  private over(l: number, u: number, f: number): Place {
    const up = u - hip
    const c = Math.cos(this.bow)
    const n = Math.sin(this.bow)
    return this.at(l, hip - this.drop + up * c - f * n, f * c + up * n)
  }

  private legs(k: Puppet, q: Pilot, pose: Pose, walks: number): void {
    if (q.sits) {
      this.astride(k)
      return
    }
    const climbs = q.climb > 0 && !q.aloft
    for (const side of [1, -1]) {
      const a = pose.phase * TAU + (side > 0 ? 0 : Math.PI)
      const ahead = Math.sin(a) * GAIT.stride * walks - pose.trail * (pose.trail > 0 ? 2.4 : -0.6) * (side > 0 ? 1 : 0.55) + pose.tuck * 1.5
      const raised = Math.max(0, Math.cos(a)) * GAIT.lift * walks * (side === RIGHT ? 1 - 0.8 * q.lame : 1) + pose.tuck * 2.3 + (climbs ? (Math.sin(q.gait * TAU) * side + 1) * CLIMBS : 0)
      const wide = side * (hips + 0.15 + 0.5 * Math.max(0, -pose.trail) + 0.5 * pose.spent + 0.3 * pose.bend)
      const from = this.over(side * hips, hip, 0)
      const foot = this.at(wide, boot + raised, ahead)
      const knee = { x: (from.x + foot.x) / 2, u: (from.u + foot.u) / 2, d: (from.d + foot.d) / 2 }
      const out = 0.35 + raised * 0.7 + (this.drop > 0 ? this.drop * 0.8 : 0)
      knee.x += out * this.c
      knee.d += out * this.n
      k.limb(from, knee, leg + 0.15, leg, STUFF.suit)
      k.limb(knee, { ...foot, u: foot.u + 0.7 }, leg, leg - 0.15, STUFF.suit, side === RIGHT ? tornAt(q.hurts?.seen.marks.leg ?? 0) : undefined)
      const tip = Math.max(0, -Math.sin(a)) * walks * 0.5
      const heel = this.at(wide, boot + raised + tip, ahead - 0.45)
      const toe = this.at(wide, boot * 0.92 + raised - tip * 0.3, ahead + 1.15)
      k.limb(heel, toe, boot + 0.15, boot * 0.92, STUFF.boot)
      if (q.springs) {
        this.hoop(k, wide, raised, ahead + 0.3, q)
      }
    }
  }

  /* His knees at its flanks, his boots down on either side of it. */
  private astride(k: Puppet): void {
    for (const side of [1, -1]) {
      const knee = this.at(side * (hips + ASTRIDE.wide), hip - 0.6, ASTRIDE.knee)
      const foot = this.at(side * (hips + ASTRIDE.wide + 0.3), hip - ASTRIDE.hangs, ASTRIDE.foot)
      k.limb(this.at(side * hips, hip, 0), knee, leg + 0.15, leg, STUFF.suit)
      k.limb(knee, foot, leg, leg - 0.15, STUFF.suit)
      k.limb(foot, { ...this.at(side * (hips + ASTRIDE.wide + 0.4), hip - ASTRIDE.hangs - 0.3, ASTRIDE.foot + 1.5) }, boot + 0.15, boot * 0.92, STUFF.boot)
    }
  }

  /* The hoop under one boot. */
  private hoop(k: Puppet, l: number, raised: number, f: number, q: Pilot): void {
    const high = this.lift / 2
    const ring = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * TAU
      return this.at(l, raised - high + Math.sin(a) * (high - 0.15), f + Math.cos(a) * (q.aloft ? 1.2 : 1.6))
    })
    for (let i = 1; i < ring.length; i++) {
      k.limb(ring[i - 1], ring[i], 0.3, 0.3, STUFF.hoop)
    }
  }

  /* How a place of his skin leans, from how it leans on the screen: to his left and ahead. */
  private turned(mark: (l: number, u: number, f: number, at: number) => ReturnType<Mark>, c = this.c, n = this.n): Mark {
    return (x, u, d, at) => mark(x * n - d * c, u, x * c + d * n, at)
  }

  private trunk(k: Puppet, pose: Pose): void {
    const deep = pose.breath * EASE.deep
    const waist = this.over(0, hip + 0.4, 0)
    const breast = this.over(0, shoulder - 0.7, 0.1)
    const low = waist.u
    const high = breast.u - low
    const bright = 0.5 + 0.5 * Math.sin(pose.breath * 2)
    k.limb(waist, breast, 2.75, 2.95 + deep, STUFF.suit, this.turned((l, _u, f, at) => {
      const h = (at - low) / high
      if (h > -0.12 && h < 0.1) {
        return STUFF.joint
      }
      if (f > 0.35 && h > 0.42 && h < 1.05 && Math.abs(l) < 0.52) {
        const on = h > 0.56 && h < 0.9
        return on && l > 0.06 && l < 0.4 ? STUFF.band : on && l < -0.06 && l > -0.4 ? (bright > 0.3 ? STUFF.lamp : STUFF.band) : STUFF.joint
      }
      return null
    }))
    k.ball(this.over(0, collar, 0), 3.35, 0.36, STUFF.band)
    const pack = this.over(0, shoulder - 0.9, -2.9).u
    for (const side of [1, -1]) {
      k.limb(this.over(side * 1.35, hip + 1.5, -2.7), this.over(side * 1.35, shoulder - 0.1, -2.9), 1.55, 1.5, STUFF.pack, this.turned((l, _u, f, at) => (f < -0.75 && Math.abs(l) < 0.4 && Math.abs(at - pack) < 0.55 ? STUFF.lamp : null)))
    }
    k.limb(this.over(-1.2, hip + 0.9, -2.9), this.over(1.2, hip + 0.9, -2.9), 0.9, 0.9, STUFF.steel)
  }

  /* As much of its rim shines as is wound up again. */
  private reel(k: Puppet, full: number): void {
    const [al, af] = [Math.sin(REEL.to), Math.cos(REEL.to)]
    k.ball(this.over(REEL.l, hip + 0.5, REEL.f), REEL.r, 1, STUFF.steel, this.turned((l, u, f) => {
      const side = l * af - f * al
      const far = Math.hypot(side, u)
      if (l * al + f * af < 0 || far > REEL.rim) {
        return null
      }
      if (far > REEL.rope + REEL.gap) {
        return (Math.atan2(side, u) / TAU + 1) % 1 < full ? STUFF.wound : null
      }
      if (far < REEL.lamp) {
        return full >= 1 ? STUFF.lamp : STUFF.joint
      }
      return far > REEL.lamp + REEL.gap + (REEL.rope - REEL.lamp - REEL.gap) * full ? STUFF.drum : Math.sin(far * REEL.coils) > -0.3 ? STUFF.rope : STUFF.boot
    }))
  }

  private arms(k: Puppet, q: Pilot, pose: Pose, walks: number): void {
    const climbs = q.climb > 0 && !q.aloft
    const { hold } = pose
    const rightward = this.over(shoulders, shoulder, 0).x >= this.over(-shoulders, shoulder, 0).x ? 1 : -1
    const reaches = pose.reach > 0.02 && hold.palm ? RIGHT : pose.reach > 0.02 ? (hold.x >= 0 ? rightward : -rightward) : 0
    const near = this.over(shoulders, shoulder, 0).d >= this.over(-shoulders, shoulder, 0).d ? 1 : -1
    const t = pose.breath
    for (const side of [1, -1]) {
      const swing = Math.sin(pose.phase * TAU + (side > 0 ? Math.PI : 0)) * GAIT.arm * walks
      const from = this.over(side * shoulders, shoulder - 0.4 + pose.breath * EASE.deep, 0)
      let to = this.over(side * (shoulders + 1.25), hip - 0.1 + Math.abs(swing) * 0.35, 0.5 + swing)
      const toward = (goal: Place, much: number): void => {
        to = { x: mix(to.x, goal.x, much), u: mix(to.u, goal.u, much), d: mix(to.d, goal.d, much) }
      }
      toward(this.at(side * 1.5, 2.2, 5 + Math.sin(pose.bend * 9) * 0.3), pose.bend)
      toward(this.at(side * 2.1, 4.6 - this.drop * 0.3, 2.2), pose.spent)
      toward(this.over(side * 4.2, 19.5, 0.6), pose.up)
      if (q.sits) {
        toward(this.at(side * 1.5, hip + 2.6, 3.8), 1)
      } else if (climbs) {
        toward(this.at(side * 1.7, 12.5 + Math.sin(q.gait * TAU) * side * 1.6, 2.6), 1)
      }
      if (q.aloft) {
        toward(this.over(side * (shoulders + 3), hip + 2.4 - pose.trail * 2.4, 0.4), 0.8 * (1 - pose.up))
      }
      if (side === near && pose.says > 0.01) {
        toward(this.over(...SAYS[pose.tells](side, t)), pose.says)
      }
      if (side === reaches) {
        toward({ x: hold.x, u: hold.up + 1.2 * SLANT, d: 1.2 }, pose.reach)
      }
      const elbow = { x: (from.x + to.x) / 2, u: (from.u + to.u) / 2, d: (from.d + to.d) / 2 }
      const slack = Math.max(0, 1 - Math.hypot(to.x - from.x, to.u - from.u, to.d - from.d) / 9)
      const out = this.over(side * (shoulders + 1.6), shoulder - 3, -1.2)
      const mid = this.over(side * shoulders, shoulder - 3, 0)
      elbow.x += (out.x - mid.x) * slack * 0.7
      elbow.d += (out.d - mid.d) * slack * 0.7
      k.limb(from, elbow, arm + 0.2, arm, STUFF.suit, side !== RIGHT ? tornAt(q.hurts?.seen.marks.sleeve ?? 0) : undefined)
      k.limb(elbow, to, arm, arm - 0.12, STUFF.suit)
      if (side === RIGHT && q.gloved) {
        gauntlet(k, elbow, to, q.lit)
      } else {
        k.ball(to, hand, 1, STUFF.boot)
      }
      if (side === reaches && hold.flame && pose.reach > 0.4) {
        const far = Math.sign(hold.x) || 1
        k.limb({ ...to, d: to.d + 0.9 }, { x: to.x + far * 2.1, u: to.u + 0.5, d: to.d + 1 }, 0.62, 0.45, STUFF.steel)
      }
    }
  }

  private helmet(k: Puppet, q: Pilot, pose: Pose): void {
    const yaw = Math.atan2(this.n, this.c) + pose.head
    const nod = this.bow * 0.35 - pose.bend * 0.1
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)]
    const cracked = q.hurts?.seen.marks.glass ?? 0
    const worn = q.suit?.wears('mask') === true
    const mist = q.fog * (1 + 0.12 * pose.breath)
    const [cn, sn] = [Math.cos(nod), Math.sin(nod)]
    const face = (x: number, up: number, d: number): ReturnType<Mark> => {
      const l = x * n - d * c
      const ahead = x * c + d * n
      const f = ahead * cn - up * sn
      const u = up * cn + ahead * sn
      const hide = worn ? maskAt(l, u, f, cracked) : null
      if (hide !== null) {
        return hide
      }
      const out = (l / VISOR.side) ** 2 + ((u - VISOR.u) / VISOR.up) ** 2
      if (f > VISOR.from && out < VISOR.frame) {
        return out > 1 ? STUFF.rim : (crackAt(l, u, cracked) ?? glass(x, up, l, u, out, mist))
      }
      const split = f < -VISOR.from ? crackAt(l, u, cracked, true) : null
      if (split !== null) {
        return split
      }
      if (Math.abs(l) > 0.86) {
        return Math.abs(l) > 0.94 ? STUFF.band : STUFF.pack
      }
      return Math.abs(l) < 0.13 && u > 0.5 ? STUFF.band : null
    }
    const mid = this.over(0, head + pose.breath * EASE.deep, 0.35)
    k.ball(mid, helmet, flat, STUFF.suit, face)
    if (worn) {
      maskLimbs(k, (l, u, f) => {
        const on = f * cn + u * sn
        return { x: mid.x + l * n + on * c, u: mid.u + u * cn - f * sn, d: mid.d + on * n - l * c }
      })
    }
  }
}

/* What the glass shows: mist from below, the sun, a long streak of sky, and the darker ground. */
function glass(x: number, up: number, l: number, u: number, out: number, mist: number): ReturnType<Mark> {
  if (mist > 0.04 && (u + 0.62) / 1.1 + l * l * 0.12 - out * 0.12 < mist * 1.15) {
    return STUFF.fog
  }
  const spot = Math.hypot((x - SHINE.x) * 0.8, up - SHINE.u)
  if (spot < SHINE.r || Math.abs(Math.hypot(x - 0.1, up + 0.1) - 0.52) < 0.035 && x > 0.1 && up < -0.02) {
    return STUFF.shine
  }
  return up < SHINE.low + 0.1 * Math.sin(x * 9) ? STUFF.low : STUFF.glass
}

/* A fist of copper over his hand, with a cuff and a lamp that is seen from wherever one looks. */
function gauntlet(k: Puppet, elbow: Place, to: Place, lit: number): void {
  const at = (f: number): Place => ({ x: mix(to.x, elbow.x, f), u: mix(to.u, elbow.u, f), d: mix(to.d, elbow.d, f) })
  k.limb(at(GAUNTLET.up), at(GAUNTLET.up * 0.35), GAUNTLET.cuff, GAUNTLET.cuff - 0.25, STUFF.copper)
  k.ball(at(GAUNTLET.up), GAUNTLET.cuff + 0.15, 0.5, STUFF.joint)
  const lamp = GAUNTLET.lamp + 0.25 * lit
  k.ball({ ...to, d: to.d + 0.15 }, GAUNTLET.fist, 1, STUFF.copper, (x, u, d) => (d > 0 && Math.hypot(x, u) < lamp ? (lit > 0.4 ? STUFF.white : STUFF.cyan) : null))
}
