/* How he follows the pointer: a soft spring with weight, in 1/s² and 1/s, and how near he comes unless it is pressed. */
export const FOLLOWS = { pull: 1.7, drag: 2.1, most: 0.88, unseen: 0.34, away: 0.04 } as const
/* The pointer draws him from so far to so near, in shares of the view's height. */
export const DRAWS = { near: 0.05, far: 0.72 } as const
/* A press on the point counts within so many radii of the hole's shadow. */
export const PRESS_WITHIN = 1.3
/* No press counts before the cards are gone, in seconds. */
export const PRESS_FROM_S = 1
/* A view of another size gets its picture after so many seconds. */
export const REFIT_S = 0.2
/* The last of his way after the press, in seconds: at the least, and from the far place. */
export const REACHES = { least: 0.35, whole: 1.7 } as const
/* The held breath between the touch and the gathering. */
export const HUSH_S = 0.75
export const CHARGE_S = 0.7
/* The hint comes when nothing was pressed for so long, and how fast. */
export const HINT = { afterS: 7, comesS: 0.7 } as const
/* What is still to be made: so many ms a frame while the menu stands, and while the scene runs. */
export const WIDEN_MS = { menu: 2, scene: 3 } as const
/* So long a frame pieces of the game are made, the last one begun within it. */
export const PIECES_MS = 1.5
/* The menu has Story loaded once it has stood for so many frames. */
export const WARM_AT = 20
export const PRESS_KEYS: readonly string[] = [' ', 'Enter']
export const MOST_DT_S = 0.1
