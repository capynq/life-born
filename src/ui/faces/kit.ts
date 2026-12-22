import type { Rng } from '../../sim/rng'
import type { NodKey } from '../nodText'
import type { Charge, HomeKind } from '../shieldCharges.constants'
import { LIDDED, type EyeKind } from './eyes.constants'
import type { Part, Sculptor, Skin } from './sculptor'
import { SKINS, type Ramp, type SkinName } from './skins.constants'
import type { Pose, Solid, V3 } from './solids'
import { stamp, stroke, type Eye, type StampInks } from './stamps'
import { COATS } from './traits.constants'

/* What a portrait is drawn from: facts the page knows for good (seed, id, charge, turn, home, breakaway) and the moment's (stage, map hue, gone). */
export interface FaceLook {
  seed: number
  civ: number
  charge: Charge | NodKey
  /* How many earlier peoples of this universe were dealt the same charge (app/civFaces.ts). */
  turn: number
  home: HomeKind
  brokeAway: boolean
  stage: number
  /* The map hue, -1 for none. */
  hue: number
  gone: boolean
}

/* The body under the head: its half width, how high the shoulders stand and the neck's half width (0 for none). */
export interface Shoulders {
  wide: number
  high: number
  neck: number
}

type Material = Skin | Ramp
const isRamp = (m: Material): m is Ramp => Array.isArray(m)

/* What a body's drawing fills in (LB-134): solids for the head and the body, eyes, and what is drawn over them. */
export class FaceKit {
  readonly parts: Part[] = []
  readonly eyes: Eye[] = []
  readonly over: ((sculptor: Sculptor, head: Pose) => void)[] = []
  shoulders: Shoulders = { wide: 21, high: 8, neck: 5.5 }
  yaw = -0.36
  pitch = 0.04
  at: readonly [number, number] = [28, 27]
  skin: Ramp = SKINS.tan
  neckSkin: Ramp | null = null
  dressed = true
  private readonly start: number

  constructor(
    readonly rng: Rng,
    readonly look: FaceLook,
    /* 1 while an ear, a fin or a leaf moves, else 0. */
    readonly twitch: number,
  ) {
    let h = Math.imul(look.seed + 1, 0x9e3779b1)
    for (const letter of look.charge) {
      h = Math.imul(h ^ letter.charCodeAt(0), 0x01000193)
    }
    this.start = h >>> 8
  }

  /* The traits that keep two peoples of one charge apart are dealt by turn, not drawn: the coat moves on with every turn, and the shape with every turn and once more with every round of coats, so no pair of them comes back before all are used. */
  coat(charge: Charge): Ramp {
    const coats = COATS[charge]
    this.skin = SKINS[coats[(this.start + this.look.turn) % coats.length]]
    return this.skin
  }

  shape(charge: Charge, shapes: number): number {
    const coats = COATS[charge].length
    return (this.start + (this.look.turn % coats) + Math.floor(this.look.turn / coats)) % shapes
  }

  /* A second colour, dealt by turn too and never the coat's own. */
  accent(names: readonly SkinName[]): Ramp {
    const free = names.filter((name) => SKINS[name] !== this.skin)
    return SKINS[free[((this.start >>> 6) + this.look.turn) % free.length]]
  }

  pick<T>(list: readonly T[]): T {
    return list[this.rng.int(0, list.length)]
  }

  pickSkin(names: readonly SkinName[]): Ramp {
    return SKINS[this.pick(names.filter((name) => SKINS[name] !== this.skin))]
  }

  chance(p: number): boolean {
    return this.rng.next() < p
  }

  of(from: number, to: number): number {
    return this.rng.range(from, to)
  }

  head(solids: readonly Solid[], material: Material, melt = 3): void {
    this.parts.push({ solids, skin: isRamp(material) ? { ramp: material } : material, melt, on: 'head' })
  }

  swell(solids: readonly Solid[], ramp: Ramp, melt = 2): void {
    this.parts.push({ solids, skin: { ramp }, melt, on: 'head', swell: true })
  }

  body(solids: readonly Solid[], material: Material, melt = 3): void {
    this.parts.push({ solids, skin: isRamp(material) ? { ramp: material } : material, melt, on: 'body' })
  }

  eyePair(kind: EyeKind, x: number, y: number, z: number, iris: Ramp, lid = 0): void {
    for (const side of [-1, 1]) {
      this.eyes.push({ kind, at: [side * x, y, z], iris, lid: LIDDED.includes(kind) ? 0 : lid })
    }
  }

  /* A smile `lift` pixels deep (a frown below 0) on a face curving away by `bend`. */
  mouth(y: number, half: number, z: number, lift: number, bend = 0.05, ink = this.skin[0]): void {
    this.line(
      Array.from({ length: 9 }, (_, i): V3 => {
        const x = ((i - 4) / 4) * half
        return [x, y - (lift * x * x) / (half * half), z - x * x * bend]
      }),
      ink,
    )
  }

  line(points: readonly V3[], ink: number): void {
    this.over.push((sculptor, head) => stroke(sculptor, head, points, ink))
  }

  stamp(at: V3, rows: string, inks: StampInks): void {
    this.over.push((sculptor, head) => stamp(sculptor, head, at, rows.split(' '), (sign) => inks[sign]))
  }

  stampPair(x: number, y: number, z: number, rows: string, inks: StampInks): void {
    for (const side of [-1, 1]) {
      this.stamp([side * x, y, z], rows, inks)
    }
  }

  /* 1 on the right while it moves: only one ear, fin or leaf moves at a time. */
  stir(side: number): number {
    return side === 1 ? this.twitch : 0
  }
}

/* A ramp one tone darker, for stripes, seams and spots. */
export const darker = (r: Ramp): Ramp => [r[0], r[0], r[1], r[2], r[3]]

/* Lines `every` apart in a part's own space, for ribs, rings and planks. */
export const ruled = (v: number, every: number): boolean => Math.floor(v + 60) % every === 0
