import { box, piece, round, type Piece } from '../ships/polyPicture'
import { ROLE } from '../ships/inks'

/* The flagships of the famous peoples (LB-143, step 10; who they are is in ui/nodText.ts): one shape each that no family of blueprints can make, about the joke of that people and never the ship of any film or game. The drawings are the game's own. */

const { hull, trim, dark, glass, cargoA, cargoB, panel, lamp, ore, green, gun, engine, plain } = ROLE

const cell = (x: number, y: number): Piece[] => [piece(hull, round(x, y, 0.155, 0.155, 6)), piece(trim, round(x, y, 0.1, 0.1, 6), false, 9), piece(dark, round(x, y, 0.06, 0.06, 6), false, 14), piece(lamp, [x, y], false, 18)]

const BEADS: readonly (readonly [number, number])[] = [[0.13, 0.125], [0.29, 0.14], [0.44, 0.13], [0.58, 0.11], [0.7, 0.09], [0.81, 0.068], [0.9, 0.048]]

const LOGS: readonly (readonly [number, number, number])[] = [[-0.21, 0.13, 0.86], [-0.125, 0.04, 0.95], [-0.04, 0.1, 0.9], [0.045, 0.02, 0.97], [0.13, 0.08, 0.88], [0.215, 0.16, 0.93]]

const EGGS: readonly (readonly [number, number])[] = [[0.22, 0], [0.4, -0.13], [0.4, 0.13], [0.6, 0], [0.76, -0.14], [0.76, 0.14]]

/* A gear's rim, its teeth square. */
function gear(x: number, r: number, teeth: number): number[] {
  const out: number[] = []
  for (let k = 0; k < teeth * 4; k++) {
    const far = k % 4 < 2 ? r : r * 0.8
    const a = (2 * Math.PI * (k + (k % 2 === 0 ? 0.15 : -0.15))) / (teeth * 4)
    out.push(x + far * Math.cos(a), far * Math.sin(a))
  }
  return out
}

/* An arm of a wheel at `turn`, from its hub at (0.5, 0), with a pod at its end. */
function arm(turn: number): Piece[] {
  const c = Math.cos(2 * Math.PI * turn)
  const s = Math.sin(2 * Math.PI * turn)
  const at = (far: number, side: number): number[] => [0.5 + far * c - side * s, far * s + side * c]
  const [px, py] = at(0.37, 0)
  return [piece(hull, [...at(0.05, -0.05), ...at(0.36, -0.028), ...at(0.36, 0.028), ...at(0.05, 0.05)]), piece(trim, round(px, py, 0.1, 0.1, 10)), piece(dark, round(px, py, 0.045, 0.045, 8), false, 20)]
}

