import { clamp, smooth } from '../../base/math'
import { TRACK } from '../jump.constants'

/* Her speed over the share of the time she is under way: thrown off at once, then faster and faster, and stopped at the last moment. */
const speedAt = (u: number): number => smooth(0, TRACK.thrown, u) * (TRACK.first + (1 - TRACK.first) * u ** TRACK.climbs) * (1 - smooth(TRACK.brakes, 1, u))

const STEPS = 256
const WAY = new Float64Array(STEPS + 1)
for (let k = 1; k <= STEPS; k++) {
  WAY[k] = WAY[k - 1] + speedAt((k - 0.5) / STEPS)
}
const MOST = WAY.reduce((most, way, k) => Math.max(most, k === 0 ? 0 : way - WAY[k - 1]), 0)

/* How fast she goes, of the most she reaches. */
export const paceAt = (u: number): number => speedAt(clamp(u)) / MOST

/* How fast the way goes by her: ways for each whole time under way. */
export const runsAt = (u: number): number => (speedAt(clamp(u)) * STEPS) / WAY[STEPS]

/* The share of the way that lies behind her. */
export function goneAt(u: number): number {
  const at = clamp(u) * STEPS
  const k = Math.min(STEPS - 1, Math.floor(at))
  return (WAY[k] + (WAY[k + 1] - WAY[k]) * (at - k)) / WAY[STEPS]
}
