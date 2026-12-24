import type { Family } from './family'
import { ROLE } from './inks'
import { BODY, FIN, MARK, PURPOSE, SHAPE } from './ships.constants'

/* A ship's plan (LB-143): parts laid from its nose (0) to its tail (1) in shares of its length, each mirrored about its spine when it stands off it, the last laid on top. A part has the least drawn length in pixels it shows from, so a ship gains detail as it comes near and nothing it had goes. */

export interface Part {
  shape: number
  x0: number
  x1: number
  /* How far it stands off the spine (0 on it), its half width at x0 and at x1; for a ring its band's half width. */
  y: number
  w0: number
  w1: number
  role: number
  from: number
  /* How far its middle line leans outward from x0 to x1. */
  lean: number
}

const P = (shape: number, x0: number, x1: number, y: number, w0: number, w1: number, role: number, from = 0, lean = 0): Part => ({ shape, x0, x1, y, w0, w1, role, from, lean })
const { taper, oval, ring, hex } = SHAPE
const { hull, trim, dark, glass, cargoA, cargoB, panel, lamp, ore, green, gun, engine } = ROLE

/* The family's hull between two stations of the ship, `w` its half width. */
function bodyOf(f: Family, a: number, b: number, w: number): Part[] {
  const at = (t: number): number => a + (b - a) * t
  switch (f.body) {
    case BODY.needle:
      return [P(taper, a, at(0.55), 0, w * 0.12, w * 0.8, hull), P(taper, at(0.55), b, 0, w * 0.8, w * 0.65, hull)]
    case BODY.blade:
      return [P(taper, a, at(0.92), 0, w * 0.06, w * 1.25, hull), P(taper, at(0.92), b, 0, w * 1.25, w * 0.6, dark)]
    case BODY.pod:
      return [P(oval, a, b, 0, w, w, hull)]
    case BODY.slab:
      return [P(taper, a, at(0.14), 0, w * 0.55, w, hull), P(taper, at(0.14), at(0.94), 0, w, w, hull), P(taper, at(0.94), b, 0, w, w * 0.7, hull)]
    case BODY.twin:
      return [P(taper, at(0.3), at(0.8), 0, w * 0.6, w * 0.6, dark), P(taper, a, at(0.4), w * 0.75, w * 0.14, w * 0.42, hull), P(taper, at(0.4), b, w * 0.75, w * 0.42, w * 0.34, hull)]
    case BODY.horns:
      return [P(taper, a, at(0.62), w * 0.95, w * 0.12, w * 0.34, hull, 0, -w * 0.25), P(taper, at(0.42), b, 0, w * 0.5, w * 0.95, hull)]
    case BODY.leaf:
      return [P(taper, a, at(0.45), 0, w * 0.08, w * 1.1, hull), P(taper, at(0.45), b, 0, w * 1.1, w * 0.18, hull)]
    case BODY.beads:
      return [P(taper, a, b, 0, w * 0.22, w * 0.22, dark), P(oval, a, at(0.3), 0, w * 0.62, w * 0.62, hull), P(oval, at(0.24), at(0.62), 0, w * 0.85, w * 0.85, hull), P(oval, at(0.52), b, 0, w * 1.08, w * 1.08, hull)]
    case BODY.hammer:
      return [P(taper, at(0.18), b, 0, w * 0.34, w * 0.62, hull), P(taper, a, at(0.24), 0, w * 1.05, w * 1.15, hull)]
    default:
      return [P(ring, at(0.18), at(0.82), 0, w * 0.26, w * 1.35, hull), P(taper, a, b, 0, w * 0.2, w * 0.42, hull)]
  }
}

