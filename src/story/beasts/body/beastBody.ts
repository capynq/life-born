import { clamp, mix, TAU } from '../../base/math'
import type { Mark, Place, Puppet } from '../../land/near/figure/puppet'
import type { Stuff } from '../../land/near/figure/stuff'
import { BEATS, HACKLES, STEPS, YOUNG } from './body.constants'
import { hideOf, platesOf } from './coat'
import { drawHead } from './head'
import type { Built, Kind } from './kind'
import type { Pose } from './pose'
import { drawTail } from './tail'

/* A beast of any kind in any pose, put together of limbs in the light. `at` is a place on it: to its left, up, ahead, in cells of a grown one. */
export class BeastBody {
  c = 1
  n = 0
  much = 1
  /* How high the middle of its trunk is behind and before, and how low it has gone. */
  hips = 0
  chest = 0
  /* Where the middle of its head is, once it is drawn. */
  face: Place = { x: 0, u: 0, d: 0 }
  private roll = 0
  private flank = 1

  draw(k: Puppet, kind: Kind, p: Pose): void {
    const { built, stuffs, wool, shell } = kind
    const { long, hind, fore, hump, neck } = built
    this.stand(built, p)
    const hide = hideOf(kind, this.c, this.n)
    const breath = p.breath * 0.1
    this.legs(k, kind, p)
    const back = this.at(0, this.hips, -long)
    const front = this.at(0, this.chest, long * 0.72)
    if (wool) {
      this.fleece(k, kind, p)
    } else if (shell) {
      this.limb(k, back, front, hind * 0.8, fore * 0.8, stuffs.coat)
      const mid = (this.hips + this.chest) / 2
      k.ball(this.at(0, mid + 0.3, 0), (long + hind * 0.55 + breath) * this.much, 0.78, stuffs.shell, platesOf(kind, this.c, this.n))
    } else if (built.legs === 6) {
      this.plates(k, kind, breath)
    } else {
      this.limb(k, back, front, hind + breath, fore + breath, stuffs.coat, hide)
      if (hump > 0.35) {
        k.ball(this.at(0, this.chest + hump, long * 0.5), fore * 0.94 * this.much, 0.95, stuffs.coat, (x, u, d, at) => (u < 0.1 || kind.coat === 'patches' ? stuffs.coat : hide(x, u, d, at, 0.8)))
      }
    }
    this.spines(k, kind)
    this.hackles(k, kind, p)
    drawTail(k, this, kind, p)
    drawHead(k, this, kind, p, neck)
  }

  /* Where one sits on it. */
  seat(kind: Kind, p: Pose): Place {
    const { built } = kind
    this.stand(built, p)
    return this.at(0, mix(this.hips, this.chest, 0.6) + (kind.shell ? built.long * 0.95 : mix(built.hind, built.fore, 0.6)) * 0.9 + built.hump * 0.6, built.long * 0.12)
  }

  private stand(built: Built, p: Pose): void {
    const { hind, fore, rise, neck, long } = built
    this.c = Math.cos(p.yaw)
    this.n = Math.sin(p.yaw)
    this.much = p.young ? YOUNG.much : 1
    const leg = built.leg * (p.young ? YOUNG.leg : 1)
    const beat = p.phase * TAU
    const bob = p.going * mix(Math.abs(Math.sin(beat * 2)) * STEPS.bob, Math.max(0, Math.sin(beat + 0.9)) * STEPS.leaps, p.run)
    const tips = Math.sin(beat + 2.2) * STEPS.tips * p.run * p.going * long
    const stands = leg + hind * 0.45
    const sinks = Math.max(p.lies * (stands - hind * 0.9), p.crouch * leg * 0.42)
    /* What its neck is too short for to reach the grass it goes down with its chest. */
    const short = Math.max(0, leg + fore * 0.45 + rise - neck - built.head * 1.2 - built.snout * 0.6)
    this.hips = stands - sinks + bob - tips
    this.chest = leg + fore * 0.45 + rise - Math.max(p.lies * (leg + rise + fore * 0.45 - fore * 0.9), p.crouch * leg * 0.5) + bob + tips - short * 0.75 * p.low * (1 - p.lies)
    this.roll = p.fallen * 1.45
    this.flank = hind
  }

