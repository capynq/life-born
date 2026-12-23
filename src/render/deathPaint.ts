import { clamp01, smoothstep } from './bangFx'
import { DEATH_SHAPES, PAINTING_SALT } from './death.constants'
import { Traits, type Paint, type Texel } from './deathForms'
import { eyeNebula, hourglassNebula, lobedNebula, ringNebula } from './deathNebulae'
import { EDGE, EDGE_FADE, HUE_FIRE } from './deathPaint.constants'
import type { DeathShape } from './deathShape'
import { crab, fluff, torn } from './deathShells'

const PAINTERS: Record<DeathShape, (t: Traits) => Paint> = { neutron: crab, hole: torn, ia: fluff, ring: ringNebula, lobes: lobedNebula, hourglass: hourglassNebula, eye: eyeNebula }

/* One painting of a kind, by its number: all that sets it apart is worked out here, once before its rows. */
export function brushOf(shape: DeathShape, painting: number): Paint {
  return PAINTERS[shape](new Traits(PAINTING_SALT + DEATH_SHAPES.indexOf(shape), painting))
}

/* One texel of a death's painting: how strong the gas is there and which of the star's colours it takes. The painting spans -1.15 to 1.15 with the shell's edge near 0.9. */
export function paintTexel(out: Texel, paint: Paint, x: number, y: number): void {
  out.value = 0
  out.hue = HUE_FIRE
  const r = Math.hypot(x, y)
  if (r <= EDGE) {
    paint(out, x, y, r)
    out.value = clamp01(out.value * smoothstep(EDGE, EDGE - EDGE_FADE, r))
  }
}
