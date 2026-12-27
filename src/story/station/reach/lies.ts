import type { Input } from '../../flight/input'
import { KEYS, STEERING } from '../../flight/keys.constants'
import type { Lens } from '../../view/lens'
import type { Berth } from '../berth'
import type { Plan } from '../plans/plan'
import type { StationScene } from '../stationScene'
import type { Laid } from '../view/sheets'
import { CUE } from '../view/view.constants'

export interface Lies {
  plan: Pick<Plan, 'dock'>
  berth: Pick<Berth, 'scale' | 'zoom'>
  station: Pick<StationScene, 'onPicture'>
  lens: Pick<Lens, 'px' | 'py'>
}

/* Where she lies in the picture, and half her length there; `near`: the station's own view shows her. */
export function lies({ plan: { dock }, berth: { scale, zoom }, station, lens }: Lies, near: boolean): { x: number; y: number; half: number } {
  const { x, y } = near ? station.onPicture(dock.x, dock.y) : { x: lens.px, y: lens.py }
  return { x, y, half: (dock.len / 2) * (near ? zoom.z : scale) }
}

/* He, or she while he is in her, in the picture, and half as high. */
export function himAt({ out, shows, seen, station }: { out: boolean; shows: boolean; seen: Lies; station: StationScene }): { x: number; y: number; half: number } {
  const { walker, eyes } = station
  const { x, y } = walker.middle
  return out ? { ...station.onPicture(x, y), half: CUE.him * eyes.z } : lies(seen, shows)
}

/* A place of the station is on the ship or on the hull. */
export const isOn = (dock: Plan['dock'], hull: Laid['hull'], x: number, y: number): boolean => Math.hypot(x - dock.x, y - dock.y) < dock.len / 2 || hull.there[hull.at(x, y)] === 1

const BACK: readonly string[] = [...STEERING, ...KEYS.hand, ...KEYS.hop]

/* Whether a key was pressed that brings the view back to her. */
export const backed = (input: Pick<Input, 'took'>): boolean => BACK.some((k) => input.took(k))
