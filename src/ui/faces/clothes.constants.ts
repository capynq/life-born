import { C } from '../../render/palette'
import { STAGE } from '../../systems/civ/config'
import type { SkinName } from './skins.constants'

/* The first peoples' wraps, by cut. */
export const WRAPS: readonly SkinName[] = ['tan', 'sage', 'bark', 'grey']

/* Small lights drawn on the finished clothes, as x and y from the middle of the shoulders and an ink: a tunic's beads, a suit's lamps, a star robe's pin. */
export const STAGE_TRIMS: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
  [STAGE.settled]: [-9, -3, 3, 9, 15].map((x) => [x, 17, C.starYellow] as const),
  [STAGE.spacefaring]: [
    [-6, 11, C.starRed],
    [-4, 11, C.starYellow],
    [-2, 11, C.cyan],
  ],
  [STAGE.starfaring]: [
    [-1, 10, C.starPale],
    [0, 10, C.starYellow],
    [-1, 11, C.starYellow],
    [0, 11, C.starOrange],
  ],
}

/* A breakaway's sash: its slope, how far down the chest it crosses, its two edges and how deep the lower one is torn. */
export const SASH = { slope: 0.62, drop: 15, upper: 3.4, lower: 2.6, tear: 0.9 } as const
