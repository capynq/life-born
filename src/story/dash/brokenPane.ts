import { clamp, hash, mix, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { BROKEN, CRUSHED, EDGE, KINK, ORIGIN, SHARD, SPLITS } from './brokenPane.constants'

const turn = (a: number): number => a - TAU * Math.floor(a / TAU)

/* The way split `k` has gone by `r` cells out, beside the one it set out on: it kinks here and there. */
function kinkAt(k: number, r: number): number {
  const q = r / KINK.every + hash(k, 78)
  const n = Math.floor(q)
  return mix(hash(k * 17 + n, 79) - 0.5, hash(k * 17 + n + 1, 79) - 0.5, q - n) * ((KINK.by * 2) / (1 + r / KINK.calms))
}

interface Split {
  x: number
  y: number
  a: number
  long: number
}

interface Pane {
  w: number
  h: number
  x: number
  y: number
}

/* The corner of her window where a stone hit it: a few long uneven splits, and between them shards that stand a little askew and bend what is seen through them. Laid out once for a size and a damage, then only looked through. */
export class BrokenPane {
  private key = ''
  /* The shards: each cell shows another one, in another tone. */
  private to = new Int32Array(0)
  private from = new Int32Array(0)
  private tone = new Int16Array(0)
  private seen = new Uint32Array(0)
  private shards = 0
  private edges: { o: number; ink: RGB; a: number }[] = []

  /* `shown` below 1 lets what is behind it come through. */
  paint(p: Screen, much: number, shown = 1): void {
    const step = Math.round(much * BROKEN.steps)
    if (much < BROKEN.from || step === 0 || shown <= 0) {
      return
    }
    const key = `${p.w}x${p.h}:${step}`
    if (key !== this.key) {
      this.key = key
      this.lay({ w: p.w, h: p.h, x: p.w * ORIGIN.x, y: p.h * ORIGIN.y }, step / BROKEN.steps)
    }
    const { px, px32 } = p
    const { to, from, tone, seen, shards } = this
    for (let k = 0; k < shards; k++) {
      seen[k] = px32[from[k]]
    }
    const [r, g, b] = SHARD.shine
    for (let k = 0; k < shards; k++) {
      const c = seen[k]
      const lit = Math.max(0, tone[k])
      const kept = 256 + Math.min(0, tone[k])
      const o = to[k] * 4
      const red = Math.min(255, ((c & 255) * kept + r * lit) >> 8)
      const green = Math.min(255, (((c >> 8) & 255) * kept + g * lit) >> 8)
      const blue = Math.min(255, (((c >> 16) & 255) * kept + b * lit) >> 8)
      if (shown >= 1) {
        px32[to[k]] = (0xff000000 | (blue << 16) | (green << 8) | red) >>> 0
        continue
      }
      px[o] += (red - px[o]) * shown
      px[o + 1] += (green - px[o + 1]) * shown
      px[o + 2] += (blue - px[o + 2]) * shown
    }
    for (const { o, ink, a: full } of this.edges) {
      const a = full * shown
      px[o] += (ink[0] - px[o]) * a
      px[o + 1] += (ink[1] - px[o + 1]) * a
      px[o + 2] += (ink[2] - px[o + 2]) * a
    }
  }

  private lay(pane: Pane, much: number): void {
    const { h } = pane
    /* The worse it is, the further the splits have run. */
    const run = 0.25 + 0.75 * much
    const splits = SPLITS.map(({ a, long }) => ({ x: pane.x, y: pane.y, a, long: long * h * run }))
    const forks = SPLITS.map(({ at, aside, more }, k) => {
      const s = splits[k]
      const from = s.long * at
      const way = s.a + kinkAt(k, from)
      return more === 0 ? null : { x: s.x + Math.cos(way) * from, y: s.y + Math.sin(way) * from, a: way + aside, long: more * h * run }
    })
    this.layShards(pane, splits, forks, much)
    this.edges = []
    for (const [k, split] of [...splits, ...forks].entries()) {
      if (split !== null) {
        this.layEdge(pane, split, k, much)
      }
    }
    this.layCrushed(pane, much)
  }

  private layShards(pane: Pane, splits: readonly Split[], forks: readonly (Split | null)[], much: number): void {
    const { w, h, x, y } = pane
    const reach = h * SHARD.reach * (0.25 + 0.75 * much)
    const size = Math.ceil(reach * 2 + 2) ** 2
    if (this.to.length < size) {
      this.to = new Int32Array(size)
      this.from = new Int32Array(size)
      this.tone = new Int16Array(size)
      this.seen = new Uint32Array(size)
    }
    let n = 0
    for (let j = Math.max(0, Math.floor(y - reach)); j < Math.min(h, y + reach); j++) {
      for (let i = Math.max(0, Math.floor(x - reach)); i < Math.min(w, x + reach); i++) {
        const dx = i + 0.5 - x
        const dy = j + 0.5 - y
        const id = shardAt(splits, forks, i + 0.5, j + 0.5)
        const one = id % 16
        const long = Math.min(reach, Math.max(splits[one].long, splits[(one + 1) % splits.length].long))
        const share = clamp((1 - Math.hypot(dx, dy) / long) * 2.2)
        const bend = share * SHARD.bend * (0.4 + 0.6 * much)
        const sx = Math.round((hash(id, 71) - 0.5) * 2 * bend)
        const sy = Math.round((hash(id, 72) - 0.5) * 2 * bend)
        const lean = hash(id, 73)
        const tone = Math.round(256 * share * (lean > 0.5 ? (lean - 0.5) * 2 : (lean - 0.5) * 2 * SHARD.dark))
        if (sx === 0 && sy === 0 && tone === 0) {
          continue
        }
        this.to[n] = j * w + i
        this.from[n] = clamp(j + sy, 0, h - 1) * w + clamp(i + sx, 0, w - 1)
        this.tone[n++] = tone
      }
    }
    this.shards = n
  }

  private layEdge({ w, h }: Pane, { x, y, a, long }: Split, k: number, much: number): void {
    const flat = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a))
    let was = -1
    for (let at = 0; at < long; at += 0.5) {
      const way = a + (k < SPLITS.length ? kinkAt(k, at) : 0)
      const i = Math.round(x + Math.cos(way) * at)
      const j = Math.round(y + Math.sin(way) * at)
      if (j * w + i === was) {
        continue
      }
      was = j * w + i
      const catches = hash(k * 31 + Math.floor(at / EDGE.run + hash(k, 74)), 75) ** 2
      const c = mix(EDGE.least, EDGE.most, catches) * (1 - 0.75 * (at / long) ** 2) * (0.5 + 0.5 * much)
      this.dot(w, h, i, j, EDGE.light, c)
      this.dot(w, h, i + (flat ? 0 : 1), j + (flat ? 1 : 0), EDGE.dark, 0.55 * c + 0.1)
    }
  }

  /* Crumbs of glass, each in a light of its own. */
  private layCrushed({ w, h, x, y }: Pane, much: number): void {
    const r = h * CRUSHED.r * (0.5 + 0.5 * much)
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        const crumb = Math.floor((i + (j >> 1)) / CRUSHED.crumb) * 57 + Math.floor((j - (i >> 2)) / CRUSHED.crumb)
        const far = Math.hypot(i - x, j - y) / r
        const lit = hash(crumb, 76)
        if (far < 0.55 + 0.45 * hash(crumb, 77)) {
          this.dot(w, h, i, j, lit > 0.45 ? EDGE.light : EDGE.dark, (0.12 + 0.5 * Math.abs(lit - 0.45)) * (1 - 0.6 * far))
        }
      }
    }
  }

  private dot(w: number, h: number, i: number, j: number, ink: RGB, a: number): void {
    if (i >= 0 && j >= 0 && i < w && j < h) {
      this.edges.push({ o: (j * w + i) * 4, ink, a })
    }
  }
}

/* Which shard a place lies in: the one between two splits, the number of the first in the low bits, and which split it is cut off by where that one forks. */
function shardAt(splits: readonly Split[], forks: readonly (Split | null)[], i: number, j: number): number {
  const dx = i - splits[0].x
  const dy = j - splits[0].y
  const r = Math.hypot(dx, dy)
  const a = turn(Math.atan2(dy, dx))
  let k = splits.length - 1
  while (k > 0 && a < splits[k].a + kinkAt(k, r)) {
    k--
  }
  if (k === 0 && a < splits[0].a + kinkAt(0, r)) {
    k = splits.length - 1
  }
  for (const f of [k, (k + 1) % splits.length]) {
    const fork = forks[f]
    if (fork === null) {
      continue
    }
    const { aside } = SPLITS[f]
    const off = turn(Math.atan2(j - fork.y, i - fork.x) - fork.a + aside + Math.PI) - Math.PI
    if ((f === k) === aside > 0 && off * aside > 0 && Math.abs(off) < Math.abs(aside)) {
      return k + 16 * (f + 1)
    }
  }
  return k
}
