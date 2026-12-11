import { SHADE_COUNT } from './biomes'

const STEPS = 4
const SLOTS = 256

/* One side of a change as the join reads it: for each cell the code into the side's own ramp and night rows. A plain side's rows are its SHADE_COUNT shades; a side that is itself a picture part way through an earlier change carries more rows, and its codes reach into them. */
export interface SideLooks {
  codes: Uint8Array
  ramp: Uint8Array
  night: Uint8Array
}

export interface JoinedLooks {
  ramp: Uint8Array
  night: Uint8Array
  codesFirst: Uint8Array
  codesSecond: Uint8Array
}

function rowKey(side: SideLooks, code: number): number {
  const at = code * STEPS
  return ((((side.ramp[at] * 256 + side.ramp[at + 1]) * 256 + side.ramp[at + 2]) * 256 + side.ramp[at + 3]) * 256) + side.night[code]
}

/* Joins two sides' looks into one ramp, so a cell can be painted with its own side's colours. The first side's own shades keep their codes (the globe reads a lava code for its glow and a river code for its water), and every other row a cell uses, from either side, is packed after them once per distinct colour, so a joined side's extra rows still fit the 256 codes a cell can hold. A row beyond the last code reuses the last one. */
export function joinLooks(first: SideLooks, second: SideLooks): JoinedLooks {
  const ramp = new Uint8Array(SLOTS * STEPS)
  const night = new Uint8Array(SLOTS)
  ramp.set(first.ramp.subarray(0, SHADE_COUNT * STEPS))
  night.set(first.night.subarray(0, SHADE_COUNT))
  const slots = new Map<number, number>()
  let next = SHADE_COUNT
  const slotOf = (side: SideLooks, code: number): number => {
    const key = rowKey(side, code)
    let slot = slots.get(key)
    if (slot === undefined) {
      slot = Math.min(next, SLOTS - 1)
      if (next < SLOTS) {
        ramp.set(side.ramp.subarray(code * STEPS, code * STEPS + STEPS), slot * STEPS)
        night[slot] = side.night[code]
        next++
      }
      slots.set(key, slot)
    }
    return slot
  }
  const recode = (side: SideLooks, keepOwn: boolean): Uint8Array => {
    const out = new Uint8Array(side.codes.length)
    const memo = new Int16Array(Math.floor(side.ramp.length / STEPS)).fill(-1)
    for (let cell = 0; cell < out.length; cell++) {
      const code = side.codes[cell]
      if (keepOwn && code < SHADE_COUNT) {
        out[cell] = code
        continue
      }
      if (memo[code] < 0) {
        memo[code] = slotOf(side, code)
      }
      out[cell] = memo[code]
    }
    return out
  }
  const codesFirst = recode(first, true)
  const codesSecond = recode(second, false)
  return { ramp: ramp.slice(0, next * STEPS), night: night.slice(0, next), codesFirst, codesSecond }
}
