import { TAU } from '../../base/math'
import { line, moved, ring, type Line, type P } from '../../scan/holo/lines'

/* Half the outline of a boot from the toes to the heel: how far along, how far to the side. */
const EDGE = [[1, 0], [0.92, 0.24], [0.62, 0.36], [0.25, 0.32], [-0.02, 0.24], [-0.2, 0.22], [-0.24, 0.28], [-0.62, 0.3], [-0.88, 0.2], [-0.95, 0]] as const
/* What is broken out of the heel. */
const BITE = [[-0.5, 0.31], [-0.52, 0.12], [-0.68, 0.06], [-0.78, 0.16], [-0.84, 0.24]] as const
const RIBS = [0.7, 0.5, 0.3, 0.1, -0.38, -0.5] as const
const TILT = 0.55

/* Leaning toward one, so that the sole is seen. */
const leaning = (lines: Line[]): Line[] => moved(lines, ([x, y, z]) => [x, y * TILT + z * 0.8, z * 0.6 - y])

/* The boot one wears, as its print shows it: ribs, and a bite in the heel. */
export function printLines(): Line[] {
  const at = (y: number) => ([x, z]: readonly [number, number]): P => [x, y, z]
  const whole = EDGE.map(([x, z]): readonly [number, number] => [x, -z]).reverse()
  const bitten = [...EDGE.slice(0, 7), ...BITE, ...EDGE.slice(9)]
  const sole = (y: number): Line => line(0, ...bitten.map(at(y)), ...whole.map(at(y)))
  return leaning([sole(0.05), sole(-0.05), ...RIBS.map((x) => line(1, [x, 0.06, -0.22], [x - 0.06, 0.06, 0], [x, 0.06, 0.22])), line(2, ...BITE.map(at(0.05)))])
}

/* Two hoops side by side, each with the strap that holds a boot. */
export function hoopsLines(): Line[] {
  const one = (side: number): Line[] => [
    ...[-0.1, 0.1].map((z) => line(0, ...moved([line(0, ...ring(0.44, 0))], ([x, , y]) => [x + side * 0.52, y * 0.86, z])[0].p)),
    ...Array.from({ length: 8 }, (_, k): Line => {
      const [c, s] = [Math.cos((k / 8) * TAU) * 0.44, Math.sin((k / 8) * TAU) * 0.38]
      return line(0, [c + side * 0.52, s, -0.1], [c + side * 0.52, s, 0.1])
    }),
    line(1, [side * 0.52 - 0.24, 0.32, 0.12], [side * 0.52 - 0.2, 0.62, 0.12], [side * 0.52 + 0.2, 0.62, 0.12], [side * 0.52 + 0.24, 0.32, 0.12]),
  ]
  return [...one(-1), ...one(1)]
}

const TOP: P = [0, 1, 0]
const FOOT: P = [0, -1, 0]

/* A stone with six long faces, and what holds it up. */
export function gleamLines(): Line[] {
  const round = ring(0.62, 0.12)
  return [line(0, ...round), ...round.filter((_, k) => k % 2 === 0).flatMap((q): Line[] => [line(0, TOP, q), line(0, q, FOOT)]), ...[-0.4, 0.5].map((y) => line(2, ...ring(0.95, y)))]
}

/* The lump in its cradle at her engine: three rings about it. */
export function heartLines(): Line[] {
  const stone = moved(gleamLines().filter((l) => l.c !== 2), ([x, y, z]) => [x * 0.5, y * 0.5, z * 0.5])
  const hoop = line(1, ...ring(0.95, 0))
  return [...stone, hoop, ...moved([hoop], ([x, y, z]) => [x, z, y]), ...moved([hoop], ([x, y, z]) => [y, x, z])]
}
