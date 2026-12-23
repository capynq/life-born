import { BAKE_POINTS, BAKE_STEP, FINE_POINTS, MAP_H, MAP_W, REVEAL_FRAMES, TONE_UNITS, type StarKind } from './closeStar.constants'
import type { StarSurfaceLook } from './closeStarLook'
import { StarField } from './starField'
import { paintSpot, spotsOfLook, type Spot } from './starSpots'

const TAU = 2 * Math.PI
const COS = Float64Array.from({ length: MAP_W }, (_, x) => Math.cos(((x + 0.5) / MAP_W) * TAU))
const SIN = Float64Array.from({ length: MAP_W }, (_, x) => Math.sin(((x + 0.5) / MAP_W) * TAU))

/* The pattern of one kind of star, baked a slice at a time: first a point in every BAKE_STEP each way, standing for all round it, then the points half as far apart, down to every one. */
export class Skin {
  readonly kind: StarKind
  /* The tone of each point in the high byte, signed, and where it is in its pulse in the low one: one read a pixel. */
  readonly points: Int16Array
  private readonly field: StarField
  private apart = BAKE_STEP
  private line = 0

  constructor(kind: StarKind, seed: number, points: Int16Array) {
    this.kind = kind
    this.points = points
    this.field = new StarField(kind, seed)
  }

  /* Every point stands for something. */
  get ready(): boolean {
    return this.apart < BAKE_STEP
  }

  /* All but the last points are its own. */
  get fine(): boolean {
    return this.apart <= 1
  }

  get whole(): boolean {
    return this.apart < 1
  }

  bake(): void {
    for (let left: number = this.fine ? FINE_POINTS : BAKE_POINTS; left > 0 && !this.whole; ) {
      left -= this.bakeLine()
      this.line += this.apart
      if (this.line >= MAP_H) {
        this.line = 0
        this.apart /= 2
      }
    }
  }

  private bakeLine(): number {
    const { field, points, apart, line } = this
    const had = apart < BAKE_STEP && line % (2 * apart) === 0
    const by = had ? 2 * apart : apart
    const lat = ((line + 0.5) / MAP_H - 0.5) * Math.PI
    const across = Math.cos(lat)
    const up = Math.sin(lat)
    for (let x = had ? apart : 0; x < MAP_W; x += by) {
      field.at(across * COS[x], up, across * SIN[x])
      const point = (Math.max(-127, Math.min(127, Math.round(field.tone * TONE_UNITS))) << 8) | field.phase
      for (let y = line; y < line + apart; y++) {
        points.fill(point, y * MAP_W + x, y * MAP_W + x + apart)
      }
    }
    return MAP_W / by
  }
}

/* The surface of one star, made in slices of well under a millisecond (one `step` a drawn frame). A star that changes its kind keeps the surface it has until the new one is made, which then comes in over it; only another star starts from nothing. Spots are painted on a sheet of their own, one a slice. */
export class StarMap {
  now: Skin | null = null
  next: Skin | null = null
  marks = new Uint8Array(MAP_W * MAP_H)
  builds = 0
  private spareMarks = new Uint8Array(MAP_W * MAP_H)
  private sparePoints: Int16Array | null = null
  private seed = Number.NaN
  private spotKey = ''
  private toPaint: Spot[] | null = null
  private shown = 0
  private over = 0

  get whole(): boolean {
    return this.now !== null && this.now.whole && this.next === null && this.toPaint === null
  }

  /* How far the next kind's surface has come in over this one. */
  get share(): number {
    return this.over / REVEAL_FRAMES
  }

  /* One slice of what the look still owes; the share of the surface that shows, 0 to 1. */
  step(look: StarSurfaceLook): number {
    this.turnTo(look)
    const { now, next } = this
    if (now === null) {
      return 0
    }
    if (next?.fine === true) {
      this.over++
    }
    if (next !== null && !next.fine) {
      next.bake()
    } else if (now.ready && this.owesSpots({ ...look, kind: now.kind })) {
      this.paintNext()
    } else {
      ;(next ?? now).bake()
    }
    this.shown = now.ready ? Math.min(REVEAL_FRAMES, this.shown + 1) : 0
    if (next !== null && this.over >= REVEAL_FRAMES) {
      this.sparePoints = now.points
      this.now = next
      this.next = null
      this.over = 0
    }
    return this.shown / REVEAL_FRAMES
  }

  private turnTo({ kind, seed }: StarSurfaceLook): void {
    if (seed !== this.seed || this.now === null || (!this.now.ready && this.now.kind !== kind)) {
      this.seed = seed
      this.sparePoints = this.now?.points ?? this.sparePoints
      this.now = this.skinOf(kind)
      this.next = null
      this.over = 0
      this.shown = 0
      this.spotKey = ''
      this.toPaint = null
      this.marks.fill(0)
    } else if (this.over === 0 && (this.next?.kind ?? this.now.kind) !== kind) {
      this.sparePoints = this.next?.points ?? this.sparePoints
      this.next = this.now.kind === kind ? null : this.skinOf(kind)
    }
  }

  private skinOf(kind: StarKind): Skin {
    const points = this.sparePoints ?? new Int16Array(MAP_W * MAP_H)
    this.sparePoints = null
    this.builds++
    return new Skin(kind, this.seed, points)
  }

  private owesSpots(look: StarSurfaceLook): boolean {
    const key = `${look.kind}|${look.spots}`
    if (key !== this.spotKey) {
      this.spotKey = key
      this.toPaint = spotsOfLook(look)
      this.spareMarks.fill(0)
    }
    return this.toPaint !== null
  }

  private paintNext(): void {
    const spot = this.toPaint?.pop()
    if (spot !== undefined) {
      paintSpot(this.spareMarks, spot)
      return
    }
    ;[this.marks, this.spareMarks] = [this.spareMarks, this.marks]
    this.toPaint = null
  }
}
