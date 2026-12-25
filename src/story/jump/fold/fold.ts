import type { JumpLook } from '../look/jumpLook'
import { arriving } from './foldArriving'
import { leaving } from './foldLeaving'
import { underWay } from './foldUnderWay'

/* The way the first heart jumps: space gathers round her until the stars behind her stand in a ring, she is drawn out into a line of light, and what is left swings back. */
export const fold: JumpLook = { leaving, underWay, arriving }
