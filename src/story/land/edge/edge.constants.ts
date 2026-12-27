import { CELL_PX, FORE, FRAME } from '../ground/ground.constants'
import { MAP } from '../spot'

/* The map as low flight goes over it: past a pole it goes on down the other side, so its rows are laid out once down and once up again. */
export const ROUNDS = { cols: MAP.cols, rows: MAP.rows * 2 } as const

/* Every ground lies on whole steps of the pattern its light is dithered by. */
const PATTERN = 4
export const inStep = (v: number): number => Math.round(v / PATTERN) * PATTERN

/* Once round the world, in cells of the ground's picture. */
export const GIRTH = { col: inStep(ROUNDS.cols * CELL_PX), row: inStep(ROUNDS.rows * CELL_PX * FORE) } as const

/* The cells of the map a piece of land is shaped from: as far as its picture reaches, and as far beyond as its coasts are bent. */
export const SHAPED = { cols: 23, rows: 19 } as const

/* Half the width of a river by how much the world's own map says it carries, and at its spring. */
export const CARRIES = { spring: 0.2, less: 4.1, more: 5.5 } as const

/* From one ground to the next, in cells of the map: so near that all of a picture lies on both as she goes over. */
export const STEP = { cols: 11, rows: 7 } as const

/* A ground she knows already is met again on the way round the world: from so many cells off she goes there, and from a little further by a shorter step first. */
export const MEETS = { cols: 18, colsBy: 7, rows: 11, rowsBy: 4 } as const

/* What is laid by lot on one ground only lies in its middle: there no one sees it from the ground beside. In cells of its picture. */
export const CORE = { left: 403, right: 957, top: 265, bottom: 465 } as const

/* She goes over when the picture is so near to the end of the ground, and all of it lies on both with `slack` to spare on every side. The ground she flies to is made while she is so many seconds from the end, and then those beside every end that is `near`; `slowest` is what counts as flying; so many are kept, and one she knows is worth so many seconds more; one that shows a thing not seen before is worth `leaps` less; in so many seconds the colours of its own come over the land. */
export const OVER = { rim: 5, slack: 10, ahead: 8, near: 220, slowest: 12, kept: 5, known: 4, leaps: 1e4, dyes: 3 } as const

/* The land over the end of a ground is made in squares of so many cells; water is deep or shallow by the shore within so far; the land about so many places is kept. */
export const BEYOND = { size: 40, shore: 32, kept: 24 } as const

/* The largest picture that lies wholly on two grounds side by side. */
export const BOTH = { w: FRAME.w - STEP.cols * CELL_PX - OVER.slack * 2, h: FRAME.h - STEP.rows * CELL_PX * FORE - OVER.slack * 2 } as const
