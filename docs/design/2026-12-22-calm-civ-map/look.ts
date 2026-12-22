import { hash32 } from './src/sim/rng'
import { Kind } from './src/sim/bodies'
import { haloRowsOf } from './src/galaxies/haloRows'
import { nearImage } from './src/render/period'
export const U = 1 / 4294967296
export const h01 = (s: number, i: number): number => hash32(s >>> 0, i) * U
export const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/* One galaxy's look. Everything but the seeded taste comes from its halo row and its member stars. */
export interface Look {
  seed: number; name: string; n: number
  cx: number; cy: number          /* halo x, y */
  R: number                       /* world radius: halo rt, steady */
  mass: number                    /* halo stellarMass */
  disc: number                    /* 0 ball .. 1 thin disc: v/sigma */
  gas: number; hot: number        /* gas share, share of massive stars: blue light, knots and dust */
  gold: number                    /* 0 young pale core .. 1 old deep orange: mean star age */
  feed: number                    /* |Eddington ratio| of the central hole */
  jet: boolean
  hand: number; omega: number     /* spin of the members: arms trail it */
  q: number; pa: number           /* tilt */
  arms: number; pitch: number; bar: number; ring: number; bulge: number; phase: number
  clump: number                   /* irregular: gas rich and not turning */
  shells: number                  /* a ball that ate another galaxy */
  tail: { ang: number; d: number; near: number; mass: number } | null
}
const cache = new WeakMap<object, Look[]>()
export function looksOf(r: any): Look[] {
  const got = cache.get(r); if (got) return got
  const P = r.period, hs = haloRowsOf(r.halos).map((q) => ({ x: q.x, y: q.y, R: q.rt * 0.95, mass: q.stellarMass, hole: q.centralHoleId, key: q.uid }))
  const gal = r.list.filter((g: any) => g.established && g.count >= 8)
  const bodies = [...hs.filter((q) => gal.some((g: any) => Math.hypot(nearImage(q.x, g.cx, P) - g.cx, nearImage(q.y, g.cy, P) - g.cy) < 1.5 * Math.max(q.R, g.radius)))]
  /* a dwarf with no halo of its own takes its size from its stars */
  for (const g of gal) if (!hs.some((q) => Math.hypot(nearImage(q.x, g.cx, P) - g.cx, nearImage(q.y, g.cy, P) - g.cy) < Math.max(1.2 * q.R, 1.2 * g.radius))) bodies.push({ x: g.cx, y: g.cy, R: 38 * Math.sqrt(g.count / 10), mass: g.stellarMass, hole: -1, key: 500 + g.uid })
  const out: Look[] = bodies.map((b) => {
    let vx = 0, vy = 0, n = 0; const xs: number[] = [], ys: number[] = [], is: number[] = []; let hot = 0, age = 0, gas = 0, m = 0, feed = 0, jet = false
    for (let i = 0; i < r.count; i++) {
      const x = nearImage(r.x[i], b.x, P) - b.x, y = nearImage(r.y[i], b.y, P) - b.y, d = Math.hypot(x, y)
      if (r.id[i] === b.hole) { feed = Math.abs(r.feed[i]); jet = r.holeJet[i] === 1 }
      if (d > b.R * 1.1) continue
      if (r.kind[i] === Kind.Dust) gas += r.mass[i]
      if (r.kind[i] !== Kind.Star) continue
      xs.push(x); ys.push(y); is.push(i); m += r.mass[i]; age += r.age[i]; if (r.mass[i] >= 16) hot++
      if (d < b.R * 0.4) { vx += r.vx[i]; vy += r.vy[i]; n++ }
    }
    vx /= n || 1; vy /= n || 1
    let L = 0, I = 0, xx = 0, yy = 0, xy = 0, vt = 0, v2 = 0, c = 0
    is.forEach((i, k) => { const x = xs[k], y = ys[k], d = Math.hypot(x, y); if (d > b.R * 0.7 || d < 1) return; const a = r.vx[i] - vx + r.hubble * x, e = r.vy[i] - vy + r.hubble * y, t = (x * e - y * a) / d, u = (x * a + y * e) / d; L += d * t; I += d * d; vt += t; v2 += t * t + u * u; c++; xx += x * x; yy += y * y; xy += x * y })
    const mv = vt / (c || 1), sig = Math.sqrt(Math.max(1e-9, v2 / (c || 1) - mv * mv)), vos = c >= 12 ? Math.abs(mv) / sig : 0
    const ha = (xx + yy) / 2, sp = Math.hypot((xx - yy) / 2, xy), mq = ha > 0 ? Math.sqrt(Math.max(0, ha - sp) / (ha + sp)) : 1
    const seed = hash32((b.key + 1) * 7919, r.seed * 31 + 77), H = (i: number): number => h01(seed, i)
    const disc = sm(0.16, 0.7, vos), gs = gas / (gas + m || 1), hs2 = hot / (is.length || 1)
    let near: Look['tail'] = null
    for (const o of bodies) if (o !== b) { const dx = nearImage(o.x, b.x, P) - b.x, dy = nearImage(o.y, b.y, P) - b.y, d = Math.hypot(dx, dy); const k = d / (b.R + o.R); if (k < 2.2 && (near === null || k < near.d)) near = { ang: Math.atan2(dy, dx), d: k, near: 1 - sm(1.2, 2.2, k), mass: o.mass / b.mass } }
    return {
      seed, name: r.list.find((g: any) => g.key === b.key || Math.hypot(nearImage(g.cx, b.x, P) - b.x, nearImage(g.cy, b.y, P) - b.y) < 5)?.name ?? '', n: is.length, cx: b.x, cy: b.y, R: b.R, mass: b.mass, disc, gas: gs, hot: hs2, gold: sm(200, 2400, age / (is.length || 1)), feed, jet,
      hand: Math.sign(L) || 1, omega: Math.min(0.06, Math.abs(L / (I || 1)) * 0.5),
      /* tilt: a disc keeps its own seeded tilt, a ball the shape its stars show */
      q: disc > 0.35 ? mix(0.34, 0.95, H(11)) : mix(0.72, 1, sm(0.5, 1, mq)), pa: disc > 0.35 ? H(12) * Math.PI : 0.5 * Math.atan2(2 * xy, xx - yy),
      arms: H(7) < 0.72 ? 2 : H(7) < 0.88 ? 3 : 4, pitch: mix(19, 31, H(3)) * Math.PI / 180, bar: H(8) < 0.4 ? mix(0.26, 0.36, H(9)) : 0, ring: H(10) < 0.35 ? 1 : 0,
      bulge: mix(0.09, 0.17, H(6)) * mix(0.85, 1.25, sm(900, 4500, b.mass)), phase: H(4) * 6.283,
      clump: (1 - disc) * sm(0.06, 0.16, gs) * sm(0.1, 0.28, hs2), shells: (1 - disc) * (H(13) < 0.5 ? 1 : 0) * sm(1500, 4000, b.mass), tail: near,
    }
  })
  cache.set(r, out); return out
}
if (import.meta.main) { const { load } = await import('./base'); for (const n of process.argv.slice(2)) { const r = load(n); console.log('##', n, Math.round(r.period)); for (const l of looksOf(r)) console.log(l.name.padEnd(11), 'n', l.n, 'R', l.R | 0, 'M', l.mass | 0, 'disc', l.disc.toFixed(2), 'gas', l.gas.toFixed(2), 'hot', l.hot.toFixed(2), 'gold', l.gold.toFixed(2), 'feed', l.feed.toFixed(2), 'clump', l.clump.toFixed(2), 'q', l.q.toFixed(2), 'arms', l.arms, 'bar', l.bar.toFixed(2), 'tail', l.tail ? l.tail.d.toFixed(2) : '-', '@', l.cx | 0, l.cy | 0) } }
