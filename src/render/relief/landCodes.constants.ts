import { SHADE_COUNT } from '../../surface/biomes'

/* Shades of the drawn map alone, after those a world's own map holds: farmland, and the woods of a world whose land has only just turned green. */
export const FARM_CODE = SHADE_COUNT
export const YOUNG_TAIGA = SHADE_COUNT + 1
export const YOUNG_FOREST = SHADE_COUNT + 2
export const YOUNG_RAINFOREST = SHADE_COUNT + 3
/* The rung at which woods first stand on land; one more and they have grown deep. */
export const YOUNG_WOODS_RUNG = 6
