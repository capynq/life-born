import { hex, mix } from '../../base/math'
import type { Place, Puppet } from '../../land/near/figure/puppet'
import type { BeastBody } from './beastBody'
import { EYE_AT, YOUNG } from './body.constants'
import type { Kind } from './kind'
import type { Pose } from './pose'
import { hornsOn } from './horns'
import { tonesOf } from './kinds'
import { CLOTH } from './kinds.constants'

const TIED = tonesOf(hex(CLOTH))

/* A place on the head from its middle: to its left, up, ahead, as the head is held. */
export type OnHead = (l: number, u: number, f: number) => Place

/* Neck, head and all that is on it. */
export function drawHead(k: Puppet, b: BeastBody, kind: Kind, p: Pose, neck: number): void {
  const { built, stuffs, wool, mane, shell } = kind
  const { long, fore, nape, head: grown, snout } = built
  const r = grown * (p.young ? YOUNG.head : 1)
  const base = { u: b.chest + (shell ? 0 : fore * 0.28), f: long * 0.72 + fore * 0.42 }
  const down = -Math.asin(Math.min(0.97, Math.max(-0.2, (base.u - r * 1.15 - snout * 0.5) / neck)))
  const angle = mix(mix(built.lean, mix(0.12, built.lean, 0.35), Math.max(p.run * p.going, p.crouch)), down, p.low)
  const swing = p.look * 0.45
  const reach = Math.cos(angle) * neck
  const f = base.f + reach * Math.cos(swing)
  const l = reach * Math.sin(swing)
  const u = base.u + Math.sin(angle) * neck - p.lies * 0.2
  /* Which way it looks: a little down when up, to the ground when it grazes. */
  const nod = mix(-0.22, -1.05, p.low)
  const [cy, sy, cp, sp] = [Math.cos(p.look), Math.sin(p.look), Math.cos(nod), Math.sin(nod)]
  const on: OnHead = (x, y, z) => {
    const ahead = z * cp - y * sp
    return b.at(l + x * cy + ahead * sy, u + y * cp + z * sp, f + ahead * cy - x * sy)
  }
  const middle = on(0, 0, 0)
  b.face = middle
  const root = b.at(0, base.u, base.f - fore * 0.3)
  const arch = Math.max(0, neck - 3) * 0.1
  const mid = b.at(l * 0.35, mix(base.u, u, 0.5) + arch * Math.cos(angle), mix(base.f, f, 0.5) - arch * Math.sin(angle))
  const face = wool ? stuffs.mark : stuffs.coat
  const throat = (nu: number): typeof face | null => (nu < -0.45 && !wool ? stuffs.belly : null)
  b.limb(k, root, mid, nape * 1.25, nape, wool ? stuffs.coat : stuffs.coat, (_x, nu) => throat(nu))
  b.limb(k, mid, middle, nape, Math.min(nape, r * 0.82), wool ? stuffs.mark : stuffs.coat, (_x, nu) => throat(nu))
  if (mane) {
    const up = nape * 0.62
    b.limb(k, b.at(0, base.u + up * 1.5, base.f - fore * 0.7), b.at(l * 0.35, mix(base.u, u, 0.5) + arch + up * 0.9, mix(base.f, f, 0.5) - up * Math.sin(angle) - arch), nape * 0.95, nape * 0.72, stuffs.mark)
    b.limb(k, b.at(l * 0.35, mix(base.u, u, 0.5) + arch + up * 0.9, mix(base.f, f, 0.5) - up * Math.sin(angle) - arch), on(0, r * 0.75, -r * 0.35), nape * 0.72, r * 0.55, stuffs.mark)
  }
  if (p.tied) {
    const at = (s: number): Place => b.at(l * s, mix(base.u, u, s) + arch * 0.6, mix(base.f, f, s))
    b.limb(k, at(0.38), at(0.5), nape * (wool ? 1.5 : 1.32), nape * (wool ? 1.42 : 1.22), TIED)
  }
  k.ball(middle, r * b.much, 1, face)
  if (wool) {
    k.ball(on(0, r * 0.7, -r * 0.35), r * 0.86 * b.much, 0.9, stuffs.coat)
  }
  const tip = on(0, -r * 0.24, r * 0.5 + snout)
  if (kind.plan === 'strider') {
    b.limb(k, on(0, -r * 0.1, r * 0.6), tip, r * 0.55, r * 0.16, stuffs.horn)
  } else {
    b.limb(k, on(0, -r * 0.12, r * 0.3), tip, r * 0.78, r * 0.52, face, (_x, nu) => (nu < -0.3 ? stuffs.belly : null))
    b.limb(k, on(-r * 0.16, r * 0.02, r * 0.62 + snout), on(r * 0.16, r * 0.02, r * 0.62 + snout), r * 0.3, r * 0.3, stuffs.nose)
    if (p.chews > 0) {
      b.limb(k, on(0, -r * 0.6, r * 0.5), on(p.chews * 0.25, -r * 0.72, r * 0.3 + snout), r * 0.42, r * 0.36, stuffs.belly)
    }
  }
  for (const side of [1, -1]) {
    const eye = on(side * r * EYE_AT.out, r * EYE_AT.up, r * EYE_AT.ahead)
    k.ball(eye, r * EYE_AT.r * b.much, p.blinks ? 0.25 : 1.15, stuffs.eye)
    if (built.ear > 0) {
      const out = side * r * 0.62
      const flick = side > 0 ? p.wag * 0.25 : 0
      const laid = p.hackles
      b.limb(k, on(out, r * 0.5, -r * 0.3), on(out + side * built.ear * mix(0.72, 0.4, laid), r * 0.5 + built.ear * mix(0.55 + flick, 0.02, laid), -r * 0.55 - built.ear * 0.95 * laid), r * 0.34, r * 0.16, face, (_x, _u, nd) => (nd > 0.55 ? stuffs.belly : null))
    }
  }
  hornsOn(k, b, kind, on, r, p.young)
}