export const ODD_HULLS = {
  /* Nose and tail alike, everything in balance round one clear lens. */
  logic: [piece(engine, box(0.46, 0.54, -0.33, 0.33)), piece(hull, [0, 0.21, 0.3, 0.16, 0.7, 0.16, 1, 0.21, 0.7, 0.27, 0.3, 0.27], true), piece(trim, [0.3, 0.215, 0.7, 0.215], true, 12), piece(hull, [0.16, 0, 0.5, -0.15, 0.84, 0, 0.5, 0.15]), piece(glass, round(0.5, 0, 0.1, 0.1)), piece(lamp, [0.02, 0.21], true, 16), piece(lamp, [0.98, 0.21], true, 16)],
  /* A feast hall under way: a longship with its shields hung out. */
  warrior: [piece(engine, box(0.9, 0.99, -0.07, 0.07)), piece(hull, [0, 0, 0.1, -0.05, 0.24, -0.15, 0.5, -0.19, 0.78, -0.15, 0.95, -0.05, 0.95, 0.05, 0.78, 0.15, 0.5, 0.19, 0.24, 0.15, 0.1, 0.05]), piece(cargoA, [0.24, 0, 0.32, -0.085, 0.74, -0.085, 0.82, 0, 0.74, 0.085, 0.32, 0.085]), piece(dark, [0.26, 0, 0.8, 0], false, 14), ...[0.28, 0.43, 0.58, 0.73].flatMap((x, k) => [piece(k % 2 === 0 ? trim : gun, round(x, 0.2, 0.062, 0.062, 10), true), piece(lamp, [x, 0.2], true, 30)])],
  /* Many alike, and one: seven cells that share every wall. */
  cube: [piece(engine, box(0.86, 0.98, -0.08, 0.08)), ...[0.5, 0.232, 0.768].flatMap((x) => cell(x, 0)), ...[-0.232, 0.232].flatMap((y) => [...cell(0.366, y), ...cell(0.634, y)])],
  /* Ring after ring, and a wide mouth in front. */
  worm: [piece(engine, box(0.93, 1, -0.03, 0.03)), ...[...BEADS].reverse().flatMap(([x, r]) => [piece(hull, round(x, 0, 0.085, r, 12)), piece(trim, [x + 0.055, -r * 0.7, x + 0.055, r * 0.7], false, 12)]), piece(cargoA, round(0.1, 0, 0.09, 0.15)), piece(dark, round(0.075, 0, 0.055, 0.1)), piece(lamp, [0.075, 0], false, 16)],
  /* A tree that flies: a trunk, boughs, and a crown in leaf. */
  tall: [piece(engine, box(0.92, 1, -0.05, 0.05)), piece(cargoA, [0.3, -0.03, 0.94, -0.065, 0.94, 0.065, 0.3, 0.03]), piece(cargoA, [0.78, 0.04, 0.6, 0.24], true), piece(cargoA, [0.6, 0.04, 0.44, 0.2], true), piece(green, round(0.56, 0.24, 0.12, 0.09, 10), true), piece(green, round(0.36, 0.17, 0.16, 0.12, 12), true), piece(green, round(0.22, 0, 0.21, 0.14)), piece(trim, round(0.2, 0, 0.06, 0.05, 8), false, 12), piece(lamp, [0.4, 0.2], true, 16), piece(lamp, [0.58, 0.26], true, 24)],
  /* Very good with logs. */
  furry: [piece(engine, box(0.88, 1, -0.16, -0.07)), piece(engine, box(0.88, 1, 0.08, 0.17)), ...LOGS.flatMap(([y, x0, x1], k) => [piece(k % 2 === 0 ? cargoA : ore, box(x0, x1, y - 0.043, y + 0.043)), piece(plain, [x0, y - 0.02, x0, y + 0.02], false, 14)]), piece(trim, box(0.27, 0.32, -0.27, 0.27)), piece(trim, box(0.7, 0.75, -0.27, 0.27)), piece(green, round(0.51, 0, 0.1, 0.1, 8)), piece(lamp, [0.51, 0], false, 14)],
  /* Everything in its place, in rows. */
  empire: [piece(engine, box(0.92, 1, -0.2, 0.2)), piece(hull, box(0.04, 0.94, -0.24, 0.24)), piece(dark, box(0.04, 0.94, -0.035, 0.035)), piece(trim, box(0, 0.06, -0.24, 0.24)), ...[0.18, 0.36, 0.54, 0.72].flatMap((x) => [piece(cargoB, box(x, x + 0.1, 0.075, 0.185), true), piece(lamp, [x + 0.05, 0.13], true, 24)])],
  /* Three old ships and a good deal of rope. */
  rebel: [piece(engine, box(0.88, 0.98, -0.05, 0.08)), piece(engine, box(0.74, 0.85, 0.2, 0.28)), piece(dark, box(0.42, 0.48, -0.26, 0.2)), piece(dark, box(0.63, 0.68, -0.2, 0.24)), piece(hull, [0, 0.02, 0.14, -0.08, 0.9, -0.08, 0.9, 0.1, 0.12, 0.1]), piece(cargoA, [0.3, -0.3, 0.42, -0.34, 0.72, -0.3, 0.72, -0.18, 0.34, -0.18]), piece(gun, box(0.36, 0.76, 0.17, 0.3)), piece(trim, box(0.2, 0.28, -0.08, 0.1)), piece(plain, box(0.5, 0.6, -0.05, 0.07)), piece(glass, round(0.12, 0.02, 0.06, 0.045, 8)), piece(panel, box(0.46, 0.6, -0.29, -0.23), false, 16), piece(lamp, [0.32, -0.24], false, 16), piece(lamp, [0.4, 0.24], false, 20)],
  /* A hooded robe, its light carried before it. */
  monk: [piece(engine, box(0.92, 1, -0.04, 0.04)), piece(cargoA, [0.28, 0, 0.42, -0.1, 0.96, -0.29, 0.88, -0.12, 0.96, 0, 0.88, 0.12, 0.96, 0.29, 0.42, 0.1]), piece(ore, [0.5, 0.05, 0.86, 0.14], true, 14), piece(hull, round(0.36, 0, 0.12, 0.105, 12)), piece(dark, round(0.31, 0, 0.065, 0.06, 10)), piece(trim, [0.48, -0.09, 0.48, 0.09]), piece(glass, box(0, 0.27, -0.014, 0.014)), piece(lamp, [0.06, 0], false, 8), piece(lamp, [0.16, 0], false, 16)],
  /* Two great tusks round a small keen head. */
  hunter: [piece(engine, box(0.86, 0.97, -0.09, 0.09)), piece(plain, [0, 0.13, 0.14, 0.27, 0.38, 0.35, 0.62, 0.3, 0.78, 0.14, 0.7, 0.06, 0.55, 0.2, 0.36, 0.25, 0.16, 0.2], true), piece(hull, [0.42, 0, 0.52, -0.1, 0.8, -0.15, 0.9, -0.08, 0.9, 0.08, 0.8, 0.15, 0.52, 0.1]), piece(trim, [0.56, 0.05, 0.8, 0.09], true, 10), piece(cargoA, box(0.24, 0.3, 0.2, 0.33), true, 18), piece(dark, [0.62, 0, 0.84, 0], false, 14), piece(lamp, [0.52, 0.055], true, 12)],
  /* A clutch in its cradle; do not lean over. */
  egg: [piece(engine, box(0.9, 1, -0.06, 0.06)), piece(dark, [0.06, 0.02, 0.24, 0.2, 0.62, 0.29, 0.92, 0.2, 0.94, 0, 0.92, -0.2, 0.62, -0.29, 0.24, -0.2, 0.06, -0.02]), piece(hull, [0.03, 0, 0.24, 0.2, 0.62, 0.29], true), piece(hull, [0.62, 0.29, 0.92, 0.19], true), ...EGGS.flatMap(([x, y]) => [piece(plain, round(x, y, 0.105, 0.075, 12)), piece(green, round(x + 0.03, y, 0.05, 0.036, 8), false, 14), piece(lamp, [x - 0.05, y], false, 32)]), piece(trim, [0.5, -0.27, 0.5, 0.27], false, 12)],
  /* A wheel that turned its makers out. */
  machine: [piece(engine, box(0.88, 1, -0.09, 0.09)), piece(hull, box(0.6, 0.92, -0.14, 0.14)), piece(trim, box(0.8, 0.86, -0.14, 0.14), false, 10), piece(plain, gear(0.36, 0.36, 8)), piece(engine, round(0.36, 0, 0.23, 0.23)), piece(plain, box(0.12, 0.6, -0.035, 0.035)), piece(plain, box(0.325, 0.395, -0.24, 0.24)), piece(trim, round(0.36, 0, 0.1, 0.1, 10)), piece(lamp, [0.36, 0], false, 10)],
  /* It was not here before. */
  chair: [piece(engine, box(0.93, 1, 0.12, 0.2), true), piece(engine, box(0.93, 1, -0.05, 0.05)), piece(cargoA, box(0.08, 0.16, 0.18, 0.26), true), piece(hull, box(0.14, 0.76, -0.23, 0.23)), piece(trim, box(0.2, 0.7, -0.15, 0.15)), piece(dark, [0.45, -0.13, 0.45, 0.13], false, 16), piece(cargoA, box(0.26, 0.78, 0.24, 0.31), true), piece(cargoA, box(0.78, 0.94, -0.31, 0.31)), piece(hull, box(0.82, 0.89, -0.25, 0.25), false, 16), piece(lamp, [0.28, 0.275], true, 16)],
  /* Three arms and a sealed glass, against the colds. */
  tripod: [...arm(1 / 3), ...arm(2 / 3), ...arm(0), piece(hull, round(0.5, 0, 0.17, 0.17)), piece(glass, round(0.5, 0, 0.11, 0.11)), piece(green, round(0.52, 0.01, 0.045, 0.045, 8), false, 18), piece(engine, box(0.95, 1, -0.05, 0.05)), piece(lamp, [0.33, 0], false, 12)],
  /* A leap, with the sea on board. */
  dolphin: [piece(trim, [0.8, 0.01, 0.9, 0.2, 1, 0.24, 0.96, 0.08, 0.92, 0], true), piece(hull, [0.4, 0.12, 0.6, 0.3, 0.64, 0.27, 0.58, 0.1], true), piece(hull, [0, 0, 0.09, -0.035, 0.16, -0.05, 0.24, -0.12, 0.42, -0.155, 0.62, -0.12, 0.86, -0.03, 0.92, 0, 0.86, 0.03, 0.62, 0.12, 0.42, 0.155, 0.24, 0.12, 0.16, 0.05, 0.09, 0.035]), piece(panel, round(0.44, 0, 0.17, 0.085, 14)), piece(glass, round(0.39, 0, 0.08, 0.045, 10)), piece(dark, [0.66, 0, 0.84, 0], false, 14), piece(lamp, [0.22, 0.07], true, 12)],
  /* A barge with a statue on it. Nobody will explain. */
  ape: [piece(engine, box(0.9, 1, 0.06, 0.17), true), piece(cargoA, [0, -0.13, 0.06, -0.22, 0.94, -0.22, 0.94, 0.22, 0.06, 0.22, 0, 0.13]), piece(ore, [0.08, 0.15, 0.9, 0.15], true, 12), piece(trim, box(0.8, 0.88, -0.22, 0.22)), piece(plain, [0.18, 0, 0.22, -0.11, 0.46, -0.145, 0.66, -0.11, 0.7, 0, 0.66, 0.11, 0.46, 0.145, 0.22, 0.11]), piece(dark, box(0.29, 0.35, 0.04, 0.1), true, 14), piece(cargoB, box(0.36, 0.5, -0.02, 0.02), false, 14), piece(dark, [0.58, -0.05, 0.58, 0.05], false, 14), piece(green, round(0.72, 0.13, 0.055, 0.045, 8), true, 14), piece(lamp, [0.04, 0.12], true, 14)],
} as const satisfies Record<string, readonly Piece[]>

export type OddKey = keyof typeof ODD_HULLS
