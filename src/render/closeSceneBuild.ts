import { bodyRadiusPx, closeFrameFor, closeScreenInto, fadeIn, moonBasePx, type ClosePoint } from './closeup'
import { lookFor, moonVisible, planetRadiusPx } from './planets'
import { type Offset } from '../systems'
import { habitabilityOf } from '../systems/habitability'
import { parentSkyInto, parentSkyRatio, moonAngleAt, isFrontPhase, lightTowardStarInto, moonWorldOrbit, planetOffsetInto, moonOffsetInto, moonSpecAsPlanet } from './closeFrame'
import { CloseRigs } from './closeRigs'
import { scratchLight, moonKey, planetKey, focusDrawOptions, hostInViewShare, sunsFor, pushMoonActor, lookOf, moonPrep } from './closeSceneDraw'
import { capDetail, pushNeighbours } from './closeNeighbours'
import type { CloseActor, CloseRing, CloseScene, CloseInput } from './closeTypes'

export const LAYER_SKY = 0

export const LAYER_BACK = 1

export const LAYER_FOCUS = 2

export const LAYER_FRONT = 3

export const LAYER_FOCUS_MOON = 4

const FOCUS_LAYERS = [LAYER_FOCUS, LAYER_FOCUS_MOON]

const scratchOffset: Offset = { dx: 0, dy: 0 }

const scratchFocus: Offset = { dx: 0, dy: 0 }

const scratchPoint: ClosePoint = { x: 0, y: 0 }

const scratchSky = { cx: 0, cy: 0, r: 0 }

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
  planetOffsetInto(scratchFocus, spec, planetIndex, time)
  const focusOffset = moon === undefined ? scratchFocus : moonOffsetInto(scratchFocus, spec, planetIndex, moonIndex, time)
  const frame = closeFrameFor(0, 0, focusOffset, zoom, input.viewW, input.viewH)
  frame.viewCx += Math.round(input.shiftX ?? 0)
  frame.viewCy += Math.round(input.shiftY ?? 0)
  const cx = frame.viewCx
  const cy = frame.viewCy
  const actors: CloseActor[] = []
  const rings: CloseRing[] = []

  const focusBase = moon === undefined ? planetBase : moonBasePx(planetBase, moon.radiusEarth, planet.radiusEarth)
  const focusR = bodyRadiusPx(focusBase, zoom)
  const focusSpec = moon === undefined ? planet : moonSpecAsPlanet(moon)
  const focusCls = moon === undefined ? state.cls : 'barren'
  const focusRig = rigs.acquire(
    moon === undefined ? planetKey(input.starId, planetIndex) : moonKey(input.starId, planetIndex, moonIndex),
    true,
    () =>
      moon === undefined
        ? { planet: focusSpec, cls: focusCls, starSeed: input.starSeed, seedIndex: planetIndex, tempK: state.tempK, look: lookOf(input, planetIndex) }
        : moonPrep(input, planetIndex, moonIndex, state.tempK, state.cls),
    lightTowardStarInto(scratchLight, focusOffset.dx, focusOffset.dy),
    time,
  )
  const focusLight = { x: scratchLight.x, y: scratchLight.y }
  actors.push({
    layer: moon === undefined ? LAYER_FOCUS : LAYER_FOCUS_MOON,
    sx: cx,
    sy: cy,
    r: focusR,
    planetIndex,
    moonIndex: moon === undefined ? null : moonIndex,
    rig: focusRig,
    fallback: lookFor(moon === undefined ? focusCls : 'barren').lit,
    light: focusLight,
    time,
    draw: focusDrawOptions(input, time),
  })

  const suns = sunsFor(input, cx, cy, focusR, focusLight, state.aAU)
  closeScreenInto(scratchPoint, frame, 0, 0)
  const hostShare = hostInViewShare(scratchPoint.x, scratchPoint.y, input.viewW, input.viewH)
  if (hostShare > 0) {
    for (const sun of suns) {
      sun.alpha = 1 - hostShare
    }
  }
  if (moon === undefined) {
    planet.moons.forEach((m, j) => {
      moonOffsetInto(scratchOffset, spec, planetIndex, j, time)
      closeScreenInto(scratchPoint, frame, scratchOffset.dx, scratchOffset.dy)
      const r = bodyRadiusPx(moonBasePx(planetBase, m.radiusEarth, planet.radiusEarth), zoom)
      const front = isFrontPhase(moonAngleAt(m, time))
      pushMoonActor(actors, rigs, input, planetIndex, j, scratchOffset, scratchPoint, r, front ? LAYER_FRONT : LAYER_BACK, fadeIn(zoom))
      const orbitPx = moonWorldOrbit(spec, planetIndex, j) * zoom
      if (moonVisible(orbitPx)) {
        rings.push({ cx, cy, r: orbitPx })
      }
    })
    const drawnPlanets = (1 << planetIndex) | pushNeighbours(actors, rigs, input, frame, planetIndex)
    capDetail(actors, FOCUS_LAYERS, input.viewW, input.viewH)
    return { starId: input.starId, planetIndex, moonIndex, frame, actors, rings, suns, drawnPlanets }
  }

  planetOffsetInto(scratchOffset, spec, planetIndex, time)
  const bearingX = scratchOffset.dx - focusOffset.dx
  const bearingY = scratchOffset.dy - focusOffset.dy
  parentSkyInto(scratchSky, cx, cy, focusR, bearingX, bearingY, parentSkyRatio(planet.radiusEarth, moon.radiusEarth), Math.min(input.viewW, input.viewH))
  const parentRig = rigs.acquire(
    planetKey(input.starId, planetIndex),
    true,
    () => ({ planet, cls: state.cls, starSeed: input.starSeed, seedIndex: planetIndex, tempK: state.tempK, look: lookOf(input, planetIndex) }),
    focusLight,
    time,
  )
  actors.push({
    layer: LAYER_SKY,
    sx: Math.round(scratchSky.cx),
    sy: Math.round(scratchSky.cy),
    r: scratchSky.r,
    planetIndex,
    moonIndex: null,
    rig: parentRig,
    fallback: lookFor(state.cls).lit,
    light: focusLight,
    time,
  })
  planet.moons.forEach((m, j) => {
    if (j === moonIndex) {
      return
    }
    moonOffsetInto(scratchOffset, spec, planetIndex, j, time)
    closeScreenInto(scratchPoint, frame, scratchOffset.dx, scratchOffset.dy)
    const r = bodyRadiusPx(moonBasePx(planetBase, m.radiusEarth, planet.radiusEarth), zoom)
    pushMoonActor(actors, rigs, input, planetIndex, j, scratchOffset, scratchPoint, r, LAYER_BACK, fadeIn(zoom))
  })
  const drawnPlanets = (1 << planetIndex) | pushNeighbours(actors, rigs, input, frame, planetIndex)
  capDetail(actors, FOCUS_LAYERS, input.viewW, input.viewH)
  return { starId: input.starId, planetIndex, moonIndex, frame, actors, rings, suns, drawnPlanets }
}
