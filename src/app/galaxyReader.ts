import type { Galaxy } from '../galaxies/trackerTypes'
import type { HaloRow } from '../galaxies/haloRows'
import { CROWD } from '../render/galaxyBody.constants'
import { crowdOf, type Crowd } from '../render/galaxyCrowd'
import { READ, TURN_MOST_S } from '../render/galaxyForm.constants'
import type { GalaxyForms } from '../render/galaxyFormDraw'
import type { GalaxyBody, GalaxyReading } from '../render/galaxyReading'
import { smooth } from '../render/galaxyShape'
import { Kind } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import { holeAxis } from '../systems/holeAxis'
import type { FrameData } from '../worker/protocol'

type ReadFrame = Pick<FrameData, 'count' | 'kind' | 'id' | 'x' | 'y' | 'vx' | 'vy' | 'mass' | 'age' | 'feed' | 'holeJet' | 'period' | 'hubble' | 'epochTime'>

/* Reads what each galaxy is from its stars, its gas and its hole (LB-134), one or two galaxies a frame and each about every two seconds, and hands it to the painted forms. Its clock turns the discs by the wall and only while the world's own time moves, so a pause holds them, as reduced motion does, and a fast clock never spins them. */
export class GalaxyReader {
  private readonly readAt = new Map<number, number>()
  private lastAt = Number.NaN
  private lastTime = Number.NaN

  constructor(private readonly forms: GalaxyForms, private readonly seed: number) {}

  step(frame: ReadFrame & Pick<FrameData, 'time'>, galaxies: readonly Galaxy[], halos: readonly HaloRow[], worldTime: number, atS: number, still: boolean): void {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.max(0, atS - this.lastAt)
    const turns = worldTime !== this.lastTime && !still
    this.lastAt = atS
    this.lastTime = worldTime
    const bodies = this.forms.follow(galaxies, halos, frame.period, frame.time, turns ? Math.min(TURN_MOST_S, dt) : 0, this.seed)
    let oldest: GalaxyBody | null = null
    let since = atS - READ.every
    let first = 0
    for (const body of bodies) {
      const last = this.readAt.get(body.key)
      if (last === undefined) {
        if (first++ < READ.firstAtOnce) {
          this.take(body, bodies, frame, atS)
        }
      } else if (last <= since) {
        since = last
        oldest = body
      }
    }
    if (oldest !== null && first === 0) {
      this.take(oldest, bodies, frame, atS)
    }
    if (this.readAt.size > 2 * bodies.length + 8) {
      const now = new Set(bodies.map((b) => b.key))
      for (const key of this.readAt.keys()) {
        if (!now.has(key)) {
          this.readAt.delete(key)
        }
      }
    }
  }

  private take(body: GalaxyBody, bodies: readonly GalaxyBody[], frame: ReadFrame, atS: number): void {
    this.readAt.set(body.key, atS)
    const beside = bodies.filter((b) => b !== body && b.uid === body.uid).map((b) => this.forms.placeOf(b))
    this.forms.read(body, readGalaxy(frame, body, this.seed), readCrowd(frame, this.forms.placeOf(body), beside, body.galaxy.members))
  }
}

type Place = ReturnType<GalaxyForms['placeOf']>

/* How a galaxy's own stars lie about the place it is painted at, in its radii. Where two forms share the stars of one record, each star is counted with the nearer. */
export function readCrowd(f: ReadFrame, at: Place, beside: readonly Place[], members: ReadonlySet<number>): Crowd {
  const xs: number[] = []
  const ys: number[] = []
  const reach = CROWD.span * at.radius
  const away = (v: number, from: number): number => (f.period > 0 ? wrapDelta(v - from, f.period) : v - from)
  for (let i = 0; i < f.count; i++) {
    if (f.kind[i] !== Kind.Star) {
      continue
    }
    const dx = away(f.x[i], at.x)
    const dy = away(f.y[i], at.y)
    if (Math.abs(dx) > reach || Math.abs(dy) > reach || !members.has(f.id[i])) {
      continue
    }
    const d = Math.hypot(dx, dy) / at.radius
    if (beside.every((o) => Math.hypot(away(f.x[i], o.x), away(f.y[i], o.y)) / o.radius >= d)) {
      xs.push(dx / at.radius)
      ys.push(dy / at.radius)
    }
  }
  return crowdOf(xs, ys)
}

