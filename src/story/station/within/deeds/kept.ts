/* What a save keeps of the rooms: which lamps are out, how far the garden is, which world the window shows, whether the pipe is whole, and how often he gave something. */
export interface HomeKept {
  out: string[]
  grown: number
  world: number
  whole: boolean
  gave: number
}

export const newHome = (): HomeKept => ({ out: [], grown: 1, world: 0, whole: false, gave: 0 })
export const copyHome = (k: HomeKept): HomeKept => ({ ...k, out: [...k.out] })
