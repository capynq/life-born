import { clamp, hash, mix, smooth, TAU } from '../../../base/math'
import { CRACK, GRAIN, GRASS, LEAF, LOOKS, MOST, PEBBLE, RIPPLE, STRAW, STUFFS, TILE, TUFT, WANDER, type Stuff } from './detail.constants'

type Range = readonly [number, number]

/* A piece of ground that repeats, `fine` points a cell: how much lighter or darker each point is. */
class Leaf {
  readonly side: number
  readonly light: Float32Array

  constructor(readonly fine: number) {
    this.side = TILE * fine
    this.light = new Float32Array(this.side * this.side)
  }

  put(i: number, j: number, v: number): void {
    const { side } = this
    this.light[(((j % side) + side) % side) * side + (((i % side) + side) % side)] = v
  }

  /* A point half covered takes half. */
  lay(i: number, j: number, v: number, a: number): void {
    const { side, light } = this
    const o = (((j % side) + side) % side) * side + (((i % side) + side) % side)
    light[o] += (v - light[o]) * a
  }
}

const within = ([a, b]: Range, n: number, salt: number): number => mix(a, b, hash(n, salt))

/* What takes long is made bit by bit: it may rest at each of its yields. */
type Slices<T = void> = Generator<void, T>

/* So many of a kind, the furthest first, so that the near ones stand before them. */
function* scatter(many: number, salt: number, each: (x: number, y: number, k: number) => void): Slices {
  const n = Math.round(many * TILE * TILE)
  for (let k = 0; k < n; k++) {
    each(hash(k, salt) * TILE, ((k + hash(k, salt + 1)) / n) * TILE, k)
    if (k % LOOKS === 0) {
      yield
    }
  }
}

interface Blades {
  many: number
  tall: Range
  wide: number
  lean: number
  light: number
  dark: number
}

/* Blades that stand up from their roots, lit at the tip, each with a little dark at its foot. */
function blades(l: Leaf, { many, tall, wide, lean, light, dark }: Blades, salt: number): Slices {
  const { fine } = l
  return scatter(many, salt, (x, y, k) => {
    const high = within(tall, k, salt + 2) * fine
    const bow = (hash(k, salt + 3) - 0.5) * 2 * lean * fine
    const own = mix(0.35, 1, hash(k, salt + 4))
    for (let j = 0; j < high; j++) {
      const f = j / high
      const half = Math.max(0.5, (wide * fine * (1 - f * 0.7)) / 2)
      const at = x * fine + bow * f * f
      for (let i = Math.floor(at - half); i <= Math.floor(at + half - 0.01); i++) {
        l.put(i, Math.round(y * fine) - j, mix(-dark * own, light * own, Math.min(1, f * 1.7)))
      }
    }
  })
}

/* Round small things, lit from above and to one side, with a shadow under them. */
function rounds(l: Leaf, many: number, r: Range, light: number, dark: number, salt: number, flat = 0.78): Slices {
  const { fine } = l
  return scatter(many, salt, (x, y, k) => {
    const far = Math.max(0.8, within(r, k, salt + 2) * fine)
    const [cx, cy] = [x * fine, y * fine]
    const high = far * flat
    for (let j = Math.floor(-high); j <= high + 1; j++) {
      for (let i = Math.floor(-far); i <= far + 1; i++) {
        const d = Math.hypot(i / far, j / high)
        const under = Math.hypot((i - far * 0.25) / far, (j - high * 0.45) / high)
        if (d <= 1) {
          const up = -(i * 0.5 + j) / far
          l.put(Math.round(cx + i), Math.round(cy + j), up > 0.35 ? light : up < -0.3 ? -dark * 0.55 : light * 0.3)
        } else if (under <= 1) {
          l.put(Math.round(cx + i), Math.round(cy + j), -dark)
        }
      }
    }
  })
}

/* Fine lines that run on and bend: cracks in stone, and the small waves of still water. */
function lines(l: Leaf, { many, long, light, dark }: { many: number; long: Range; light: number; dark: number }, bends: number, salt: number): Slices {
  const { fine } = l
  return scatter(many, salt, (x, y, k) => {
    let way = bends > 0 ? hash(k, salt + 3) * TAU : 0
    let [cx, cy] = [x * fine, y * fine]
    const n = within(long, k, salt + 2) * fine
    for (let s = 0; s < n; s++) {
      const a = Math.sin((s / n) * Math.PI)
      way += (hash(k * 97 + Math.floor(s / fine), salt + 4) - 0.5) * bends
      cx += Math.cos(way)
      cy += Math.sin(way) * 0.7
      l.lay(Math.round(cx), Math.round(cy), -dark, a)
      l.lay(Math.round(cx), Math.round(cy) + 1, light, a)
    }
  })
}

/* Nothing grows or lies there. */
function* bare(): Slices {}