  at(l: number, u: number, f: number): Place {
    const { c, n, much, roll, flank } = this
    if (roll > 0.01) {
      const mid = this.hips
      const cr = Math.cos(roll)
      const sr = Math.sin(roll)
      return this.lay(l * cr + (u - mid) * sr, mix(mid, flank, clamp(roll)) + (u - mid) * cr - l * sr, f)
    }
    return { x: (l * n + f * c) * much, u: u * much, d: (f * n - l * c) * much }
  }

  private lay(l: number, u: number, f: number): Place {
    const { c, n, much } = this
    return { x: (l * n + f * c) * much, u: Math.max(0.2, u) * much, d: (f * n - l * c) * much }
  }

  limb(k: Puppet, a: Place, b: Place, ra: number, rb: number, stuff: Stuff, mark?: Mark): void {
    k.limb(a, b, ra * this.much, rb * this.much, stuff, mark)
  }

  private legs(k: Puppet, kind: Kind, p: Pose): void {
    const { built: { legs, long, hind, fore } } = kind
    if (legs === 2) {
      this.shank(k, kind, p, -0.25, hind * 0.6, 0)
      this.shank(k, kind, p, -0.25, -hind * 0.6, 0.5)
    } else if (legs === 6) {
      for (const i of [-1, 0, 1]) {
        this.crook(k, kind, p, i * long * 0.62, 1, i === 0 ? 0.5 : 0)
        this.crook(k, kind, p, i * long * 0.62, -1, i === 0 ? 0 : 0.5)
      }
    } else {
      const { walk, run } = BEATS
      const beat = (i: number): number => mix(walk[i], run[i], p.run)
      this.shank(k, kind, p, -long, hind * 0.62, beat(0))
      this.shank(k, kind, p, -long, -hind * 0.62, beat(1))
      this.shank(k, kind, p, long * 0.72, fore * 0.55, beat(2))
      this.shank(k, kind, p, long * 0.72, -fore * 0.55, beat(3))
    }
  }

  /* One upright leg: from the trunk over the knee to the hoof. */
  private shank(k: Puppet, kind: Kind, p: Pose, f: number, side: number, beat: number): void {
    const { built, coat, wool, stuffs } = kind
    const { thin, legs, splay } = built
    const leg = built.leg * (p.young ? YOUNG.leg : 1)
    const behind = f < 0
    const a = (p.phase + beat) * TAU
    const far = Math.sin(a) * leg * mix(STEPS.walk, STEPS.run, p.run) * p.going
    const lift = Math.max(0, Math.cos(a)) * leg * mix(STEPS.lift, STEPS.lifts, p.run) * p.going
    const top = (behind ? this.hips : this.chest) - (behind ? built.hind : built.fore) * 0.25
    const tuck = p.lies
    const sole = side + Math.sign(side) * splay
    const foot = { u: thin * 0.9 + lift, f: f + far + tuck * leg * (behind ? 0.4 : 0.06) }
    const bend = (behind ? -1 : 0.35) * leg * 0.15 * (1 - tuck) + (behind ? 0 : lift * 0.5) + tuck * leg * (behind ? 0.42 : 0.5) - p.crouch * leg * 0.28
    const ink = wool ? stuffs.mark : stuffs.coat
    const lower = coat === 'socks' || wool ? stuffs.mark : legs === 2 ? stuffs.horn : stuffs.coat
    const high = Math.max(foot.u + 0.5, mix(top, foot.u, 0.52)) * (1 - tuck) + tuck * thin * 1.4
    const knee = this.at(mix(side, sole, 0.6), high, (f + foot.f) / 2 + bend)
    const heel = this.at(sole, foot.u, foot.f)
    this.limb(k, this.at(side, top, f), knee, thin * (behind ? 2.3 : 1.9), thin * 1.12, ink)
    this.limb(k, knee, heel, thin * 1.1, thin * 0.86, lower)
    if (legs === 2) {
      for (const toe of [-0.7, 0.7]) {
        this.limb(k, heel, this.at(sole + toe, foot.u - thin * 0.3, foot.f + 1.7), thin * 0.8, thin * 0.5, stuffs.horn)
      }
    } else {
      this.limb(k, heel, this.at(sole, foot.u - thin * 0.12, foot.f + thin * 0.5), thin * 1.02, thin * 0.95, stuffs.hoof)
    }
  }

