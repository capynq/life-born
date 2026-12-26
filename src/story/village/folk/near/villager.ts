import { mix, TAU } from '../../../base/math'
import type { Mark, Place, Puppet } from '../../../land/near/figure/puppet'
import type { Stuff } from '../../../land/near/figure/stuff'
import { isBright } from '../../roles/blade'
import type { Person } from '../person'
import { gripOf, wieldTools, type Body } from './tools'
import { BRIGHT, BUILT, CLAYS, EYE, FACE, GAIT, IRON, LOGS, LYING, SMALL, STRAWS } from './villager.constants'
import type { Stance } from './stance'
import { clothesOf, type Clothes } from './clothes'

const { hip, hips, shoulder, shoulders, head, skull, leg, arm, hand, boot, waist, breast, hem } = BUILT

/* One of a village from near, limb by limb, where the small drawing has him. */
export class Villager implements Body {
  way = 1
  private c = 0
  private n = 1
  private bow = 0
  private drop = 0
  private much = 1
  /* How far he lies on his back. */
  private lies = 0

  draw(k: Puppet, q: Person, s: Stance): void {
    const { child, long, hat } = q.looks
    const wears = clothesOf(q.looks, q.role !== null)
    const swing = Math.sin(s.phase * TAU)
    this.way = q.left ? -1 : 1
    this.lies = s.lies
    const yaw = s.yaw + swing * 0.1 * s.going
    this.c = Math.cos(yaw)
    this.n = Math.sin(yaw)
    this.much = child ? SMALL.much : 1
    this.bow = s.bend * 1.05 + 0.08 * s.going + s.sits * 0.12
    this.drop = s.bend * 0.7 + s.sits * 2.4 + (1 - Math.abs(swing)) * GAIT.bob * s.going
    this.legs(k, s, wears)
    const { much } = this
    const deep = s.breath * GAIT.deep
    k.limb(this.over(0, hip + 0.5, 0), this.over(0, shoulder - 0.8, 0.05), waist * much, (breast + deep) * much, wears.coat, this.belt(wears))
    k.limb(this.over(0, hip + 0.4, 0), long ? this.at(0, mix(1.7, 1, s.sits), 0.1 + s.sits * 1.8) : this.over(0, hip - 1.2, 0), waist * much, (long ? hem : waist * 1.08) * much, wears.coat)
    this.arms(k, q, s, wears)
    this.face(k, s, wears, child, hat && q.role === null)
    if (q.fallen === 0 && !q.down) {
      this.burden(k, q, s)
      wieldTools(k, q, s, this, wears)
    }
  }

  get along(): number {
    return this.c
  }

  /* A place of his: to his left, up, ahead. On his back what was up is where his head lies, and what was ahead is up. */
  at(l: number, u: number, f: number): Place {
    const { c, n, much, lies, way } = this
    const [x, d] = [(l * n + f * c) * much, (f * n - l * c) * much]
    return lies < 0.01 ? { x, u: u * much, d } : { x: mix(x, way * (u - LYING.mid) * much, lies), u: mix(u, f + LYING.back, lies) * much, d: mix(d, l * much, lies) }
  }

  over(l: number, u: number, f: number): Place {
    const up = u - hip
    const c = Math.cos(this.bow)
    const n = Math.sin(this.bow)
    return this.at(l, hip - this.drop + up * c - f * n, f * c + up * n)
  }

  private belt({ belt }: Clothes): Mark {
    const low = (hip - this.drop + 0.35) * this.much
    const high = low + 0.75 * this.much
    return (_x, _u, _d, at) => (this.lies < 0.5 && at > low && at < high ? belt : null)
  }

