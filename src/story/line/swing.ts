import { ROPE } from './line.constants'

/* One end of a rope: where it is, how it moves, and how heavy it is; what is fast has `Infinity`. Where there is no height, z is 0. */
export interface End {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  mass: number
}

/* What stands still for good. */
export const fast = (x: number, y: number, z = 0): End => ({ x, y, z, vx: 0, vy: 0, vz: 0, mass: Infinity })

const light = ({ mass }: End): number => (mass === Infinity ? 0 : 1 / mass)

/* A rope between two bodies. It holds nothing until it is tight; then it takes from both what would lengthen it and leaves them the rest, so that a taut one turns speed into a round, and a shorter one turns it faster. It knows of no ground: whoever moves the two asks it before, for their speed, and after, for their places. */
export class Swing {
  /* How hard it is drawn, in cells a second each second for a body of the mass 1; 0 while it hangs. */
  strain = 0

  constructor(public far: End, public near: End, public long: number) {}

  get apart(): number {
    const { far: a, near: b } = this
    return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
  }

  /* How much of it is drawn straight, 0 to 1. */
  get tight(): number {
    return this.long <= 0 ? 1 : Math.min(1, this.apart / this.long)
  }

  /* Shortens it by `reel` cells a second, or lengthens it below 0, between `least` and `most`, and holds back what strains it. */
  pull(dt: number, reel = 0, least = 0, most = Infinity): void {
    const { far: a, near: b } = this
    const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z]
    const d = Math.hypot(dx, dy, dz) || 1e-6
    const [nx, ny, nz] = [dx / d, dy / d, dz / d]
    const [ux, uy, uz] = [b.vx - a.vx, b.vy - a.vy, b.vz - a.vz]
    const out = ux * nx + uy * ny + uz * nz
    const [tx, ty, tz] = [ux - out * nx, uy - out * ny, uz - out * nz]
    const round = Math.hypot(tx, ty, tz)
    /* The faster they go round the harder it is to draw them in. */
    const hard = Math.min(1, (round * round) / d / ROPE.stall)
    const draws = reel > 0 ? reel * (1 - hard) : reel
    if (reel > 0 && this.long > least) {
      this.tires(dt * hard, tx, ty, tz)
    }
    const next = Math.min(Math.max(this.long - draws * dt, Math.min(this.long, least)), Math.max(this.long, most))
    const rate = (next - this.long) / dt
    this.long = next
    this.strain = 0
    if (d + out * dt < next - ROPE.slack || out <= rate) {
      return
    }
    const [wa, wb] = [light(a), light(b)]
    const all = wa + wb
    if (all === 0) {
      return
    }
    /* The rope hangs a little still: it stops them only where it ends. */
    const hangs = Math.max(0, next - rate * dt - d) / dt
    const lost = out - rate - hangs
    if (lost <= 0) {
      return
    }
    const keeps = lost < round * ROPE.turns ? Math.sqrt(round * round + lost * lost) / round - 1 : 0
    const [jx, jy, jz] = [tx * keeps - nx * lost, ty * keeps - ny * lost, tz * keeps - nz * lost]
    const [fa, fb] = [wa / all, wb / all]
    a.vx -= jx * fa
    a.vy -= jy * fa
    a.vz -= jz * fa
    b.vx += jx * fb
    b.vy += jy * fb
    b.vz += jz * fb
    this.strain = lost / dt / all
  }

  /* Where the reel can hardly draw any more it takes their round from them, so that whoever draws comes in at last. */
  private tires(share: number, tx: number, ty: number, tz: number): void {
    const { far: a, near: b } = this
    const all = light(a) + light(b)
    if (all === 0) {
      return
    }
    const takes = 1 - Math.exp(-share * ROPE.tires)
    const [fa, fb] = [(takes * light(a)) / all, (takes * light(b)) / all]
    a.vx += tx * fa
    a.vy += ty * fa
    a.vz += tz * fa
    b.vx -= tx * fb
    b.vy -= ty * fb
    b.vz -= tz * fb
  }

  /* After both have moved: how far each must go for the rope to reach, the far one first. */
  short(): { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number } } | null {
    const { far: a, near: b, long } = this
    const d = this.apart
    const over = d - long
    const [wa, wb] = [light(a), light(b)]
    const all = wa + wb
    if (over <= ROPE.slack || all === 0) {
      return null
    }
    const [x, y, z] = [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d]
    const [ga, gb] = [(over * wa) / all, (-over * wb) / all]
    return { a: { x: x * ga, y: y * ga, z: z * ga }, b: { x: x * gb, y: y * gb, z: z * gb } }
  }

  /* What stood in the way took a part of that: the rope gives by it. */
  gives(): void {
    this.long = Math.max(this.long, this.apart - ROPE.gives)
  }

  /* Which way round the near one goes seen from the front, and how fast: more than 0 with the clock. */
  get round(): number {
    const { far: a, near: b } = this
    const d = this.apart || 1
    return ((b.x - a.x) * (b.vy - a.vy) - (b.y - a.y) * (b.vx - a.vx)) / d
  }
}