  /* A leg that stands out aside with its knee high. */
  private crook(k: Puppet, kind: Kind, p: Pose, f: number, side: number, beat: number): void {
    const { built: { leg, thin, splay, hind }, stuffs, coat } = kind
    const a = (p.phase + beat) * TAU
    const far = Math.sin(a) * leg * 0.4 * p.going
    const lift = Math.max(0, Math.cos(a)) * leg * 0.22 * p.going
    const out = hind * 0.75
    const knee = this.at(side * (out + splay * 0.6), this.hips + 1.1 + lift, f * 1.1 + far * 0.4)
    const foot = this.at(side * (out + splay), 0.35 + lift, f * 1.25 + far)
    this.limb(k, this.at(side * out * 0.6, this.hips - 0.3, f), knee, thin * 1.5, thin * 1.05, stuffs.coat)
    this.limb(k, knee, foot, thin * 1.05, thin * 0.5, coat === 'plain' ? stuffs.horn : stuffs.mark)
  }

  /* A thick fleece: one round over the other. */
  private fleece(k: Puppet, { built: { long, hind, fore }, stuffs }: Kind, p: Pose): void {
    const r = (hind + fore) / 2
    const mid = (this.hips + this.chest) / 2 + 0.4
    this.limb(k, this.at(0, mid, -long), this.at(0, mid, long * 0.8), r * 0.98, r, stuffs.coat)
    for (const [f, a] of [[-1.15, 1.57], [-0.5, 1.2], [0.2, 1.75], [0.85, 1.35], [-0.9, 0.35], [-0.1, 0.2], [0.65, 0.4], [-0.9, 2.8], [-0.1, 2.95], [0.65, 2.75]]) {
      k.ball(this.at(Math.cos(a) * r * 0.62, mid + Math.sin(a) * r * 0.6 + p.breath * 0.08, f * long), r * 0.52 * this.much, 1, stuffs.coat)
    }
  }

  /* Armour in rings, one behind the other, each a little over the next. */
  private plates(k: Puppet, { built: { long, hind, fore }, stuffs }: Kind, breath: number): void {
    const r = (hind + fore) / 2 + breath
    this.limb(k, this.at(0, this.hips - r * 0.3, -long), this.at(0, this.chest - r * 0.3, long * 0.8), r * 0.7, r * 0.7, stuffs.belly)
    for (const [i, wide] of [[0, 0.74], [1, 1], [2, 1.14], [3, 1.1], [4, 0.9]]) {
      const t = i / 4
      const mid = mix(this.hips, this.chest, t) + 0.25
      k.ball(this.at(0, mid, mix(-long * 1.05, long * 0.8, t)), r * wide * this.much, 0.86, stuffs.coat, (_x, u) => (u < -0.12 ? stuffs.mark : u < 0.08 ? stuffs.horn : null))
    }
  }

  /* The hair stands up from its nape to the middle of its back. */
  private hackles(k: Puppet, { shell, built: { long, hind, fore, hump }, stuffs }: Kind, { hackles }: Pose): void {
    if (shell || hackles < 0.05) {
      return
    }
    const { many, from, to, afar, back, wide } = HACKLES
    /* From afar they stand higher, or one would not see it. */
    const tall = HACKLES.tall * (k.fine === 1 ? afar : 1)
    for (let i = 0; i < many; i++) {
      const t = i / (many - 1)
      const f = mix(long * to, long * from, t)
      const top = mix(this.chest + fore + hump * 0.8, mix(this.hips + hind, this.chest + fore, 0.45), t) - 0.5
      this.limb(k, this.at(0, top, f), this.at(0, top + tall * (1 - t * 0.45) * hackles, f - back), wide, 0.22, stuffs.mark)
    }
  }

  private spines(k: Puppet, { spines, wool, shell, built: { long, hind, fore, hump }, stuffs }: Kind): void {
    if (wool || shell) {
      return
    }
    for (let i = 0; i < spines; i++) {
      const t = i / (spines - 1)
      const f = mix(-long * 0.95, long * 0.8, t)
      const top = mix(this.hips + hind, this.chest + fore + hump * 0.8, t) - 0.35
      const tall = 1 + Math.sin(t * Math.PI) * 0.9
      this.limb(k, this.at(0, top, f), this.at(0, top + tall, f - 0.55), 0.62, 0.2, stuffs.mark)
    }
  }
}
