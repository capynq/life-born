/* What a save keeps of the rooms: which lamps are out, how far the garden is, which world the window shows, whether the pipe is whole, and how often he gave something. */
export interface HomeKept {
  out: string[]
  grown: number
  world: number
  whole: boolean
  gave: number
  /* How often he has been in there. */
  visits?: number
  breach?: BreachKept
}

/* What the rock has left: how far the hole is closed, whether the table top lies over it, whether it is whole, and whether the garden still hangs its leaves. */
export interface BreachKept { seam: number; top: boolean; shut: boolean; limp: boolean }

export const newHome = (): HomeKept => ({ out: [], grown: 1, world: 0, whole: false, gave: 0 })
export const copyHome = (k: HomeKept): HomeKept => ({ ...k, out: [...k.out], ...(k.breach === undefined ? {} : { breach: { ...k.breach } }) })
