/* A world younger than this on its first frame has just begun: the show starts from its first moment. An older one is a resumed save and joins where it is. */
export const FRESH_UNDER_S = 5
/* A tick later than this means the page was out of sight: the show catches up with the world. */
export const AWAY_S = 1
/* What the tiles may take of a frame: while the point waits and once the press has come. */
export const WAIT_BAKE_MS = 4
export const PRESS_BAKE_MS = 8
export const HOVER_EASE_S = 0.4
export const HOVER_STEP_CAP_S = 0.1
/* `?bangroll=<number>`: one start's draw again, for tests and pictures. */
export const ROLL_PARAM = 'bangroll'
