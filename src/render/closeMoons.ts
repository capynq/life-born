import type { Offset } from '../systems'
import { habitabilityLight, habitabilityOf } from '../systems/habitability'
import type { CloseDrawOptions } from './closeGlobe'
import { lightTowardStarInto, moonAngleAt, moonDrawnOrbit, moonOffsetInto, type Light } from './closeFrame'
import type { CloseRigs } from './closeRigs'
import { moonKey, moonPrep } from './closeSceneDraw'
import type { CloseActor, CloseInput, CloseRing } from './closeTypes'
import { Z0, bodyRadiusPx, closeScreenInto, moonBasePx, type CloseFrame, type ClosePoint } from './closeup'
import { MOON_DOT_PX, lookFor, moonInk, moonShown, planetRadiusPx } from './planets'
import { moonInFront, planeOf } from './moonPlane'

const offset: Offset = { dx: 0, dy: 0 }
const at: ClosePoint = { x: 0, y: 0 }
const light: Light = { x: 0, y: 0 }

/* The layers a planet's moons are drawn on: behind it, before it, and the one the view is on. */
export interface MoonLayers {
  back: number
  front: number
  focus: { moonIndex: number; layer: number; draw: CloseDrawOptions } | null
}

/* The moons and moon paths of planet `planetIndex`, drawn `planetR` px large at `x`, `y`: by the map's own rules (planetMoons.ts), so a planet that passes between the map and the close scene, at any zoom and in the middle of a glide, keeps its moons as they were. */
export function pushMoons(actors: CloseActor[], rings: CloseRing[], rigs: CloseRigs, input: CloseInput, frame: CloseFrame, planetIndex: number, x: number, y: number, planetR: number, alpha: number, layers: MoonLayers): void {
  const { spec, zoom, time } = input
  const planet = spec.planets[planetIndex]
  const state = habitabilityOf(planet, input.mass, input.pair)
  const base = planetRadiusPx(planet.radiusEarth)
  planet.moons.forEach((moon, j) => {
    const orbitPx = moonDrawnOrbit(spec, planetIndex, j, zoom) * zoom
    const clear = moonShown(moon, orbitPx, planetR)
    if (clear) {
      const plane = planeOf(moon)
      rings.push({ cx: x, cy: y, r: orbitPx, alpha: alpha * (plane?.path ?? 1), plane })
    }
    moonOffsetInto(offset, spec, planetIndex, j, time, zoom)
    closeScreenInto(at, frame, offset.dx, offset.dy)
    lightTowardStarInto(light, offset.dx, offset.dy)
    const focus = layers.focus !== null && layers.focus.moonIndex === j ? layers.focus : null
    actors.push({
      layer: focus !== null ? focus.layer : moonInFront(moon, moonAngleAt(moon, time)) ? layers.front : layers.back,
      sx: at.x,
      sy: at.y,
      r: zoom <= Z0 ? MOON_DOT_PX : bodyRadiusPx(moonBasePx(base, moon.radiusEarth, planet.radiusEarth), zoom),
      planetIndex,
      moonIndex: j,
      rig: rigs.acquire(moonKey(input.starId, planetIndex, j), focus !== null, () => moonPrep(input, planetIndex, j, state.tempK, state.cls), light, time),
      fallback: lookFor('barren'),
      ink: moonInk(planet, j, habitabilityLight(input.mass, input.pair ?? null).frostX),
      light: { x: light.x, y: light.y },
      time,
      alpha: clear || (focus !== null && zoom > Z0) ? alpha : 0,
      ...(focus === null ? {} : { draw: focus.draw }),
    })
  })
}
