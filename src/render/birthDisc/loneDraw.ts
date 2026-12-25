import type { Framebuffer } from '../framebuffer'
import { LOOK } from '../planets'
import type { SceneState } from '../sceneState'
import { drawFlatWorld, drawWorld, globeOnMap } from '../smallWorld'
import { DISC_CLEAR_PX, DISC_INNER, DISC_LEAST, DISC_WIDTH_PX, DUST_SEEN, HIT_DENSITY, LONE_RATIO_LEAST } from './disc.constants'
import { KeptDisc, lightOf } from './discDraw'
import { onDisc } from './discHit'
import { glowDisc, layDisc, type DiscHalf, type DiscScene } from './discPaint'
import type { DiscShape } from './discPicture'
import { clearGaps, settle } from './discPlace'
import { over } from './discStage'
import type { DiscGap } from './discTable'
import { loneDiscOf, type LoneDisc } from './loneBook'
import { warmBall } from './ownWarmth'

/* Where such a body is drawn, how large, and the zoom. */
export interface LoneAt {
  x: number
  y: number
  r: number
  zoom: number
}

/* The disc of a body with no star as it is drawn at one size, and its two paintings: by the light of the star it was thrown away from, and by its own. */
interface LonePlace {
  cx: number
  cy: number
  shape: DiscShape
  gaps: DiscGap[]
  alpha: number
  starlit: KeptDisc
  glowing: KeptDisc
  r: number
  zoom: number
  look: number
}

const places = new WeakMap<LoneDisc, LonePlace>()
const scene: DiscScene = { light: { x: 0, y: 0 }, power: 1, alpha: 1, turned: 0, own: true, star: null }

/* A giant's disc keeps the width it had among the worlds of its system, but far away, where that would be too little to see in the dark: there it takes more as its star's light leaves it. */
function outerPx({ ratio, giant, turned }: LoneDisc, r: number, zoom: number): number {
  const room = giant === null ? Infinity : Math.max(giant.disc.room * zoom, (DISC_LEAST + (LONE_RATIO_LEAST - DISC_LEAST) * turned) * r)
  return Math.min(ratio * r, room)
}

function placeOf(disc: LoneDisc, r: number, zoom: number): LonePlace {
  let place = places.get(disc)
  if (place === undefined) {
    place = { cx: 0, cy: 0, shape: { r: 0, inner: 0, outer: 0, flat: disc.way.flat, lean: disc.way.lean }, gaps: [], alpha: 0, starlit: new KeptDisc(), glowing: new KeptDisc(), r: 0, zoom: 0, look: -1 }
    places.set(disc, place)
  }
  if (place.r === r && place.zoom === zoom && place.look === disc.look) {
    return place
  }
  Object.assign(place, { r, zoom, look: disc.look })
  const { shape, gaps } = place
  const outer = outerPx(disc, r, zoom)
  shape.r = r
  shape.inner = Math.max(r + DISC_CLEAR_PX, DISC_INNER * r)
  shape.outer = Math.max(outer, shape.inner + 1)
  place.alpha = over(DISC_WIDTH_PX, outer - shape.inner)
  if (disc.giant !== null) {
    settle(shape, disc.giant.disc, disc.giant.planet)
    clearGaps(gaps, shape, disc.giant.disc, disc.giant.planet, zoom)
  }
  return place
}

/* How far a body of radius `r` px is seen from its middle with its disc at `zoom`: the disc draws in to it as the last of the dust goes. */
export function loneSeenPx(id: number, r: number, zoom: number): number {
  const disc = loneDiscOf(id)
  return disc === null ? r : r + (outerPx(disc, r, zoom) - r) * over(DUST_SEEN, disc.stage.density)
}

/* Whether the point (dx, dy) from the lone body `id`, drawn `r` px wide, lies on its disc. */
export function onLoneDisc(id: number, r: number, zoom: number, dx: number, dy: number): boolean {
  const disc = loneDiscOf(id)
  if (disc === null) {
    return false
  }
  const { shape, gaps, alpha } = placeOf(disc, r, zoom)
  return alpha * disc.stage.density >= HIT_DENSITY && onDisc(shape, gaps, dx, dy)
}

/* One half of the disc of the lone body `id`, drawn at `at`; nothing for one without. The far half goes before the body, the near one after it. */
export function drawLoneDisc(fb: Framebuffer, id: number, { x, y, r, zoom }: LoneAt, half: DiscHalf, alpha = 1): void {
  const disc = loneDiscOf(id)
  if (disc === null) {
    return
  }
  const cx = Math.round(x)
  const cy = Math.round(y)
  const { turned } = disc
  if (half === 'near') {
    warmBall(fb, cx, cy, r, disc.warmth * turned * alpha)
  }
  const outer = outerPx(disc, r, zoom)
  if (cx + outer < 0 || cy + outer < 0 || cx - outer > fb.width || cy - outer > fb.height) {
    return
  }
  const place = placeOf(disc, r, zoom)
  place.cx = cx
  place.cy = cy
  const shown = alpha * place.alpha
  if (shown <= 0) {
    return
  }
  if (turned > 0) {
    layLone(fb, disc, place, half, shown, true)
  }
  if (turned < 1) {
    layLone(fb, disc, place, half, shown, false)
  }
  if (half === 'far') {
    glowDisc(fb, cx, cy, place.shape, disc.stage.dusty * shown)
  }
}

/* The ball of a giant just torn away, on the map, as far as its star still lights it: its own globe, as in the system it was in. */
export function drawStarlitBall(fb: Framebuffer, id: number, { x, y, r, zoom }: LoneAt, time: number, rigOf: SceneState['loneRig']): void {
  const disc = loneDiscOf(id)
  if (disc === null || disc.turned >= 1) {
    return
  }
  const lit = 1 - disc.turned
  const rig = globeOnMap(r, zoom, 1) ? (rigOf?.(id, disc.light, time) ?? null) : null
  const share = rig?.shown ?? 0
  if (share < 1) {
    drawFlatWorld(fb, x, y, r, LOOK['gas-giant'], true, null, disc.light, lit)
  }
  if (rig !== null && share > 0) {
    drawWorld(fb, x, y, r, rig, disc.light, time, lit * share, undefined, disc.stage.ring)
  }
}

function layLone(fb: Framebuffer, disc: LoneDisc, { cx, cy, shape, gaps, starlit, glowing }: LonePlace, half: DiscHalf, alpha: number, own: boolean): void {
  const kept = own ? glowing : starlit
  const stage = own ? disc.glow : disc.stage
  if (half === 'far') {
    kept.paint({ seed: disc.way.seed, great: disc.great }, stage, shape, gaps, own, cx, cy, fb.width, fb.height)
  }
  scene.own = own
  scene.turned = own ? 0 : disc.turned
  scene.light = disc.light
  scene.power = lightOf(stage.power, shape.outer)
  scene.alpha = alpha
  layDisc(fb, cx, cy, kept.picture, shape, scene, half)
}
