import type { PlanetSpec } from '../../systems'
import { Z0 } from '../closeup'
import type { Framebuffer } from '../framebuffer'
import { drawnPlanetPx } from '../planetSize'
import { drawShared } from '../withAlpha'
import { DISC_CLEAR_PX, DISC_INNER, GAP_LEAST_PX, STILL_GIANT_PX, STILL_OUTER, STILL_REACH } from './disc.constants'
import { discOf, discStands, type BirthDisc } from './discBook'
import { discEdges } from './discEdges'
import { KeptDisc } from './discDraw'
import { glowDisc, layDisc, type DiscHalf, type DiscScene } from './discPaint'
import type { DiscShape } from './discPicture'
import { clearGaps, settle } from './discPlace'
import type { DiscStage } from './discStage'
import type { DiscGap, DiscMake } from './discTable'
import type { LoneDisc } from './loneBook'
import { wearOf, wearStep } from '../worldWear/wearBook'
import { drawWearStill } from '../worldWear/wearStill'
import { warmBall } from './ownWarmth'

const mix = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share

/* A disc in a small picture of its own (the card's portrait, the row of worlds): the one it goes round is drawn small enough that the whole disc shows, and grows back to its usual size as the disc goes. */
export class DiscStill {
  private readonly kept = new KeptDisc()
  private readonly shape: DiscShape = { r: 0, inner: 0, outer: 0, flat: 1, lean: 0 }
  private readonly close: DiscShape = { r: 0, inner: 0, outer: 0, flat: 1, lean: 0 }
  private readonly gaps: DiscGap[] = []
  private readonly scene: DiscScene = { light: { x: 0, y: 0 }, power: 1, alpha: 1, own: false, star: null }

  /* The way, the size and the gaps of a giant's own disc, as the close-up has them, for a frame `art` px wide in which the giant alone has radius `full`; its radius beside the disc is returned. */
  ofGiant(disc: BirthDisc, planet: PlanetSpec, art: number, full: number): number {
    const { close, gaps } = this
    discEdges(close, disc, drawnPlanetPx(disc.system, planet, Z0), Z0)
    settle(this.shape, disc, planet)
    const r = this.fit(art, full, disc.stage.ring, disc.great)
    const share = (this.shape.outer - this.shape.inner) / (close.outer - close.inner)
    clearGaps(gaps, close, disc, planet, Z0, GAP_LEAST_PX / share, true)
    return r
  }

  /* The same for one with no moons to be seen. */
  ofLone({ way, stage, great }: LoneDisc, art: number, full: number): number {
    this.shape.flat = way.flat
    this.shape.lean = way.lean
    this.gaps.length = 0
    return this.fit(art, full, stage.ring, great)
  }

  private fit(art: number, full: number, gone: number, great: number): number {
    const { shape } = this
    const outer = mix(STILL_OUTER, great)
    const reach = STILL_REACH * art
    const small = Math.max(STILL_GIANT_PX, reach / outer)
    shape.r = small + (full - small) * gone
    shape.inner = Math.max(shape.r + DISC_CLEAR_PX * 0.5, DISC_INNER * shape.r)
    shape.outer = Math.max(shape.inner + 1, Math.min(reach, outer * shape.r))
    return shape.r
  }

  lay(fb: Framebuffer, cx: number, cy: number, of: DiscMake, stage: DiscStage, own: boolean, light: { x: number; y: number }, half: DiscHalf): void {
    const { shape, scene } = this
    if (half === 'far') {
      this.kept.paint(of, stage, shape, this.gaps, own, cx, cy, fb.width, fb.height, false)
      glowDisc(fb, cx, cy, shape, stage.dusty)
    }
    scene.light = light
    scene.power = stage.power
    scene.own = own
    layDisc(fb, cx, cy, this.kept.picture, shape, scene, half)
  }

  /* One with no star, in the disc it was born in or alone at its full size. */
  drawLone(fb: Framebuffer, lone: LoneDisc | null, full: number, globe: (r: number, rings: boolean) => void): number {
    if (lone === null) {
      globe(full, true)
      return full
    }
    const { stage, warmth } = lone
    const of = { seed: lone.way.seed, great: lone.great }
    const c = Math.floor(fb.width / 2)
    const r = this.ofLone(lone, fb.width, full)
    this.lay(fb, c, c, of, stage, true, this.scene.light, 'far')
    this.globeIn(fb, c, r, stage.ring, globe)
    warmBall(fb, c, c, r, warmth)
    this.lay(fb, c, c, of, stage, true, this.scene.light, 'near')
    return r
  }

  /* The ball with as much of its lasting ring as is out of the disc. */
  private globeIn(fb: Framebuffer, c: number, r: number, ring: number, globe: (r: number, rings: boolean) => void): void {
    globe(r, false)
    if (ring > 0) {
      drawShared(fb, c, c, fb.width, ring, () => globe(r, true))
    }
  }

  /* A giant with its birth disc, a world with what it wears, or one alone at its full size: `globe` draws it, with the ring that stays behind or without. */
  draw(fb: Framebuffer, planet: PlanetSpec, full: number, light: { x: number; y: number }, globe: (r: number, rings: boolean) => void): number {
    const disc = discOf(planet)
    if (!discStands(disc)) {
      const wear = wearOf(planet)
      if (wear !== null) {
        return drawWearStill(fb, planet, wear, full, light, (r) => globe(r, true))
      }
      globe(full, true)
      return full
    }
    const { stage } = disc
    const c = Math.floor(fb.width / 2)
    const r = this.ofGiant(disc, planet, fb.width, full)
    this.lay(fb, c, c, disc, stage, false, light, 'far')
    this.globeIn(fb, c, r, stage.ring, globe)
    this.lay(fb, c, c, disc, stage, false, light, 'near')
    return r
  }
}

/* What a picture of a world is kept by while its disc or what it wears looks the same: -1 with neither. */
export function discStep(planet: Pick<PlanetSpec, 'm0'>): number {
  const disc = discOf(planet)
  return discStands(disc) ? disc.step : wearStep(planet)
}
