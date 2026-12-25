import { CORE_FRAME, type CloserFrame } from '../frame'
import type { Light } from '../bake/ask'
import type { Delivery } from '../bake/desk'
import { lineHere } from '../bake/line'
import { FAMILY, type CloserCity } from '../types'
import { townKeyOf } from './townKey'
import { TownScene } from './townScene'

const FAIR = { side: 2.7, day: 0.62, night: -0.35 }
/* From this height of the star down the windows are lit. */
const DUSK = 0.15

/* A town baked on the spot, with its land and streets known at once: for the lab, sheets and tests. */
export function townHere(city: CloserCity): TownScene {
  const line = lineHere()
  const early: Delivery[] = []
  line.deliver((d) => early.push(d))
  const scene = new TownScene(1, townKeyOf(city), line)
  line.deliver((d) => scene.take(d))
  early.forEach((d) => scene.take(d))
  return scene
}

/* A fair light by day (`night` 0), by night (1) or between, in high summer. */
export const fairLight = (night: number): Light => ({ side: FAIR.side, up: FAIR.day + (FAIR.night - FAIR.day) * night, tint: [1, 1, 1], season: 1, turns: 1, rock: null, ink: {} })

/* How many of the windows are lit under a light. */
export const roomsUnder = (light: Light, family: number): number => (family === FAMILY.deepglow || light.up < DUSK ? 0.8 : 0)

/* One still picture of a town, whole, as it stands. */
export function shotOf(city: CloserCity, light: Light, frame: CloserFrame = CORE_FRAME): Uint32Array {
  const scene = townHere(city)
  const out = new Uint32Array(frame.w * frame.h)
  scene.follow(city, null, frame, light, 0)
  scene.paint(0, 0, null, roomsUnder(light, city.family), out)
  return out
}
