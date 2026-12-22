import type { GalaxyBaker } from './galaxyBake'
import { STAMP_GROW_PX, STAMP_SLACK, STAMP_STALE, STAMP_TURN_PX } from './galaxyForm.constants'
import type { FormTrack } from './galaxyFormTrack'
import { paintStamp, paintTide, Stamp, tiltAt, type StampLayer } from './galaxyStamp'
import type { TideSprite } from './galaxySprite'

/* Keeps one galaxy's stamp and paints it again only when something of it has moved by about a pixel. */
export class GalaxyPainter {
  readonly stamp = new Stamp()
  layers: StampLayer[] = []
  private R = -1
  private turn = 0
  private alpha = 0
  /* Frames this stamp has waited for its turn. */
  waited = 0

  /* Returns the pixels painted, 0 when the picture is kept: nothing moved, or there was no room for it this frame. */
  paint(baker: GalaxyBaker, t: FormTrack, R: number, alpha: number, room = Number.POSITIVE_INFINITY): number {
    const layers: StampLayer[] = [layerOf(baker, t, t.spec, R, t.from === null ? 1 : t.fade)]
    if (t.from !== null) {
      layers.push(layerOf(baker, t, t.from, R, 1 - t.fade))
    }
    const turns = layers.some((l) => l.spec.hand !== 0)
    const kept =
      Math.abs(R - this.R) < STAMP_GROW_PX &&
      (!turns || Math.abs(t.turn - this.turn) * R < STAMP_TURN_PX) &&
      Math.abs(alpha - this.alpha) < STAMP_SLACK &&
      layers.length === this.layers.length &&
      layers.every((l, k) => sameLayer(l, this.layers[k]))
    if (kept) {
      this.waited = 0
      return 0
    }
    if (room <= 0 && this.alpha > 0 && Math.abs(R - this.R) < STAMP_STALE * R) {
      this.waited++
      return 0
    }
    this.waited = 0
    this.layers = layers
    this.R = R
    this.turn = t.turn
    this.alpha = alpha
    if (alpha > 0) {
      paintStamp(this.stamp, layers, { R, turn: t.turn, alpha })
    }
    return Math.max(1, layers.length * this.stamp.side ** 2)
  }
}

function layerOf(baker: GalaxyBaker, t: FormTrack, spec: FormTrack['spec'], R: number, weight: number): StampLayer {
  const { q, angle } = t.lieOf(spec)
  return { sprite: baker.galaxy(spec, R), spec, q: spec.disc > 0 ? tiltAt(q, R) : q, angle, weight }
}

function sameLayer(a: StampLayer, b: StampLayer): boolean {
  return a.sprite === b.sprite && a.spec === b.spec && Math.abs(a.q - b.q) < STAMP_SLACK && Math.abs(a.angle - b.angle) < 2 * STAMP_SLACK && Math.abs(a.weight - b.weight) < 2 * STAMP_SLACK
}

/* The same for a galaxy's tides, which turn with its partner. */
export class TidePainter {
  readonly stamp = new Stamp()
  private sprite: TideSprite | null = null
  private R = -1
  private angle = 0
  private alpha = 0
  /* Whether there is a tide to lay. */
  shown = false
  waited = 0

  /* Returns the pixels painted, as GalaxyPainter does; a tide's pixel costs half a galaxy's or less. */
  paint(baker: GalaxyBaker, t: FormTrack, R: number, alpha: number, room = Number.POSITIVE_INFINITY): number {
    const sprite = baker.tide(t.seed, t.spec.hand, R)
    this.shown = sprite !== null
    if (sprite === null) {
      return 0
    }
    if (sprite === this.sprite && Math.abs(R - this.R) < STAMP_GROW_PX && Math.abs(t.partnerAngle - this.angle) * R < STAMP_TURN_PX && Math.abs(alpha - this.alpha) < STAMP_SLACK) {
      this.waited = 0
      return 0
    }
    if (room <= 0 && this.alpha > 0 && Math.abs(R - this.R) < STAMP_STALE * R) {
      this.waited++
      return 0
    }
    this.waited = 0
    this.sprite = sprite
    this.R = R
    this.angle = t.partnerAngle
    this.alpha = alpha
    paintTide(this.stamp, sprite, { R, turn: t.partnerAngle, alpha }, t.spec.life > 0)
    return this.stamp.side ** 2 / 4
  }
}
