import type { Cell } from '../here'
import { CORE } from './edge.constants'

/* Nobody sees it from the ground beside, however far it reaches over its middle and under it. */
export const isOwn = ({ col, row }: Cell, over = 0, under = 0): boolean => col >= CORE.left && col <= CORE.right && row - over >= CORE.top && row + under <= CORE.bottom
