import { bodyRadiusPx, closeFrameFor, closeScreenInto, fadeIn, moonBasePx, shiftFrame, type ClosePoint } from './closeup'
import { lookFor, moonVisible, planetRadiusPx } from './planets'
import { type Offset, type PlanetClass } from '../systems'
import { habitabilityOf } from '../systems/habitability'
import { moonAngleAt, isFrontPhase, lightTowardStarInto, moonWorldOrbit, planetOffsetInto, moonOffsetInto } from './closeFrame'
import { CloseRigs } from './closeRigs'
import { type CloseDrawOptions } from './closeGlobe'
import { scratchLight, moonKey, planetKey, focusDrawOptions, hostInViewShare, sunsFor, pushMoonActor, lookOf, moonPrep } from './closeSceneDraw'
import { capDetail, pushNeighbours } from './closeNeighbours'
import type { CloseActor, CloseRing, CloseScene, CloseInput } from './closeTypes'

export const LAYER_BACK = 1

export const LAYER_FOCUS = 2

export const LAYER_FRONT = 3

export const LAYER_FOCUS_MOON = 4

const FOCUS_LAYERS = [LAYER_FOCUS, LAYER_FOCUS_MOON]

const scratchOffset: Offset = { dx: 0, dy: 0 }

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
  const planetBase = planetRadiusPx(planet.radiusEarth)
  planetOffsetInto(scratchPlanet, spec, planetIndex, time)
  const focusOffset = moon === undefined ? scratchPlanet : moonOffsetInto(scratchFocus, spec, planetIndex, moonIndex, time)
  const frame = closeFrameFor(0, 0, focusOffset, zoom, input.viewW, input.viewH)
  shiftFrame(frame, input.viewW, input.viewH, input.shiftX ?? 0, input.shiftY ?? 0)
  closeScreenInto(scratchPlanetAt, frame, scratchPlanet.dx, scratchPlanet.dy)
  const px = scratchPlanetAt.x
  const py = scratchPlanetAt.y
  const actors: CloseActor[] = []
  const rings: CloseRing[] = []
  const draw = focusDrawOptions(input, time)

  const planetR = bodyRadiusPx(planetBase, zoom)
  const planetRig = rigs.acquire(
    planetKey(input.starId, planetIndex),
    true,
    () => ({ planet, cls: state.cls, starSeed: input.starSeed, seedIndex: planetIndex, tempK: state.tempK, look: lookOf(input, planetIndex) }),
    lightTowardStarInto(scratchLight, scratchPlanet.dx, scratchPlanet.dy),
    time,
  )
  const planetLight = { x: scratchLight.x, y: scratchLight.y }
  const world = input.world?.(planet.index)
  actors.push({ layer: LAYER_FOCUS, sx: px, sy: py, r: planetR, planetIndex, moonIndex: null, rig: planetRig, fallback: lookFor(state.cls).lit, light: planetLight, time, draw: world === undefined ? draw : { ...draw, clouds: false, world } })

  const suns = sunsFor(input, px, py, planetR, planetLight, state.aAU)
  closeScreenInto(scratchPoint, frame, 0, 0)
  const hostShare = hostInViewShare(scratchPoint.x, scratchPoint.y, input.viewW, input.viewH)
  if (hostShare > 0) {
    for (const sun of suns) {
      sun.alpha = 1 - hostShare
    }
  }
  planet.moons.forEach((m, j) => {
    moonOffsetInto(scratchOffset, spec, planetIndex, j, time)
    closeScreenInto(scratchPoint, frame, scratchOffset.dx, scratchOffset.dy)
    const r = bodyRadiusPx(moonBasePx(planetBase, m.radiusEarth, planet.radiusEarth), zoom)
    if (j === moonIndex) {
      pushFocusMoon(actors, rigs, input, j, scratchOffset, r, frame.viewCx, frame.viewCy, state, draw)
    } else {
      pushMoonActor(actors, rigs, input, planetIndex, j, scratchOffset, scratchPoint, r, isFrontPhase(moonAngleAt(m, time)) ? LAYER_FRONT : LAYER_BACK, fadeIn(zoom))
    }
    const orbitPx = moonWorldOrbit(spec, planetIndex, j) * zoom
    if (moonVisible(orbitPx)) {
      rings.push({ cx: px, cy: py, r: orbitPx })
    }
  })
  const drawnPlanets = (1 << planetIndex) | pushNeighbours(actors, rigs, input, frame, planetIndex)
  capDetail(actors, FOCUS_LAYERS, input.viewW, input.viewH)
  return { starId: input.starId, planetIndex, moonIndex, frame, actors, rings, suns, drawnPlanets }
}

function pushFocusMoon(actors: CloseActor[], rigs: CloseRigs, input: CloseInput, moonIndex: number, offset: Offset, r: number, cx: number, cy: number, state: { tempK: number; cls: PlanetClass }, draw: CloseDrawOptions): void {
  const rig = rigs.acquire(moonKey(input.starId, input.planetIndex, moonIndex), true, () => moonPrep(input, input.planetIndex, moonIndex, state.tempK, state.cls), lightTowardStarInto(scratchLight, offset.dx, offset.dy), input.time)
  actors.push({ layer: LAYER_FOCUS_MOON, sx: cx, sy: cy, r, planetIndex: input.planetIndex, moonIndex, rig, fallback: lookFor('barren').lit, light: { x: scratchLight.x, y: scratchLight.y }, time: input.time, draw })
}