function finsOf(f: Family, x: number, len: number, w: number, reach: number): Part[] {
  switch (f.fin) {
    case FIN.swept:
      return [P(taper, x, x + len, w * 0.7, 0.01, reach * 0.5, hull, 0, reach * 0.5)]
    case FIN.forward:
      return [P(taper, x, x + len, w * 0.7 + reach * 0.5, reach * 0.16, reach * 0.5, hull, 0, -reach * 0.45)]
    case FIN.stub:
      return [P(taper, x + len * 0.3, x + len, w + reach * 0.35, reach * 0.35, reach * 0.35, dark), P(taper, x + len * 0.2, x + len, w + reach * 0.7, reach * 0.1, reach * 0.1, hull)]
    case FIN.sail:
      return [P(taper, x + len * 0.4, x + len * 0.6, w, 0.01, 0.01, dark), P(taper, x, x + len, w + reach * 0.75, reach * 0.55, reach * 0.55, panel)]
    case FIN.disc:
      return [P(oval, x, x + len, w + reach * 0.45, reach * 0.42, reach * 0.42, hull), P(oval, x + len * 0.3, x + len * 0.7, w + reach * 0.45, reach * 0.18, reach * 0.18, trim, 12)]
    default:
      return []
  }
}

function enginesOf(f: Family, x: number, w: number): Part[] {
  const out: Part[] = []
  const one = w / Math.max(1.6, f.engines)
  if (f.engines !== 2) {
    out.push(P(taper, x, 1, 0, one * 0.7, one, engine))
  }
  if (f.engines >= 2) {
    out.push(P(taper, x, 1, w * 0.72, one * 0.55, one * 0.8, engine))
  }
  return out
}

function marksOf(f: Family, a: number, b: number, w: number): Part[] {
  const at = (t: number): number => a + (b - a) * t
  switch (f.mark) {
    case MARK.spine:
      return [P(taper, at(0.25), at(0.95), 0, w * 0.2, w * 0.2, trim)]
    case MARK.chevron:
      return [P(taper, at(0.42), at(0.62), w * 0.45, w * 0.24, w * 0.24, trim, 0, w * 0.5), P(taper, at(0.38), at(0.54), 0, w * 0.2, w * 0.3, trim)]
    case MARK.tail:
      return [P(taper, at(0.74), at(0.96), 0, w * 0.75, w * 0.75, trim)]
    case MARK.twinBand:
      return [P(taper, at(0.42), at(0.52), 0, w * 0.95, w * 0.95, trim), P(taper, at(0.64), at(0.74), 0, w * 0.95, w * 0.95, trim)]
    default:
      return [P(taper, at(0.46), at(0.64), 0, w * 0.95, w * 0.95, trim)]
  }
}

function lampsAlong(a: number, b: number, n: number, y: number, from: number, len: number): Part[] {
  const out: Part[] = []
  for (let k = 0; k < n; k++) {
    const x = a + ((b - a) * (k + 0.5)) / n
    out.push(P(taper, x, x + len, y, 0.008, 0.008, lamp, from))
  }
  return out
}

/* What a freighter carries, each people in its own way: boxes in pairs, round tanks, long racks or a net of small crates. */
function cargoOf(kind: number): Part[] {
  const out: Part[] = []
  if (kind === 0) {
    for (let k = 0; k < 4; k++) {
      const x = 0.255 + k * 0.142
      out.push(P(taper, x, x + 0.115, 0.082, 0.062, 0.062, k % 3 === 1 ? trim : k % 2 === 0 ? cargoA : cargoB), P(taper, x + 0.05, x + 0.066, 0.082, 0.062, 0.062, dark, 22))
    }
  } else if (kind === 1) {
    for (let k = 0; k < 3; k++) {
      const x = 0.25 + k * 0.19
      out.push(P(oval, x, x + 0.185, 0, 0.13, 0.13, k === 1 ? trim : ROLE.plain), P(taper, x + 0.075, x + 0.11, 0, 0.13, 0.13, dark, 14))
    }
  } else if (kind === 2) {
    out.push(P(taper, 0.26, 0.8, 0.075, 0.035, 0.035, cargoA), P(taper, 0.3, 0.76, 0.15, 0.032, 0.032, cargoB), P(taper, 0.42, 0.52, 0.11, 0.075, 0.075, trim, 6), P(taper, 0.64, 0.68, 0.11, 0.075, 0.075, dark, 12))
  } else {
    for (let k = 0; k < 6; k++) {
      const x = 0.25 + k * 0.095
      out.push(P(taper, x, x + 0.075, 0.05, 0.035, 0.035, [cargoA, cargoB, trim][k % 3]), P(taper, x, x + 0.075, 0.13, 0.035, 0.035, [cargoB, trim, cargoA][k % 3], 8))
    }
  }
  return out
}

