import type { CivLook } from './civLook'

/* What the picture needs to know of a painted map and cannot read from its shades (LB-134): the ground a people's marks stand on, the people they belong to, and how far life has come there. Kept beside the maps, by their shades, so the maps themselves stay as they are. */
export interface CivMarks {
  under: Uint8Array
  civ: CivLook
}

const peoples = new WeakMap<Uint8Array, CivMarks>()
const rungs = new WeakMap<Uint8Array, number>()

export function noteCivMarks(shade: Uint8Array, marks: CivMarks): void {
  peoples.set(shade, marks)
}

export function civMarksOf(shade: Uint8Array): CivMarks | undefined {
  return peoples.get(shade)
}

export function noteLifeRung(shade: Uint8Array, rung: number): void {
  rungs.set(shade, rung)
}

/* The rung of the life painted on a map, or on the ground under a people's marks; 0 where none is. */
export function lifeRungOf(shade: Uint8Array): number {
  return rungs.get(peoples.get(shade)?.under ?? shade) ?? 0
}
