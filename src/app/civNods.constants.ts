import type { NodKey } from '../ui/nodText'

/* How peoples fall into classes by what never changes about them, and which nods each class may hold (LB-134, app/civNods.ts). `second` is a people that rose on a world an earlier people had already been born on. */
export type NodClass = 'second' | 'brokeBold' | 'brokeRest' | 'desertBold' | 'desertRest' | 'iceBold' | 'iceRest' | 'bold' | 'land' | 'sea'

/* Among the first `gap` peoples of a class one is its first nod, among the next `gap` one is its second, until its nods are out. Measured on two real universes over 4,000 deals: about 2 nods among 37 to 50 peoples, 3 among 100, 6 among 163. */
export const NOD_DECK: Readonly<Record<NodClass, { gap: number; nods: readonly NodKey[] }>> = {
  second: { gap: 14, nods: ['ape'] },
  brokeBold: { gap: 30, nods: ['rebel'] },
  brokeRest: { gap: 70, nods: ['machine', 'monk'] },
  desertBold: { gap: 4, nods: ['tripod'] },
  desertRest: { gap: 10, nods: ['worm', 'logic'] },
  iceBold: { gap: 12, nods: ['egg'] },
  iceRest: { gap: 50, nods: ['chair', 'cube'] },
  bold: { gap: 9, nods: ['warrior', 'empire', 'hunter'] },
  land: { gap: 40, nods: ['furry', 'tall'] },
  sea: { gap: 60, nods: ['dolphin'] },
}

/* A people is bold when its drive passes its caution by more than this (both 0 to 1). */
export const BOLD_LEAN = 0.3

/* The map hue each nod takes while it is free (HueBook.wishOf): 0 green, 1 emerald, 2 teal, 3 sky, 4 blue, 5 indigo, 6 violet, 7 magenta. */
export const NOD_HUE: Readonly<Record<NodKey, number>> = {
  logic: 1,
  warrior: 7,
  cube: 5,
  worm: 6,
  tall: 4,
  furry: 0,
  empire: 5,
  rebel: 7,
  monk: 3,
  hunter: 1,
  egg: 0,
  machine: 2,
  chair: 2,
  tripod: 7,
  dolphin: 3,
  ape: 6,
}
