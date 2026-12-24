import type { MoonSpec } from '../systems'

/* The plane a moon goes round in as it is seen: the map looks down on it, but the moons of a giant that still has its birth disc lie in that disc (birthDisc/discBook.ts). */
export interface MoonPlane {
  cos: number
  sin: number
  flat: number
  /* The moon has cleared its gap; until then it is still dust. */
  shown: boolean
  /* How much of its path's line shows: the gap stands for it while there is one. */
  path: number
}

type Named = Pick<MoonSpec, 'm0'>

/* By the moon's first angle, which no two share and no renaming or trait changes. */
const planes = new Map<number, MoonPlane>()

export function planeOf(moon: Named): MoonPlane | undefined {
  return planes.size === 0 ? undefined : planes.get(moon.m0)
}

export function setPlane(moon: Named, plane: MoonPlane): void {
  planes.set(moon.m0, plane)
}

export function dropPlane(moon: Named): void {
  planes.delete(moon.m0)
}

/* The moon the player has picked: it stands out of the dust in a gap of its own, at any age of the disc. */
let picked: number | null = null

export function pickMoonPlane(moon: Named | null): void {
  picked = moon === null ? null : moon.m0
}

export function pickedMoon(): number | null {
  return picked
}

export function isFrontPhase(angle: number): boolean {
  return Math.sin(angle) >= 0
}

/* Whether a moon at `angle` of its round stands before its planet: with a disc the upper half of the round is the near one, as it is of the disc and of a ring. */
export function moonInFront(moon: Named, angle: number): boolean {
  return isFrontPhase(angle) === (planeOf(moon) === undefined)
}
