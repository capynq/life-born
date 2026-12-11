import {
  ANGLE_EASE_S,
  CLASS_FADE_S,
  CLASS_LATCH_S,
  MAX_STEP_S,
  MERGE_EASE_S,
  MOMENT_EASE_S,
  PAIR_ENTER,
  PAIR_LEAVE,
  Q_FLOOR,
  RADIUS_PER_SPREAD,
  ROUND_HOLD_Q,
  SIZE_EASE_S,
} from './galaxyForm.constants'
import { isDiscForm, type FormClass } from './galaxyForm'

/* What one galaxy's members say this frame: the weighted centre, the second moments and the mean distance about it, in world units. */
export interface FormInput {
  cls: FormClass
  cx: number
  cy: number
  xx: number
  yy: number
  xy: number
  spread: number
  mass: number
}

/* One galaxy's eased form state on the page: the latched class (and the one it fades from), the eased moment tensor, the size in log space, the held angle and the merge tails. Snapped on first sight, then moved only by wall time. */
export class FormTrack {
  cls: FormClass
  from: FormClass | null = null
  fade = 1
  pending: FormClass | null = null
  pendingS = 0
  cx: number
  cy: number
  xx: number
  yy: number
  xy: number
  logR: number
  logMass: number
  angle = 0
  q = 1
  merge = 0
  partner: number | null = null
  partnerAngle = 0
  seen = true

  constructor(readonly uid: number, readonly seed: number, input: FormInput) {
    this.cls = input.cls
    this.cx = input.cx
    this.cy = input.cy
    this.xx = input.xx
    this.yy = input.yy
    this.xy = input.xy
    this.logR = Math.log(radiusOfSpread(input.spread))
    this.logMass = Math.log(Math.max(1, input.mass))
    this.readFrame(true)
  }

  get radius(): number {
    return Math.exp(this.logR)
  }

  step(input: FormInput, dtIn: number): void {
    const dt = Math.min(MAX_STEP_S, Math.max(0, dtIn))
    this.cx = input.cx
    this.cy = input.cy
    latchClass(this, input.cls, dt)
    const k = easeShare(dt, MOMENT_EASE_S)
    this.xx += (input.xx - this.xx) * k
    this.yy += (input.yy - this.yy) * k
    this.xy += (input.xy - this.xy) * k
    this.logR = easeLog(this.logR, radiusOfSpread(input.spread), dt, SIZE_EASE_S)
    this.logMass = easeLog(this.logMass, Math.max(1, input.mass), dt, SIZE_EASE_S)
    this.readFrame(false, dt)
    this.merge += ((this.partner === null ? 0 : 1) - this.merge) * easeShare(dt, MERGE_EASE_S)
  }

  /* The angle eases toward the tensor's, the nearer way round a half turn, and holds still as the members grow round (where their angle is noise). */
  private readFrame(first: boolean, dt = 0): void {
    const f = frameOfMoments(this.xx, this.yy, this.xy)
    const cls = this.cls
    const floor = isDiscForm(cls) ? Q_FLOOR.disc : cls === 'elliptical' ? Q_FLOOR.elliptical : Q_FLOOR.irregular
    this.q = Math.max(floor, Math.min(1, f.q))
    if (first) {
      this.angle = f.angle
      return
    }
    const target = f.angle + Math.PI * Math.round((this.angle - f.angle) / Math.PI)
    const grip = Math.min(1, Math.max(0, (ROUND_HOLD_Q - f.q) / ROUND_HOLD_Q))
    this.angle += (target - this.angle) * easeShare(dt, ANGLE_EASE_S) * grip
  }
}

/* Share of the remaining gap closed in dt for an ease that covers about 95% in easeS. */
export function easeShare(dt: number, easeS: number): number {
  return 1 - Math.exp((-3 * dt) / easeS)
}

/* One step of the size ease in log space: never overshoots and moves monotonically toward the target. */
export function easeLog(logNow: number, target: number, dt: number, easeS: number): number {
  return logNow + (Math.log(Math.max(1e-9, target)) - logNow) * easeShare(dt, easeS)
}

export function radiusOfSpread(spread: number): number {
  return Math.max(1e-6, RADIUS_PER_SPREAD * spread)
}

/* Position angle and axis ratio of a second-moment tensor, as the galaxy card's portrait reads its members. */
export function frameOfMoments(xx: number, yy: number, xy: number): { angle: number; q: number } {
  const half = (xx + yy) / 2
  const spread = Math.sqrt(Math.max(0, ((xx - yy) / 2) ** 2 + xy * xy))
  const major = half + spread
  const minor = Math.max(0, half - spread)
  return { angle: 0.5 * Math.atan2(2 * xy, xx - yy), q: major > 0 ? Math.sqrt(minor / major) : 1 }
}

/* The class changes only after a new one has been seen without a break for CLASS_LATCH_S, then fades in over CLASS_FADE_S. */
export function latchClass(t: FormTrack, observed: FormClass, dt: number): void {
  if (t.fade < 1) {
    t.fade = Math.min(1, t.fade + dt / CLASS_FADE_S)
    if (t.fade >= 1) {
      t.from = null
    }
  }
  if (observed === t.cls) {
    t.pending = null
    t.pendingS = 0
    return
  }
  if (observed !== t.pending) {
    t.pending = observed
    t.pendingS = 0
    return
  }
  t.pendingS += dt
  if (t.pendingS >= CLASS_LATCH_S) {
    t.from = t.cls
    t.cls = observed
    t.fade = 0
    t.pending = null
    t.pendingS = 0
  }
}

export interface PairItem {
  uid: number
  x: number
  y: number
  r: number
  partner: number | null
}

/* Merging pairs among the forms: two forms closer than PAIR_ENTER times the sum of their radii pair up, a pair holds out to PAIR_LEAVE, and each form takes at most one partner (closest first, ties by uid). */
export function pairsOf(items: readonly PairItem[]): Map<number, number> {
  const byUid = new Map<number, PairItem>()
  for (const it of items) {
    byUid.set(it.uid, it)
  }
  const out = new Map<number, number>()
  for (const it of items) {
    if (it.partner === null || out.has(it.uid)) {
      continue
    }
    const other = byUid.get(it.partner)
    if (other !== undefined && other.partner === it.uid && !out.has(other.uid) && Math.hypot(other.x - it.x, other.y - it.y) <= PAIR_LEAVE * (it.r + other.r)) {
      out.set(it.uid, other.uid)
      out.set(other.uid, it.uid)
    }
  }
  const candidates: { a: number; b: number; d: number }[] = []
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]
      const b = items[j]
      const d = Math.hypot(b.x - a.x, b.y - a.y)
      if (d <= PAIR_ENTER * (a.r + b.r)) {
        candidates.push({ a: Math.min(a.uid, b.uid), b: Math.max(a.uid, b.uid), d: d / (a.r + b.r) })
      }
    }
  }
  candidates.sort((p, q) => p.d - q.d || p.a - q.a || p.b - q.b)
  for (const c of candidates) {
    if (!out.has(c.a) && !out.has(c.b)) {
      out.set(c.a, c.b)
      out.set(c.b, c.a)
    }
  }
  return out
}