/* One pass over the bodies inside a galaxy's reach. */
export function readGalaxy(f: ReadFrame, body: Pick<GalaxyBody, 'x' | 'y' | 'r' | 'mass' | 'hole'>, seed: number): GalaxyReading {
  const near: number[] = []
  const dxs: number[] = []
  const dys: number[] = []
  const reach = READ.reach * body.r
  let gas = 0
  let mass = 0
  let age = 0
  let hot = 0
  let ux = 0
  let uy = 0
  let inner = 0
  let feed = 0
  let jet = false
  for (let i = 0; i < f.count; i++) {
    const dx = f.period > 0 ? wrapDelta(f.x[i] - body.x, f.period) : f.x[i] - body.x
    if (dx > reach || dx < -reach) {
      continue
    }
    const dy = f.period > 0 ? wrapDelta(f.y[i] - body.y, f.period) : f.y[i] - body.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d > reach) {
      continue
    }
    if (f.kind[i] === Kind.Dust) {
      gas += f.mass[i]
    } else if (f.kind[i] === Kind.BlackHole && f.id[i] === body.hole) {
      feed = Math.abs(f.feed[i])
      jet = f.holeJet[i] === 1
    } else if (f.kind[i] === Kind.Star) {
      near.push(i)
      dxs.push(dx)
      dys.push(dy)
      mass += f.mass[i]
      age += f.age[i]
      hot += f.mass[i] >= READ.hotMass ? 1 : 0
      if (d < READ.core * body.r) {
        ux += f.vx[i]
        uy += f.vy[i]
        inner++
      }
    }
  }
  ux /= inner || 1
  uy /= inner || 1
  const n = near.length || 1
  const turn = turnOf(f, near, dxs, dys, ux, uy, READ.body * body.r)
  const gasShare = gas / (gas + mass || 1)
  const disc = smooth(READ.spin[0], READ.spin[1], Math.abs(turn.ratio))
  return {
    spin: Math.sign(turn.ratio) * disc,
    life: smooth(READ.gas[0], READ.gas[1], gasShare),
    clump: (1 - disc) * smooth(READ.clumpGas[0], READ.clumpGas[1], gasShare) * smooth(READ.clumpHot[0], READ.clumpHot[1], hot / n),
    age: smooth(READ.age[0], READ.age[1], age / n),
    heavy: smooth(READ.heavy[0], READ.heavy[1], body.mass),
    omega: Math.min(READ.omega[1], Math.max(READ.omega[0], Math.abs(turn.omega) * READ.omegaShare)),
    xx: turn.xx,
    yy: turn.yy,
    xy: turn.xy,
    feed,
    jet,
    axis: body.hole >= 0 ? holeAxis(seed, body.hole, f.epochTime) : 0,
  }
}

/* How one-way the stars inside `reach` turn: their mean speed round the middle over the scatter about it, signed, with their mean rate and second moments. */
function turnOf(f: ReadFrame, near: readonly number[], dxs: readonly number[], dys: readonly number[], ux: number, uy: number, reach: number): { ratio: number; omega: number; xx: number; yy: number; xy: number } {
  let spin = 0
  let inertia = 0
  let sum = 0
  let square = 0
  let xx = 0
  let yy = 0
  let xy = 0
  let n = 0
  for (let k = 0; k < near.length; k++) {
    const x = dxs[k]
    const y = dys[k]
    const d = Math.hypot(x, y)
    if (d > reach || d < 1) {
      continue
    }
    const vx = f.vx[near[k]] - ux + f.hubble * x
    const vy = f.vy[near[k]] - uy + f.hubble * y
    const along = (x * vy - y * vx) / d
    const out = (x * vx + y * vy) / d
    spin += d * along
    inertia += d * d
    sum += along
    square += along * along + out * out
    xx += x * x
    yy += y * y
    xy += x * y
    n++
  }
  if (n < READ.kinStars) {
    return { ratio: 0, omega: 0, xx: xx || 1, yy: yy || 1, xy }
  }
  const mean = sum / n
  return { ratio: mean / Math.sqrt(Math.max(1e-9, square / n - mean * mean)), omega: spin / (inertia || 1), xx, yy, xy }
}