/* The living part of a colony ship: gardens under glass between tanks, one long garden, or a turning wheel. */
function gardensOf(kind: number): Part[] {
  if (kind === 1) {
    return [P(taper, 0.45, 0.82, 0, 0.12, 0.12, ROLE.plain), P(taper, 0.47, 0.8, 0, 0.085, 0.085, green, 8), P(taper, 0.47, 0.8, 0.045, 0.012, 0.012, glass, 16), P(taper, 0.56, 0.575, 0, 0.12, 0.12, dark, 14), P(taper, 0.68, 0.695, 0, 0.12, 0.12, dark, 14)]
  }
  if (kind === 2) {
    return [P(ring, 0.44, 0.84, 0, 0.055, 0.24, ROLE.plain), P(taper, 0.62, 0.66, 0, 0.21, 0.21, dark, 12), P(oval, 0.55, 0.73, 0, 0.09, 0.09, green), P(oval, 0.59, 0.65, 0.02, 0.022, 0.022, glass, 18), P(taper, 0.632, 0.648, 0.21, 0.014, 0.014, lamp, 16), P(taper, 0.485, 0.5, 0.13, 0.012, 0.012, lamp, 20), P(taper, 0.78, 0.795, 0.13, 0.012, 0.012, lamp, 20)]
  }
  const out = [P(taper, 0.46, 0.8, 0.11, 0.045, 0.045, cargoB, 10)]
  for (let k = 0; k < 3; k++) {
    const x = 0.47 + k * 0.115
    out.push(P(oval, x, x + 0.1, 0, 0.062, 0.062, green), P(oval, x + 0.015, x + 0.055, 0.018, 0.016, 0.016, glass, 24))
  }
  return out
}