  private legs(k: Puppet, s: Stance, { legs, feet }: Clothes): void {
    const { much } = this
    for (const side of [1, -1]) {
      const a = s.phase * TAU + (side > 0 ? 0 : Math.PI)
      const ahead = Math.sin(a) * GAIT.stride * s.going + s.sits * 3.1
      const raised = Math.max(0, Math.cos(a)) * GAIT.lift * s.going
      const from = this.over(side * hips, hip - 0.2, 0)
      const foot = this.at(side * (hips + 0.1), boot + raised, ahead)
      const knee = { x: (from.x + foot.x) / 2, u: (from.u + foot.u) / 2, d: (from.d + foot.d) / 2 }
      const out = (0.2 + raised * 0.5 + s.bend * 0.6) * much
      knee.x += out * this.c * (1 - s.lies)
      knee.d += out * this.n * (1 - s.lies)
      knee.u += s.sits * 1.3 * much + s.lies * (side > 0 ? 1.9 : 0.4)
      k.limb(from, knee, leg * much, leg * much, legs)
      k.limb(knee, foot, leg * much, leg * 0.8 * much, legs)
      k.limb(this.at(side * (hips + 0.1), boot * 0.9 + raised, ahead - 0.2), this.at(side * (hips + 0.12), boot * 0.8 + raised, ahead + 0.75), boot * much, boot * 0.82 * much, feet)
    }
  }

  private arms(k: Puppet, q: Person, s: Stance, { coat, skin }: Clothes): void {
    const { much } = this
    const { way } = this
    for (const side of [1, -1]) {
      const swing = Math.sin(s.phase * TAU + (side > 0 ? Math.PI : 0)) * GAIT.arm * s.going
      const from = this.over(side * shoulders, shoulder - 0.6, 0)
      let to = this.over(side * (shoulders + 0.65), hip - 0.2 + Math.abs(swing) * 0.3, 0.3 + swing)
      const toward = (goal: Place, share: number): void => {
        to = { x: mix(to.x, goal.x, share), u: mix(to.u, goal.u, share), d: mix(to.d, goal.d, share) }
      }
      /* The arm that is on the side of the picture he looks to. */
      const fore = Math.sign(this.over(side * shoulders, shoulder, 0).x) * way >= 0
      const grip = gripOf(q, s, this, side, fore)
      if (q.fallen > 0 || q.down) {
        toward(this.at(side * 4.2, shoulder + (side > 0 ? 1.4 : -2), 0), s.lies)
      } else if (q.does === 'draw' || q.does === 'lay' || q.does === 'plant') {
        toward(this.at(side * 0.9, q.does === 'plant' ? 1 : 2.4, 3.4), s.bend)
      } else if (grip !== null) {
        toward(grip, 1)
      } else if (q.load === 'jar') {
        toward(this.over(side * 1.6, head + 2.5, 0.2), fore ? 1 : 0)
      } else if (q.load === 'wood') {
        toward(this.over(side * 1.5, shoulder - 0.9, 2.3), 1)
      } else if (q.load === 'sheaf') {
        toward(this.over(side * 0.5, hip + 1.6 + side * 0.7, 2.3), 1)
      } else if (q.load === 'hoe') {
        const { hx, hu, cx, cu } = haftOf(q, s)
        const back = side > 0 ? 0 : 1.9
        toward({ x: hx - cx * back, u: hu - cu * back, d: 1.9 }, q.does === 'hoe' || q.does === 'chop' || fore ? 1 : 0)
      }
      toward({ x: (side > 0 ? 4 : -4) * much, u: head * much + 1.6, d: 0.8 }, s.bears * (q.does === 'lay' ? 0 : 1))
      if (fore) {
        toward(this.over(side * (3.4 + Math.sin(this.beat * 7) * 0.9), head + 1.6, 0.4), s.wave)
      }
      const elbow = { x: (from.x + to.x) / 2, u: (from.u + to.u) / 2 - 0.35 * much, d: (from.d + to.d) / 2 - 0.2 }
      k.limb(from, elbow, (arm + 0.22) * much, (arm + 0.08) * much, coat)
      k.limb(elbow, to, (arm + 0.06) * much, arm * much, coat)
      k.ball(to, hand * much, 1, skin)
    }
  }

  /* The time his waving goes by. */
  beat = 0

