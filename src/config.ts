export const ART_SCALE = 3
export const SPACE_COLOR = '#05060b'

export const SIM = { G: 50, dt: 1 / 60, softening: 2 } as const

export const RADIUS_FACTOR: Readonly<Record<number, number>> = {
  0: 1.0,
  1: 1.6,
  2: 2.2,
  3: 0.8,
  4: 1.2,
}
