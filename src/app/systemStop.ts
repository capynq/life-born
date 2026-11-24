export const SYSTEM_STOP_TOLERANCE = 1.02

/* The camera is already as close as the system stop: a close-up there has no stop left to glide to, so Esc goes on out of the system. */
export function reachedSystemStop(zoom: number, systemZoom: number, gliding: boolean): boolean {
  return !gliding && zoom <= systemZoom * SYSTEM_STOP_TOLERANCE
}
