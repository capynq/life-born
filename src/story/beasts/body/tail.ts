import type { Puppet } from '../../land/near/figure/puppet'
import type { BeastBody } from './beastBody'
import type { Kind } from './kind'
import type { Pose } from './pose'

export function drawTail(k: Puppet, b: BeastBody, { tail, built: { long, hind }, stuffs: { coat, mark, belly }, wool }: Kind, p: Pose): void {
  const from = { u: b.hips + hind * 0.45, f: -long - hind * 0.72 }
  const w = p.wag
  const flies = p.run * p.going
  if (tail === 'stub') {
    k.ball(b.at(w * 0.3, from.u + 0.3, from.f - 0.2), 0.85 * b.much, 1, wool ? coat : belly)
  } else if (tail === 'tuft') {
    const mid = b.at(w * 0.6, from.u - 1.5 + flies * 1.6, from.f - 1.1 - flies)
    const end = b.at(w * 1.8, from.u - 3.5 + flies * 3.6, from.f - 1.3 - flies * 2.4)
    b.limb(k, b.at(0, from.u, from.f), mid, 0.42, 0.34, coat)
    b.limb(k, mid, end, 0.34, 0.32, coat)
    k.ball(end, 0.8 * b.much, 1.15, mark)
  } else if (tail === 'thick') {
    const low = Math.max(1, from.u - 2.2)
    const mid = b.at(w * 0.8, low + flies * 1.4, from.f - 2.1)
    b.limb(k, b.at(0, from.u - 0.6, from.f + 1.2), mid, hind * 0.62, hind * 0.36, coat)
    b.limb(k, mid, b.at(w * 2.2, Math.max(0.6, low - 1.1) + flies * 1.8, from.f - 4.4), hind * 0.36, 0.26, mark)
  } else if (tail === 'long') {
    const a = b.at(w * 0.5, from.u - 1.1 + flies, from.f - 1.4)
    const c = b.at(w * 1.6, from.u - 1.6 + flies * 1.9, from.f - 3.2)
    b.limb(k, b.at(0, from.u, from.f), a, 0.62, 0.52, coat)
    b.limb(k, a, c, 0.52, 0.46, coat)
    b.limb(k, c, b.at(w * 2.6, from.u - 0.2 + flies * 1.6, from.f - 4.4), 0.46, 0.42, mark)
  } else if (tail === 'fan') {
    for (const i of [-1, -0.5, 0, 0.5, 1]) {
      const root = b.at(i * 0.5, from.u + 0.2, from.f + 0.8)
      const mid = b.at(i * 1.5 + w * 0.3, from.u + 1.1 - Math.abs(i) * 0.4, from.f - 1.4)
      b.limb(k, root, mid, 0.6, 0.62, coat)
      b.limb(k, mid, b.at(i * 2.2 + w * 0.6, from.u + 1.9 - Math.abs(i) * 0.7, from.f - 3), 0.62, 0.5, mark)
    }
  }
}
