import { mix, TAU } from '../../../base/math'
import type { Place, Puppet } from '../../../land/near/figure/puppet'
import type { Clothes } from '../../../village/folk/near/clothes'
import { BUILT, GAIT, LYING } from '../../../village/folk/near/villager.constants'
import { BREAD, EYE, FACE, IRON, LINE, MUCH } from './folk.constants'
import type { Pose } from './pose'

const { hip, hips, shoulder, shoulders, head, skull, leg, arm, hand, boot, waist, breast, hem } = BUILT

export interface Seen { pose: Pose; clothes: Clothes; long: boolean; phase: number; left: boolean; turned: number; blinks: boolean; breath: number; waves: number; beat: number; holds: 'none' | 'wrench' | 'spoon' | 'fruit' }

/* One of those who live there, limb by limb as the villagers are made, but one who sits on chairs, and floats. */
export class Figure {
  private c = 1
  private n = 0
  private bow = 0
  private low = 0
  private lies = 0
  private way = 1

  draw(k: Puppet, q: Seen): void {
    const { pose: p, clothes: { coat, skin }, long, breath } = q
    /* He turns about himself, by way of facing us. */
    const yaw = (Math.PI / 2) * (1 - q.turned * (1 + p.away))
    this.c = Math.cos(yaw)
    this.n = Math.sin(yaw)
    this.way = q.left ? -1 : 1
    this.lies = p.lies
    this.bow = p.bend * 1.05 + 0.08 * p.going + p.floats * 0.25
    this.low = p.bend * 0.7 + p.sits * 0.5 + (1 - Math.abs(Math.sin(q.phase * TAU))) * GAIT.bob * p.going
    this.legs(k, q)
    const deep = breath * GAIT.deep * 2
    k.limb(this.over(0, hip + 0.5, 0), this.over(0, shoulder - 0.8, 0.05), waist * MUCH, (breast + deep) * MUCH, coat)
    k.limb(this.over(0, hip + 0.4, 0), long && p.sits < 0.5 && p.lies < 0.5 ? this.at(0, 1.9, 0.1 - p.floats) : this.over(0, hip - 0.9, p.sits * 0.6), waist * MUCH, (long && p.sits < 0.5 ? hem : waist) * MUCH, coat)
    this.arm(k, q, 1, this.over(p.al, p.au, p.af))
    this.arm(k, q, -1, this.over(p.bl, p.bu, p.bf))
    this.face(k, q)
    k.limb(this.over(0, shoulder - 0.4, 0), this.over(0, head - 0.6, 0.2), 0.8 * MUCH, 0.8 * MUCH, skin)
    k.finish(LINE)
  }

  /* A place of his: to his left, up, ahead. */
  private at(l: number, u: number, f: number): Place {
    const { c, n, lies, way } = this
    const [x, d] = [(l * n + f * c) * MUCH, (f * n - l * c) * MUCH]
    return lies < 0.01 ? { x, u: u * MUCH, d } : { x: mix(x, way * (u - LYING.mid) * MUCH, lies), u: mix(u, f + LYING.back, lies) * MUCH, d: mix(d, l * MUCH, lies) }
  }

  private over(l: number, u: number, f: number): Place {
    const up = u - hip
    const [c, n] = [Math.cos(this.bow), Math.sin(this.bow)]
    return this.at(l, hip - this.low + up * c - f * n, f * c + up * n)
  }