export function blueprintOf(f: Family, purpose: number): Part[] {
  switch (purpose) {
    case PURPOSE.shuttle:
      return [...finsOf(f, 0.42, 0.46, 0.17, 0.2), ...enginesOf(f, 0.86, 0.15), ...bodyOf(f, 0, 0.9, 0.23), ...marksOf(f, 0.1, 0.9, 0.2), P(oval, 0.14, 0.32, 0, 0.075, 0.075, glass, 7)]
    case PURPOSE.freighter: {
      const out = [P(taper, 0.12, 0.88, 0, 0.022, 0.022, dark), ...finsOf(f, 0.8, 0.15, 0.09, 0.09), ...cargoOf((f.body + f.fin) % 4)]
      out.push(...enginesOf(f, 0.93, 0.1), P(taper, 0.83, 0.95, 0, 0.12, 0.1, hull), P(taper, 0.86, 0.9, 0, 0.115, 0.115, trim, 12), ...bodyOf(f, 0, 0.24, 0.1), P(oval, 0.05, 0.11, 0, 0.03, 0.03, glass, 14))
      return out
    }
    case PURPOSE.builder:
      return [
        P(taper, 0.12, 0.9, 0, 0.03, 0.03, dark),
        ...(f.fin % 2 === 0 ? [P(hex, 0.24, 0.8, 0, 0.28, 0.28, trim), P(hex, 0.32, 0.72, 0, 0.2, 0.2, panel, 9)] : [P(hex, 0.22, 0.5, 0, 0.2, 0.2, trim), P(hex, 0.27, 0.45, 0, 0.13, 0.13, panel, 9), P(hex, 0.52, 0.8, 0, 0.2, 0.2, trim), P(hex, 0.57, 0.75, 0, 0.13, 0.13, panel, 9)]),
        P(taper, 0.2, 0.84, 0, 0.026, 0.026, dark, 9),
        P(taper, 0.495, 0.525, 0.12, 0.13, 0.13, dark, 13),
        P(taper, 0.49, 0.53, 0, 0.02, 0.02, lamp, 14),
        ...enginesOf(f, 0.92, 0.12),
        P(taper, 0.83, 0.94, 0, 0.13, 0.11, hull),
        ...bodyOf(f, 0, 0.22, 0.1),
        P(oval, 0.05, 0.11, 0, 0.028, 0.028, glass, 14),
      ]
    case PURPOSE.miner:
      return [
        P(taper, 0, 0.24, 0.2, 0.018, 0.045, dark, 0, 0.02),
        P(taper, 0.2, 0.36, 0.12, 0.05, 0.05, dark, 0, 0),
        P(taper, 0.06, 0.24, 0, 0.012, 0.05, gun, 6),
        P(oval, 0.52, 0.92, 0, 0.225, 0.225, dark),
        P(oval, 0.56, 0.88, 0, 0.18, 0.18, ore, 6),
        P(oval, 0.6, 0.7, 0.05, 0.04, 0.04, cargoA, 13),
        ...enginesOf(f, 0.9, 0.13),
        ...bodyOf(f, 0.2, 0.6, 0.15),
        ...marksOf(f, 0.26, 0.6, 0.12),
        P(oval, 0.27, 0.35, 0, 0.035, 0.035, glass, 11),
        P(taper, 0.02, 0.05, 0.19, 0.012, 0.012, lamp, 11),
      ]
    case PURPOSE.liner:
      return [
        ...finsOf(f, 0.62, 0.3, 0.09, 0.13),
        ...enginesOf(f, 0.92, 0.1),
        ...bodyOf(f, 0, 0.95, 0.125),
        P(taper, 0.2, 0.82, 0, 0.03, 0.03, ROLE.plain, 13),
        ...marksOf(f, 0.3, 0.95, 0.1),
        ...lampsAlong(0.2, 0.86, 5, 0.06, 12, 0.025),
        ...lampsAlong(0.26, 0.92, 5, 0.06, 26, 0.02),
        P(oval, 0.07, 0.13, 0, 0.022, 0.022, glass, 15),
      ]
    case PURPOSE.colony:
      return [
        P(taper, 0.1, 0.94, 0, 0.05, 0.05, dark),
        ...enginesOf(f, 0.93, 0.13),
        P(taper, 0.82, 0.95, 0, 0.11, 0.14, hull),
        P(taper, 0.86, 0.9, 0, 0.13, 0.13, trim, 14),
        ...gardensOf(f.body % 3),
        P(taper, 0.2, 0.42, 0, 0.17, 0.17, hull),
        P(taper, 0.285, 0.335, 0, 0.18, 0.18, trim),
        P(taper, 0.2, 0.215, 0, 0.17, 0.17, dark, 20),
        P(taper, 0.405, 0.42, 0, 0.17, 0.17, dark, 20),
        P(taper, 0.245, 0.258, 0.13, 0.012, 0.012, lamp, 18),
        P(taper, 0.245, 0.258, 0.065, 0.012, 0.012, lamp, 18),
        P(taper, 0.365, 0.378, 0.13, 0.012, 0.012, lamp, 18),
        P(taper, 0.365, 0.378, 0.065, 0.012, 0.012, lamp, 18),
        ...bodyOf(f, 0, 0.18, 0.1),
        P(oval, 0.05, 0.09, 0, 0.022, 0.022, glass, 18),
      ]
    default:
      return [
        ...finsOf(f, 0.48, 0.42, 0.12, 0.2),
        ...enginesOf(f, 0.88, 0.17),
        ...bodyOf(f, 0, 0.93, 0.16),
        P(taper, 0.3, 0.86, 0, 0.05, 0.075, dark, 6),
        P(taper, 0.36, 0.8, 0, 0.02, 0.035, trim, 9),
        P(oval, 0.42, 0.52, 0.095, 0.036, 0.036, gun, 12),
        P(oval, 0.66, 0.76, 0.11, 0.036, 0.036, gun, 12),
        P(taper, 0.3, 0.45, 0.095, 0.01, 0.01, dark, 16),
        P(taper, 0.54, 0.69, 0.11, 0.01, 0.01, dark, 16),
        P(taper, 0.2, 0.26, 0, 0.03, 0.03, glass, 13),
      ]
  }
}

/* How far off the spine each purpose's outer engines stand, and from that the nozzles of one, two or three engines. */
const NOZZLES: readonly (readonly (readonly number[])[])[] = [0.15, 0.1, 0.12, 0.13, 0.1, 0.13, 0.17].map((w) => [[0], [w * 0.72, -w * 0.72], [0, w * 0.72, -w * 0.72]])

/* Where the engines burn: how far off the spine. */
export function nozzlesOf(f: Family, purpose: number): readonly number[] {
  return NOZZLES[purpose][f.engines - 1]
}
