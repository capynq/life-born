import { ValueNoise3 } from '../../surface/noise'
import { ramp01, unit } from '../relief/groundGrid'
import { FORM, OVAL, SALT } from './living.constants'

/* The cloud of a storm seen from above, turning to the left: how thick it stands at each point of a square round its eye, and how it slopes to the right and up the square (in 127ths). A few are made once, in slices, and every storm is one of them, turned by its age and mirrored below the equator. */
export interface StormForm {
  thick: Uint8Array
  right: Int8Array
  up: Int8Array
}

const { size: N } = FORM

/* Cloud wound up round the eye: the nearer the middle, the farther it has been carried, so patches are drawn out into arms that thin toward their ends, and two of them are the strongest. */
function thickAt(noise: ValueNoise3, x: number, y: number): number {
  const r = Math.hypot(x, y)
  if (r >= 1) {
    return 0
  }
  const angle = Math.atan2(y, x)
  const wound = angle + FORM.winding * (1 - r) * (1 - r)
  const cloud = noise.fbm(r * FORM.lumps * Math.cos(wound) + 5, r * FORM.lumps * Math.sin(wound), 0.5, 3)
  const arm = Math.max(0, Math.cos(angle + FORM.arms * Math.log(r + FORM.soft) + 0.9 * cloud))
  const lone = Math.max(0, -Math.cos(angle + FORM.arms * Math.log(r + FORM.soft) + 0.9 * cloud)) * FORM.second
  const band = Math.max(arm, lone) * (1.08 - 0.72 * r) + 0.95 * cloud - 0.1
  const core = ramp01(FORM.core, FORM.wall, r + 0.16 * cloud) * (0.96 + 0.2 * cloud)
  const t = Math.max(core, band * ramp01(1, 0.8, r))
  return Math.min(1, Math.max(0, t)) * ramp01(FORM.eye * 0.5, FORM.eye * 1.5, r)
}

/* The heart of a giant's oval: a few broken streaks wound round its middle, 0.5 where neither one nor a gap runs. */
function swirlAt(noise: ValueNoise3, x: number, y: number): number {
  const d = Math.hypot(x, y)
  const angle = Math.atan2(y, x)
  const broken = noise.fbm(d * 2.6 * Math.cos(angle), d * 2.6 * Math.sin(angle), 0.5, 2)
  const streak = Math.sin(OVAL.lobes * angle + OVAL.winding * d + 2 * OVAL.broken * broken)
  return Math.min(1, Math.max(0, 0.5 + 0.25 * (streak + broken)))
}

/* The one form that is no storm of its own but the turning heart of every oval. */
export const SWIRL = FORM.kinds

function* build(kind: number, out: StormForm): Generator<void> {
  const noise = new ValueNoise3(SALT.storm + kind)
  const valueAt = kind === SWIRL ? swirlAt : thickAt
  const h = new Float32Array(N * N)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      h[y * N + x] = valueAt(noise, ((x + 0.5) * 2) / N - 1, 1 - ((y + 0.5) * 2) / N)
    }
    if (y % FORM.rowsAStep === 0) {
      yield
    }
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const at = y * N + x
      const across = (h[at + (x < N - 1 ? 1 : 0)] - h[at - (x > 0 ? 1 : 0)]) * 254
      const down = (h[at + (y < N - 1 ? N : 0)] - h[at - (y > 0 ? N : 0)]) * 254
      out.thick[at] = h[at] * 255
      out.right[at] = Math.min(127, Math.max(-127, across))
      out.up[at] = Math.min(127, Math.max(-127, -down))
    }
  }
}

const forms: (StormForm | undefined)[] = []
let making: { kind: number; form: StormForm; steps: Generator<void> } | null = null

export function formOf(seed: number): number {
  return Math.min(FORM.kinds - 1, Math.floor(unit(seed, SALT.storm) * FORM.kinds))
}

/* The form if it is made; else one more step toward it, a frame's worth, or all of it for a picture drawn a single time. */
export function readyForm(kind: number, whole = false): StormForm | null {
  const hit = forms[kind]
  if (hit !== undefined) {
    return hit
  }
  if (making === null || (whole && making.kind !== kind)) {
    const form: StormForm = { thick: new Uint8Array(N * N), right: new Int8Array(N * N), up: new Int8Array(N * N) }
    making = { kind, form, steps: build(kind, form) }
  }
  do {
    if (making.steps.next().done === true) {
      forms[making.kind] = making.form
      making = null
    }
  } while (whole && making !== null)
  return forms[kind] ?? null
}

/* Makes every form there is. */
export function settleForms(): void {
  for (let kind = 0; kind <= SWIRL; kind++) {
    readyForm(kind, true)
  }
}
