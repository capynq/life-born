import type { Framebuffer } from '../framebuffer'
import type { Light } from '../closeFrame'
import { DISC_WALL_LIGHT, DISC_WALL_PX, REPAINTS_A_FRAME } from './disc.constants'
import { glowDisc, layDisc, type DiscHalf, type DiscScene } from './discPaint'
import type { StarBehind } from './discCrossing'
import { clipDown, clipUp, newPicture, paintPicture, type DiscPicture, type DiscShape } from './discPicture'
import type { DiscPlace } from './discPlace'
import { over, type DiscStage } from './discStage'
import { finenessOf, newTable, tableInto, type DiscGap, type DiscMake, type DiscTable } from './discTable'

/* What a painting was made for, as numbers: writing over them tells whether any has changed. */
class Marks {
  private readonly held: number[] = []
  private at = 0
  private moved = false

  begin(): void {
    this.at = 0
    this.moved = false
  }

  put(value: number): void {
    if (this.held[this.at] !== value) {
      this.held[this.at] = value
      this.moved = true
    }
    this.at++
  }

  /* Whether they differ from what stood here at the last `end`. */
  end(): boolean {
    const changed = this.moved || this.held.length !== this.at
    this.held.length = this.at
    return changed
  }
}

/* The light on a disc that reaches `outer` px. */
export const lightOf = (power: number, outer: number): number => power * (1 - (1 - DISC_WALL_LIGHT) * over(DISC_WALL_PX, outer))

/* A disc's painting, kept while it looks the same. */
export class KeptDisc {
  private readonly table: DiscTable = newTable()
  readonly picture: DiscPicture = newPicture()
  private readonly size = new Marks()
  private readonly make = new Marks()
  private stale = true
  private painted = false

  /* Makes the painting fit this disc in a frame of this size with its middle at (cx, cy). Where only its age has moved on, it waits for its turn, if it `waits` at all. */
  paint(of: DiscMake, stage: DiscStage, shape: DiscShape, gaps: readonly DiscGap[], own: boolean, cx: number, cy: number, width: number, height: number, waits = true): void {
    const { size, make } = this
    const { r, inner, outer } = shape
    size.begin()
    size.put(r)
    size.put(inner)
    size.put(outer)
    size.put(Math.max(clipDown(-cx), -outer))
    size.put(Math.max(clipDown(-cy), -outer))
    size.put(Math.min(clipUp(width - cx), outer))
    size.put(Math.min(clipUp(height - cy), outer))
    const resized = size.end()
    make.begin()
    make.put(of.seed)
    make.put(finenessOf(of.great))
    make.put(stage.gaps)
    make.put(stage.density)
    make.put(stage.power)
    make.put(stage.fade)
    make.put(stage.frost)
    make.put(shape.flat)
    make.put(shape.lean)
    for (const gap of gaps) {
      make.put(gap.at)
      make.put(gap.wide)
    }
    this.stale = make.end() || this.stale
    if (!resized && (!this.stale || (waits && this.painted && !mayPaint(this)))) {
      return
    }
    if (this.stale) {
      tableInto(this.table, of, stage, gaps)
    }
    this.stale = false
    this.painted = true
    paintPicture(this.picture, shape, { table: this.table, power: lightOf(stage.power, outer), dusty: stage.dusty, own, great: of.great }, { left: clipDown(-cx), top: clipDown(-cy), right: clipUp(width - cx), bottom: clipUp(height - cy) })
  }
}

/* Those that wait for a turn to be painted anew for their age, the longest waiting first; the first `served` of them have one in this frame. */
const line: KeptDisc[] = []
const asked = new Set<KeptDisc>()
let served = 0
let spare: number = REPAINTS_A_FRAME

function mayPaint(disc: KeptDisc): boolean {
  const at = line.indexOf(disc)
  if (at >= 0 && at < served) {
    line.splice(at, 1)
    served--
    return true
  }
  if (at < 0 && spare > 0) {
    spare--
    return true
  }
  if (at < 0) {
    line.push(disc)
  }
  asked.add(disc)
  return false
}

/* A new frame: discs may be painted anew for their age again. One that did not ask in the last frame is out of the line. */
export function beginDiscs(): void {
  let kept = 0
  for (const disc of line) {
    if (asked.has(disc)) {
      line[kept++] = disc
    }
  }
  line.length = kept
  asked.clear()
  served = Math.min(REPAINTS_A_FRAME, kept)
  spare = REPAINTS_A_FRAME - served
}

const kept = new WeakMap<DiscPlace, KeptDisc>()
const scene: DiscScene = { light: { x: 0, y: 0 }, power: 1, alpha: 1, turned: 0, own: false, star: null }

/* One half of a giant's birth disc round (x, y): the far one goes before the giant, the near one after it. */
export function drawBirthDisc(fb: Framebuffer, place: DiscPlace, x: number, y: number, light: Light, alpha: number, half: DiscHalf, star: StarBehind | null = null): void {
  const { disc, shape } = place
  if (alpha <= 0 || place.alpha <= 0) {
    return
  }
  let held = kept.get(place)
  if (held === undefined) {
    held = new KeptDisc()
    kept.set(place, held)
  }
  const cx = Math.round(x)
  const cy = Math.round(y)
  if (half === 'far') {
    held.paint(disc, disc.stage, shape, place.gaps, false, cx, cy, fb.width, fb.height)
  }
  scene.light = light
  scene.power = lightOf(disc.stage.power, shape.outer)
  scene.alpha = alpha * place.alpha
  scene.star = star
  layDisc(fb, cx, cy, held.picture, shape, scene, half)
  if (half === 'far') {
    glowDisc(fb, cx, cy, shape, disc.stage.dusty * scene.alpha)
  }
}
