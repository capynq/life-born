import { ART_SCALE } from '../config'
import { systemViewAlpha } from './camera'
import { Z0, closeFrameFor, closeScreenInto, shiftFrame, type ClosePoint } from './closeup'
import { lookFor } from './planets'
import { drawnPlanetPx } from './planetSize'
import { wearsGlobe } from './smallWorld'
import { type Offset } from '../systems'
import { habitabilityOf } from '../systems/habitability'
import { lightTowardStarInto, planetOffsetInto, moonOffsetInto } from './closeFrame'
import { CloseRigs } from './closeRigs'
import { pushMoons } from './closeMoons'
import { scratchLight, planetKey, focusDrawOptions, hostInViewShare, sunsFor, lookOf } from './closeSceneDraw'
import { capDetail, pushNeighbours } from './closeNeighbours'
import { marksGlobe } from './worldGlobe'
import type { CloseActor, CloseRing, CloseScene, CloseInput } from './closeTypes'

export const LAYER_BACK = 1

export const LAYER_FOCUS = 2

export const LAYER_FRONT = 3

export const LAYER_FOCUS_MOON = 4

const FOCUS_LAYERS = [LAYER_FOCUS, LAYER_FOCUS_MOON]

const scratchFocus: Offset = { dx: 0, dy: 0 }

const scratchPlanet: Offset = { dx: 0, dy: 0 }

const scratchPlanetAt: ClosePoint = { x: 0, y: 0 }

const scratchPoint: ClosePoint = { x: 0, y: 0 }


/* One layout per planet family, whichever of its bodies is the subject: the planet, each moon and the neighbours sit where the system puts them, at their own size, the moon orbits ring the planet and the sky sun hangs off the planet. Picking the planet or one of its moons only moves the view and changes which body is the focus; nothing is redrawn at another place or size. */
export function buildCloseScene(rigs: CloseRigs, input: CloseInput): CloseScene | null {
  const { spec, planetIndex, moonIndex, zoom, time } = input
  const planet = spec.planets[planetIndex]
  if (planet === undefined) {
    return null
  }
  const moon = moonIndex >= 0 ? planet.moons[moonIndex] : undefined
  if (moonIndex >= 0 && moon === undefined) {
    return null
  }
  const state = habitabilityOf(planet, input.mass, input.pair)
  const alpha = systemViewAlpha(zoom * ART_SCALE)
  planetOffsetInto(scratchPlanet, spec, planetIndex, time)
  const focusOffset = moon === undefined ? scratchPlanet : moonOffsetInto(scratchFocus, spec, planetIndex, moonIndex, time)
  const frame = closeFrameFor(0, 0, focusOffset, zoom, input.viewW, input.viewH)
  /* In a glide under Z0 the frame is the camera's own, not on whole pixels, so every body stands on the map's pixel. */
  if (zoom > Z0) {
    shiftFrame(frame, input.viewW, input.viewH, input.shiftX ?? 0, input.shiftY ?? 0)
  } else {
    frame.viewCx = input.viewW / 2 + (input.shiftX ?? 0)
    frame.viewCy = input.viewH / 2 + (input.shiftY ?? 0)
  }
  closeScreenInto(scratchPlanetAt, frame, scratchPlanet.dx, scratchPlanet.dy)
  const px = scratchPlanetAt.x
  const py = scratchPlanetAt.y
  const actors: CloseActor[] = []
  const rings: CloseRing[] = []
  const draw = focusDrawOptions(input, time)

  const planetR = drawnPlanetPx(spec, planet, zoom)
  const planetRig = rigs.acquire(
    planetKey(input.starId, planetIndex),
    true,
    () => ({ planet, cls: state.cls, starSeed: input.starSeed, seedIndex: planetIndex, tempK: state.tempK, look: lookOf(input, planetIndex), home: input.world?.(planet.index)?.map }),
    lightTowardStarInto(scratchLight, scratchPlanet.dx, scratchPlanet.dy),
    time,
  )
  const planetLight = { x: scratchLight.x, y: scratchLight.y }
  const world = input.world?.(planet.index)
  actors.push({ layer: LAYER_FOCUS, sx: px, sy: py, r: planetR, planetIndex, moonIndex: null, rig: planetRig, fallback: lookFor(state.cls), light: planetLight, time, alpha, flat: !wearsGlobe(planetR, zoom, alpha), draw: world === undefined ? draw : { ...draw, clouds: marksGlobe(world) ? false : draw?.clouds, world } })

  const suns = sunsFor(input, px, py, planetR, planetLight, state.aAU)
  closeScreenInto(scratchPoint, frame, 0, 0)
  const hostShare = hostInViewShare(scratchPoint.x, scratchPoint.y, input.viewW, input.viewH)
  if (hostShare > 0) {
    for (const sun of suns) {
      sun.alpha = 1 - hostShare
    }
  }
  pushMoons(actors, rings, rigs, input, frame, planetIndex, px, py, planetR, alpha, { back: LAYER_BACK, front: LAYER_FRONT, focus: moon === undefined ? null : { moonIndex, layer: LAYER_FOCUS_MOON, draw } })
  const drawnPlanets = (1 << planetIndex) | pushNeighbours(actors, rings, rigs, input, frame, planetIndex)
  capDetail(actors, FOCUS_LAYERS, input.viewW, input.viewH)
  return { starId: input.starId, planetIndex, moonIndex, frame, actors, rings, suns, drawnPlanets }
}
