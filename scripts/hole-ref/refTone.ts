/* How a thin jet of the traced reference fades with height, in units of the hole's mass. */
const JET_FALL_M = 12

export function jetEmissivity(z: number): number {
  return 1 / (1 + z / JET_FALL_M)
}
