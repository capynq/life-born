import { clamp, hash, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Pose } from '../../paint/shipPaint'
import { newBent } from '../look/bent'
import type { JumpMoment, JumpStage } from '../look/jumpLook'
import { paintBow, paintFlash, paintRay, paintThread, shine } from '../look/lights'
import { BEND, COMES, FLASH, OPENS, OUT, POINT, RUNS, SHEDS, SWING } from './fold.constants'
import { darkAfter, lens, ripples, swung } from './foldLens'

const bent = newBent()

/* How far space has opened before she is there, 0 to 1. */
const opened = (t: number): number => smooth(-OUT.opensS, 0, t)
const gone = (t: number): number => clamp((t + OUT.opensS) / OUT.goesS)

/* A star that was not there: a point with four arms that grow. */
function point(s: Screen, { x, y, len, t, ink, clock }: JumpMoment): void {
  const g = opened(t)
  const b = g * (1 - POINT.trembles + POINT.trembles * Math.sin(clock * POINT.beats))
  s.glow(x, y, len * (POINT.wide + POINT.grows * g), ink, POINT.glow * b, POINT.shades)
  for (let k = 0; k < 4; k++) {
    paintRay(s, x, y, { dir: (k * Math.PI) / 2, long: len * (POINT.arm + POINT.arms * g * g), root: 1 }, ink, POINT.bright * b)
  }
}

/* The last light runs along her sides from bow to stern, lets go of her and is left behind. */
function sheds(s: Screen, { x, y, heading, len }: Pose, t: number, seed: number, ink: RGB): void {
  const { strands, lastsS, each, back, near, sides, parts, long, longer, bright } = SHEDS
  const c = Math.cos(heading)
  const n = Math.sin(heading)
  for (let k = 0; k < strands; k++) {
    const begins = hash(seed + k, 61) * lastsS * (1 - each)
    const f = (t - begins) / (lastsS * each)
    if (f <= 0 || f >= 1) {
      continue
    }
    const side = k % 2 === 0 ? 1 : -1
    const along = 0.5 - f * back
    const wide = near + sides * smooth(0.5, -0.3, along) + parts * hash(seed + k, 62) * smooth(-0.4, -back, along)
    const cells = long + len * longer * (1 - f)
    for (let q = 0; q < cells; q++) {
      const u = along * len + q
      shine(s, x + c * u - n * side * wide * len, y + n * u + c * side * wide * len, ink, bright * (1 - f) * (1 - q / cells))
    }
  }
}

/* The bows that draw in on the point while space opens. */
function opening(s: Screen, { x, y, way, len, t, clock, ink }: JumpMoment): void {
  const { from, closes, bow, stern } = OPENS
  const g = opened(t)
  const r = len * (from - closes * g)
  paintBow(s, x, y, { dir: way, r, open: bow.open + bow.opens * g, thick: 1 + bow.thick * g }, ink, g)
  paintBow(s, x, y, { dir: way + Math.PI + stern.sways * Math.sin(clock * stern.beats), r: r * stern.r, open: stern.open, thick: 1 }, ink, stern.bright * g)
}

/* Her light runs on before her. */
function running(s: Screen, { x, y, way, len, t, ink }: JumpMoment): void {
  const f = t / RUNS.lastsS
  if (f >= 1) {
    return
  }
  const { outer, inner, stern } = RUNS
  const left = 1 - f
  const r = len * (1 + RUNS.r * f)
  paintBow(s, x, y, { dir: way + outer.leans, r, open: outer.open - outer.closes * f, thick: 1 + outer.thick * left }, ink, outer.bright * left ** outer.fades)
  paintBow(s, x, y, { dir: way + inner.leans, r: r * inner.r, open: inner.open, thick: 1 }, ink, inner.bright * left ** inner.fades)
  paintBow(s, x, y, { dir: way + Math.PI, r: len * (stern.from + stern.r * Math.sqrt(f)), open: stern.open, thick: 1 + stern.thick * left }, ink, stern.bright * left ** stern.fades)
}

export const arriving: JumpStage<JumpMoment> = {
  her(pose, { x, y, way, len, t }) {
    if (t < 0) {
      const p = gone(t)
      pose.to = mix(1, -1, p)
      pose.lit = p
      pose.alpha = p < 1 ? 1 : 0
      return
    }
    const out = (pose.x - x) * Math.cos(way) + (pose.y - y) * Math.sin(way)
    pose.alpha = 1
    pose.from = t < OUT.cutS ? Math.max(pose.from, (-2 * out) / len) : pose.from
    pose.lit = clamp(1 - t / OUT.coolS)
  },

  under(s, m) {
    const { x, y, way, len, t, ink, seed } = m
    const swing = t < 0 ? opened(t) : swung(t)
    if (t < 0) {
      bent.reach = len * OUT.reach
      bent.high = 0
    } else {
      ripples(bent, len, t, len * OUT.reach)
    }
    bent.ring = -len * (t < 0 ? OUT.ring : OUT.swing) * swing
    bent.draws = -len * swing
    bent.dims = BEND.dims * (t < 0 ? swing : darkAfter(t))
    if (t < SWING.restS) {
      lens.bend(s, x, y, bent)
    }
    if (t < 0) {
      opening(s, m)
      return
    }
    paintThread(s, x, y, { way: way + Math.PI, long: len * OUT.thread, seed }, t / FLASH.threadS, ink)
    running(s, m)
  },

  over(s, m, pose) {
    const { x, y, way, len, t, ink, seed } = m
    if (t < 0) {
      const p = gone(t)
      if (p < 1) {
        const at = len * (0.5 - p)
        paintRay(s, pose.x + Math.cos(way) * at, pose.y + Math.sin(way) * at, { dir: way, long: len * (COMES.long + COMES.grows * p), root: COMES.root }, ink, COMES.bright)
      }
      point(s, m)
      return
    }
    sheds(s, pose, t, seed, ink)
    paintFlash(s, x, y, way, len * FLASH.size, t / FLASH.lastsS, ink)
  },
}