const DRAWN: Readonly<Record<Stuff, (l: Leaf) => Slices>> = {
  plain: bare,
  grass: (l) => blades(l, GRASS, 11),
  *dry(l) {
    yield* blades(l, TUFT, 21)
    yield* rounds(l, PEBBLE.dry.many, PEBBLE.dry.r, PEBBLE.light, PEBBLE.dark, 26)
  },
  sand: (l) => rounds(l, PEBBLE.sand.many, PEBBLE.sand.r, PEBBLE.light, PEBBLE.dark, 31),
  *rock(l) {
    yield* lines(l, CRACK, 1.3, 41)
    yield* rounds(l, PEBBLE.rock.many, PEBBLE.rock.r, PEBBLE.light, PEBBLE.dark, 46)
  },
  snow: bare,
  leaf: (l) => rounds(l, LEAF.many, LEAF.r, LEAF.light, LEAF.dark, 51, 0.8),
  *bark(l) {
    for (let i = 0; i < l.side; i++) {
      yield
      for (let j = 0; j < l.side; j++) {
        l.light[j * l.side + i] = (hash(Math.floor(i / Math.max(1, l.fine / 3)), 61) - 0.5) * 44
      }
    }
  },
  thatch: (l) => {
    const { many, long, wide, lean, light, dark } = STRAW
    const { fine } = l
    return scatter(many, 91, (x, y, k) => {
      const n = within(long, k, 93) * fine
      const own = hash(k, 95) < 0.5 ? light * hash(k, 96) : -dark * hash(k, 96)
      const bow = (hash(k, 94) - 0.5) * 2 * lean * fine
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < Math.max(1, wide * fine); i++) {
          l.put(Math.floor(x * fine + (bow * j) / n) + i, Math.round(y * fine) + j, own * (1 - (0.6 * j) / n))
        }
      }
    })
  },
  water: (l) => lines(l, RIPPLE, 0, 71),
}

interface Wander {
  readonly x: Float32Array
  readonly y: Float32Array
}

/* Soft noise that repeats with the tile, -1 to 1, for all its points. */
function* noiseOf(fine: number, over: number, salt: number): Slices<Float32Array> {
  const n = Math.round(TILE / over)
  const side = TILE * fine
  const table = Float32Array.from({ length: n * n }, (_, k) => hash(k, salt))
  const at = Array.from({ length: side }, (_, i) => ((i + 0.5) / side) * n)
  const first = Int32Array.from(at)
  const share = Float32Array.from(at, (v, i) => smooth(0, 1, v - first[i]))
  const out = new Float32Array(side * side)
  for (let j = 0; j < side; j++) {
    const up = first[j] * n
    const low = ((first[j] + 1) % n) * n
    const g = share[j]
    yield
    for (let i = 0; i < side; i++) {
      const a = first[i]
      const b = a + 1 === n ? 0 : a + 1
      const f = share[i]
      const top = table[up + a] + (table[up + b] - table[up + a]) * f
      const under = table[low + a] + (table[low + b] - table[low + a]) * f
      out[j * side + i] = (top + (under - top) * g) * 2 - 1
    }
  }
  return out
}

/* How far the rims wander is one for all stuffs of a fineness; the last one is kept. */
const wanders = new Map<number, Wander>()

function* wanderOf(fine: number): Slices<Wander> {
  const had = wanders.get(fine)
  if (had !== undefined) {
    return had
  }
  const one = { x: yield* noiseOf(fine, WANDER.over, 1), y: yield* noiseOf(fine, WANDER.over, 2) }
  wanders.clear()
  wanders.set(fine, one)
  return one
}

/* The lowest bits of a point say which of the nine cells about it gives its colour, the rest how much lighter or darker it is. */
export const CELL_BITS = 4
export const LIGHT_MID = 128

const packed = (dx: number, dy: number, light: number): number => ((Math.round(clamp(light, -MOST, MOST)) + LIGHT_MID) << CELL_BITS) | ((dy + 1) * 3 + dx + 1)

/* The small things of one stuff: walls and roofs keep their straight rims, all else has ragged ones. */
export function* detailOf(stuff: Stuff, fine: number): Slices<Uint16Array> {
  const much = Math.min(1, 0.4 + fine * 0.15)
  const l = new Leaf(fine)
  yield* DRAWN[stuff](l)
  const { side } = l
  const far = stuff === 'plain' || stuff === 'bark' ? 0 : WANDER.far * (stuff === 'water' ? 0.8 : 1)
  const out = new Uint16Array(side * side)
  const salt = STUFFS.indexOf(stuff) * 7 + 80
  const wander = yield* wanderOf(fine)
  for (let j = 0; j < side; j++) {
    const y = (j + 0.5) / fine
    yield
    for (let i = 0; i < side; i++) {
      const x = (i + 0.5) / fine
      const o = j * side + i
      let dx = 0
      let dy = 0
      if (far > 0) {
        const frays = (hash(o, 5) - 0.5) * WANDER.frays
        dx = Math.floor((x % 1) + wander.x[o] * far + frays)
        dy = Math.floor((y % 1) + wander.y[o] * far + frays)
      }
      out[o] = packed(clamp(dx, -1, 1), clamp(dy, -1, 1), (l.light[o] + (hash(o, salt) - 0.5) * 2 * GRAIN[stuff]) * much)
    }
  }
  return out
}
