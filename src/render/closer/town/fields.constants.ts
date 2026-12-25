import { M } from '../mats.constants'

/* Units across one farm's land, and across one of its strips. */
export const FARM = 38
export const STRIP = 6
export const STRIP_LONG = 25
/* How far past the town's houses the farms go, for each age (systems/world ERA), and how much of the land in reach they take. */
export const FARM_REACH: readonly number[] = [0, 26, 60, 84, 100, 90, 60, 44]
export const FARM_SHARE: readonly number[] = [0, 0.7, 0.85, 0.95, 0.95, 0.7, 0.45, 0.3]
export const CROPS: readonly number[] = [M.cropA, M.cropB, M.cropC, M.cropD, M.cropA, M.meadow, M.furrow, M.cropB]
/* Water carried out of a river greens the desert this far. */
export const DITCH = 24
