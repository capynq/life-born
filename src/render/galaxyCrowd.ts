import { CROWD } from './galaxyBody.constants'
import { smooth } from './galaxyShape'

/* How a galaxy's own stars lie about its painted form: their soft crowding, on a grid of CROWD.side cells over CROWD.span radii each way, and how well the form agrees with them, 0 to 1. A settled galaxy agrees; a very young one, or one that meets another, may lie well away from its form, and there the light follows the stars. */
export interface Crowd {
  cells: Float32Array
  agree: number
}

const { side, span, soft } = CROWD
export const CROWD_SCALE = side / (2 * span)

const medianOf = (values: readonly number[]): number => Float64Array.from(values).sort()[values.length >> 1]

/* How well a form agrees with stars at these places about its middle, in its radii: most of them inside it, and round the same middle. */
export function agreementOf(xs: readonly number[], ys: readonly number[]): number {
  if (xs.length === 0) {
    return 1
  }
  const inside = xs.filter((x, k) => Math.hypot(x, ys[k]) < 1).length / xs.length
  return smooth(CROWD.inside[0], CROWD.inside[1], inside) * (1 - smooth(CROWD.off[0], CROWD.off[1], Math.hypot(medianOf(xs), medianOf(ys))))
}

/* A star is shared over the four cells round it and the grid is then blurred along x and along y: the sharing spreads it a little by itself, which the blur leaves out. */
const REACH = Math.ceil(2.5 * soft * CROWD_SCALE)
const BLUR = Float32Array.from({ length: 2 * REACH + 1 }, (_, i) => Math.exp(-((i - REACH) ** 2) / (2 * ((soft * CROWD_SCALE) ** 2 - 1 / 6))))
const shared = new Float32Array(side * side)
const across = new Float32Array(side * side)

/* Blurs one line of `from` into `to`: `begin` is its first cell and `step` the way to the next. */
function blurLine(from: Float32Array, to: Float32Array, begin: number, step: number): void {
  for (let i = 0; i < side; i++) {
    let all = 0
    for (let d = Math.max(-REACH, -i); d <= Math.min(REACH, side - 1 - i); d++) {
      all += from[begin + (i + d) * step] * BLUR[d + REACH]
    }
    to[begin + i * step] = all
  }
}

function shareStars(xs: readonly number[], ys: readonly number[]): void {
  shared.fill(0)
  for (let k = 0; k < xs.length; k++) {
    const x = xs[k] * CROWD_SCALE + side / 2 - 0.5
    const y = ys[k] * CROWD_SCALE + side / 2 - 0.5
    const i = Math.floor(x)
    const j = Math.floor(y)
    if (i < 0 || j < 0 || i >= side - 1 || j >= side - 1) {
      continue
    }
    const u = x - i
    const v = y - j
    const o = j * side + i
    shared[o] += (1 - u) * (1 - v)
    shared[o + 1] += u * (1 - v)
    shared[o + side] += (1 - u) * v
    shared[o + side + 1] += u * v
  }
}

/* The outermost cells stay dark, so that the light ends before the grid does. */
export function crowdOf(xs: readonly number[], ys: readonly number[]): Crowd {
  const cells = new Float32Array(side * side)
  shareStars(xs, ys)
  for (let j = 0; j < side; j++) {
    blurLine(shared, across, j * side, 1)
  }
  for (let i = 1; i < side - 1; i++) {
    blurLine(across, cells, i, side)
  }
  cells.fill(0, 0, side)
  cells.fill(0, side * (side - 1))
  let most: number = CROWD.few
  for (const v of cells) {
    most = Math.max(most, v)
  }
  for (let i = 0; i < cells.length; i++) {
    cells[i] = CROWD.light * Math.pow(cells[i] / most, CROWD.power)
  }
  return { cells, agree: agreementOf(xs, ys) }
}

/* Moves a crowd towards a newer one by a share of the way. */
export function easeCrowd(crowd: Crowd, goal: Crowd, share: number): void {
  if (crowd === goal || share <= 0) {
    return
  }
  crowd.agree += (goal.agree - crowd.agree) * share
  for (let i = 0; i < crowd.cells.length; i++) {
    crowd.cells[i] += (goal.cells[i] - crowd.cells[i]) * share
  }
}

/* The light of the crowd at a place about the form's middle, in its radii; nothing past the grid. */
export function crowdAt(crowd: Crowd, x: number, y: number): number {
  const fx = x * CROWD_SCALE + side / 2 - 0.5
  const fy = y * CROWD_SCALE + side / 2 - 0.5
  const i = Math.floor(fx)
  const j = Math.floor(fy)
  if (i < 0 || j < 0 || i >= side - 1 || j >= side - 1) {
    return 0
  }
  const { cells } = crowd
  const u = fx - i
  const o = j * side + i
  const top = cells[o] + (cells[o + 1] - cells[o]) * u
  const low = cells[o + side] + (cells[o + side + 1] - cells[o + side]) * u
  return top + (low - top) * (fy - j)
}