  private face(k: Puppet, s: Stance, { skin, hair, cap }: Clothes, child: boolean, hat: boolean): void {
    const high = child ? SMALL.head / SMALL.much : head
    const r = child ? SMALL.skull : skull
    const yaw = Math.atan2(this.n, this.c) + s.head
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)]
    const nod = this.bow * 0.5
    const [cn, sn] = [Math.cos(nod), Math.sin(nod)]
    const at = this.over(0, high, 0.25)
    k.limb(this.over(0, shoulder - 0.4, 0), at, 0.8 * this.much, 0.8 * this.much, skin)
    k.ball(at, r, 1, hair, (x, tall, d) => {
      const flat = s.lies > 0.5
      const l = flat ? d : x * n - d * c
      const ahead = flat ? tall : x * c + d * n
      const up = flat ? x * this.way : tall
      const f = ahead * cn - up * sn
      const u = up * cn + ahead * sn
      if (f < FACE.from || u > FACE.hair - l * l * 0.35 || Math.abs(l) > FACE.side) {
        return u < -0.55 ? skin : null
      }
      const eye = ((Math.abs(l) - FACE.eye) / FACE.wide) ** 2 + ((u - FACE.up) / (s.blinks ? FACE.blink : FACE.high)) ** 2
      return eye < 1 ? EYE : skin
    })
    if (hat) {
      const brim = s.lies > 0.5 ? { x: this.way * 8.6, u: 0.5, d: 0.6 } : this.over(0, high + 1.05, 0.2)
      k.ball(brim, r * 1.75, 0.2, cap)
      k.limb({ ...brim, u: brim.u + 0.2 }, { ...brim, u: brim.u + 1.35 }, r * 0.95, r * 0.55, cap)
    }
  }

  /* What is in his hands, or on his head. */
  private burden(k: Puppet, q: Person, s: Stance): void {
    const { way } = this
    if (q.load === 'jar') {
      if (q.does === 'draw' || q.does === 'lay') {
        jar(k, { x: way * 7, u: 0, d: 0.6 })
      } else {
        const top = this.over(0, head + 1.7, 0.1)
        jar(k, top)
      }
    } else if (q.load === 'wood') {
      const { x, u, d } = this.over(0, shoulder - 0.9, 2.6)
      for (const [i, up, on] of [[-0.6, 0, 0], [0.5, 0.1, 0.9], [-0.1, 1.15, 0.4], [0.7, 1.05, -0.6]]) {
        k.limb({ x: x - 5 + i, u: u + up, d: d + on }, { x: x + 5 + i, u: u + up + i * 0.3, d: d + on }, 0.66, 0.6, LOGS)
      }
    } else if (q.load === 'sheaf') {
      const { x, u, d } = this.over(0, hip + 2, 2.4)
      for (const i of [-0.75, 0, 0.75]) {
        k.limb({ x: x + i * 0.7, u: u - 3, d }, { x: x + i * 1.7, u: u + 2.6, d: d - 0.2 }, 0.42, 0.5, STRAWS)
      }
      k.limb({ x: x - 0.6, u, d: d + 0.35 }, { x: x + 0.6, u, d: d + 0.35 }, 0.42, 0.42, LOGS)
    } else if (q.load === 'hoe') {
      const { hx, hu, cx, cu, to } = haftOf(q, s)
      const from = to > 8 ? -2 : -3
      const end = { x: hx + cx * to, u: hu + cu * to, d: 1.4 }
      k.limb({ x: hx + cx * from, u: hu + cu * from, d: 1.4 }, end, 0.3, 0.32, LOGS)
      k.limb(end, { x: end.x + cu * way * 2.1, u: end.u - cx * way * 2.1, d: 1.5 }, 0.36, 0.55, isBright(q) ? BRIGHT : IRON)
    }
  }
}

/* The haft of his tool in the picture: where the fore hand holds it and which way it goes. At rest over the shoulder; it rises behind him and falls before him. */
function haftOf(q: Person, { bend, up }: Stance): { hx: number; hu: number; cx: number; cu: number; to: number } {
  const way = q.left ? -1 : 1
  const works = q.does === 'hoe' || q.does === 'chop'
  const a = works ? mix(mix(-1.2, 0.75, Math.min(1, bend * 1.4)), -2, up) : -2.2
  return { hx: way * (works ? 3 + bend * 1.6 : 2), hu: 6.6 - bend * 1.6 + up * 1.6, cx: way * Math.cos(a), cu: -Math.sin(a), to: 8.5 }
}

function jar(k: Puppet, { x, u, d }: Place): void {
  k.ball({ x, u: u + 1.5, d }, 1.75, 0.86, CLAYS)
  k.limb({ x, u: u + 2.7, d }, { x, u: u + 3.7, d }, 0.75, 0.7, CLAYS as Stuff)
  k.ball({ x, u: u + 3.8, d }, 1.05, 0.34, CLAYS)
}