  private legs(k: Puppet, { pose: { going, sits, floats, lies }, phase, clothes: { legs, feet }, beat }: Seen): void {
    for (const side of [1, -1]) {
      const a = phase * TAU + (side > 0 ? 0 : Math.PI)
      const kick = Math.sin(beat * 1.3 + side * 1.4)
      const ahead = Math.sin(a) * GAIT.stride * going + sits * 2.7 - floats * (1.5 + kick * 0.7)
      const raised = Math.max(0, Math.cos(a)) * GAIT.lift * going + floats * (0.9 + kick * 0.3)
      const from = this.over(side * hips, hip - 0.2, 0)
      const foot = this.at(side * (hips + 0.1), boot + raised, ahead)
      const straight = { x: (from.x + foot.x) / 2, u: (from.u + foot.u) / 2, d: (from.d + foot.d) / 2 }
      const bent = this.at(side * (hips + 0.1), hip - 0.7, 2.6)
      const out = (0.2 + raised * 0.5 + floats * 0.9) * MUCH * (1 - lies)
      const knee = { x: mix(straight.x + out * this.c, bent.x, sits), u: mix(straight.u, bent.u, sits), d: mix(straight.d + out * this.n, bent.d, sits) }
      k.limb(from, knee, leg * MUCH, leg * MUCH, legs)
      k.limb(knee, foot, leg * MUCH, leg * 0.8 * MUCH, legs)
      k.limb(this.at(side * (hips + 0.1), boot * 0.9 + raised, ahead - 0.2), this.at(side * (hips + 0.12), boot * 0.8 + raised, ahead + 0.75), boot * MUCH, boot * 0.82 * MUCH, feet)
    }
  }

  private arm(k: Puppet, q: Seen, side: number, rests: Place): void {
    const { pose: { going, lies }, phase, clothes: { coat, skin }, waves, beat } = q
    const from = this.over(side * shoulders, shoulder - 0.6, 0)
    const swing = Math.sin(phase * TAU + (side > 0 ? Math.PI : 0)) * GAIT.arm * going
    const to = { x: rests.x + swing * this.c * MUCH, u: rests.u + Math.abs(swing) * 0.3, d: rests.d + swing * this.n * MUCH }
    if (side === 1 && waves > 0 && lies < 0.5) {
      const high = this.over(3.6 + Math.sin(beat * 8.5) * 1.1, head + 2, 0.5)
      to.x = mix(to.x, high.x, waves)
      to.u = mix(to.u, high.u, waves)
      to.d = mix(to.d, high.d, waves)
    }
    const elbow = { x: (from.x + to.x) / 2, u: (from.u + to.u) / 2 - 0.5 * MUCH, d: (from.d + to.d) / 2 - 0.2 }
    k.limb(from, elbow, (arm + 0.22) * MUCH, (arm + 0.08) * MUCH, coat)
    k.limb(elbow, to, (arm + 0.06) * MUCH, arm * MUCH, coat)
    k.ball(to, hand * MUCH, 1, skin)
    if (side === 1 && q.holds !== 'none') {
      this.thing(k, q.holds, to)
    }
  }

  private thing(k: Puppet, is: 'wrench' | 'spoon' | 'fruit', { x, u, d }: Place): void {
    if (is === 'fruit') {
      k.ball({ x: x + this.c, u: u + 1.2, d: d + 0.6 }, 1.7, 1, BREAD)
      return
    }
    const long = is === 'wrench' ? 5 : 4
    const tip = { x: x + this.c * long * 0.75, u: u + (is === 'wrench' ? 0.6 : -0.7) * long, d: d + 0.8 }
    k.limb({ x, u, d: d + 0.8 }, tip, 0.5, is === 'wrench' ? 0.9 : 0.5, IRON)
  }

  private face(k: Puppet, { pose: { head: turns, nod: down, lies }, clothes: { skin, hair }, blinks }: Seen): void {
    const yaw = Math.atan2(this.n, this.c) + turns
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)]
    const nod = this.bow * 0.25 + down
    const [cn, sn] = [Math.cos(nod), Math.sin(nod)]
    const flat = lies > 0.5
    k.ball(this.over(0, head + 0.1, 0.25), skull * MUCH * FACE.skull, 1, hair, (x, tall, d) => {
      const l = flat ? d : x * n - d * c
      const ahead = flat ? tall : x * c + d * n
      const up = flat ? x * this.way : tall
      const f = ahead * cn - up * sn
      const u = up * cn + ahead * sn
      if (f < FACE.from || u > FACE.hair - l * l * 0.35 || Math.abs(l) > FACE.side) {
        return u < -0.55 && f > -0.3 ? skin : null
      }
      const eye = ((Math.abs(l) - FACE.eye) / FACE.wide) ** 2 + ((u - FACE.up) / (blinks || flat ? FACE.blink : FACE.high)) ** 2
      return eye < 1 ? EYE : skin
    })
  }
}
