import type { Shading } from '../closeGlobeShade'
import type { SpriteTable } from '../closeGlobeTable'
import { BAYER4 } from '../dither'
import { RING_SHADE } from '../ring.constants'
import { CLOUD_EDGE, CLOUD_INK, CLOUD_LEAN, CLOUD_LEAST, CLOUD_NIGHT, CLOUD_STEPS, CLOUD_SUN, CLOUD_THICK, CLOUD_THICK_FROM, HEIGHT, LOWEST_SUN, SAFE_HOP, SHADOW_EDGE, SHADOW_FROM_R, SHADOW_STEPS, STEP_DITHER, VEIL_CLOUD, VEIL_ZERO } from './cloud.constants'
import type { SkyLook } from './cloudCut'
import type { CloudVeil } from './cloudVeil'
import type { CloudView } from './cloudView'
import { TAU } from './groundGrid'
import { DUSK_FROM } from './reliefShade.constants'

let sky8 = new Uint8Array(0)

/* How much of the light the ring keeps from a spot. */
function ringDims(s: Shading, u: number, v: number, z: number, lit: number): number {
  const nDotL = s.ringNy * s.ly + s.ringNz * s.lz
  const along = nDotL === 0 ? 0 : -(s.ringNy * v + s.ringNz * z) / nDotL
  if (along <= 0) {
    return 0
  }
  const rho = Math.hypot(u + along * s.lx, v + along * s.ly, z + along * s.lz)
  return rho > s.ringInner && rho < s.ringOuter ? RING_SHADE * s.ringTable[((rho - s.ringInner) * s.ringScale + 0.5) | 0] * lit : 0
}

/* The weather over a globe (LB-134), read before its ground is shaded: a cloud covers the ground, its sunward side bright and its far side grey, thicker cloud whiter; beside it, away from the star, lies its shadow. The clouds slide round the globe while what they need to show stays with the ground. For each entry of the table: nothing, a shadow of so many steps, or from CLOUD_INK up a cloud and its colour. Null while no cloud is made. With `every`, no pixel is spared for what lies about it. */
export function cloudPass(table: SpriteTable, s: Shading, { cut, ramp }: SkyLook, view: CloudView, every = false): Uint8Array | null {
  const { shown, before, share } = view
  if (shown === null) {
    return null
  }
  const { count, sx, sy, u: U, v: V, z: Z, disc, lonTurns, latFrac, invCos } = table
  if (sky8.length < count) {
    sky8 = new Uint8Array(count)
  }
  const out = sky8
  out.fill(0, 0, count)
  const { lx, ly, lz, phY, viewCt: ct, viewSt: st, ambient, ringOn } = s
  const turn = s.cloudTurns
  const forming = share < 1
  const now = view.veil.over(shown, cut, turn)
  const old = forming && before !== null ? view.oldVeil.over(before, cut, turn) : null
  const slid = s.rotTurns + turn - Math.floor(s.rotTurns + turn) + 1
  const phC = s.phX + s.cloudRide
  const lnorth = ly * ct - lz * st
  const ltoward = ly * st + lz * ct
  const shadows = s.R >= SHADOW_FROM_R && ambient === 0
  const glare = ambient > 0 ? ambient : 1
  /* Clear sky lies clear for some pixels more: the fewer the nearer the limb, where a pixel spans more of the globe. Not while two levels mix, as the other one may have a cloud there. */
  const hop = every || forming ? 0 : s.R * SAFE_HOP
  let level: CloudVeil | null = now
  let W = now.width
  let H = W >> 1
  let texels = now.texels
  for (let e = 0; e < count; e++) {
    if (forming) {
      const next = BAYER4[(((sy[e] + phY) & 3) << 2) | ((sx[e] + phC) & 3)] >= share ? old : now
      if (next === null) {
        continue
      }
      if (next !== level) {
        level = next
        W = next.width
        H = W >> 1
        texels = next.texels
      }
    }
    if (disc[e] === 0) {
      continue
    }
    const z = Z[e]
    const latF = latFrac[e]
    const lf = lonTurns[e] + slid
    const row = (latF * H) | 0
    const g = texels[(row < H ? row : H - 1) * W + ((lf * W) & (W - 1))]
    const near = g & 255
    if (near === 0) {
      e += (z * hop) | 0
      continue
    }
    const u = U[e]
    const v = V[e]
    const lit = u * lx + v * ly + z * lz
    const over = near - VEIL_ZERO
    if (near > VEIL_CLOUD) {
      const bayer = BAYER4[(((sy[e] + phY) & 3) << 2) | ((sx[e] + phC) & 3)]
      if (over > (bayer - 0.5) * CLOUD_EDGE) {
        if (lit <= DUSK_FROM) {
          out[e] = CLOUD_INK + CLOUD_NIGHT
          continue
        }
        const ic = invCos[e]
        const le = (u * ltoward - lx * (v * st + z * ct)) * ic
        const ln = (lnorth - (v * ct - z * st) * lit) * ic
        let light = CLOUD_LEAST + CLOUD_SUN * (lit > 0 ? lit : 0) - (((g << 16) >> 24) * le + ((g << 8) >> 24) * ln) * CLOUD_LEAN + (over - CLOUD_THICK_FROM) * CLOUD_THICK
        if (ringOn && lit > 0) {
          light -= ringDims(s, u, v, z, lit)
        }
        const step = (light * glare * CLOUD_STEPS + STEP_DITHER * (1 - bayer)) | 0
        const least = lit > 0 ? 1 : 0
        out[e] = CLOUD_INK + ramp[lit <= 0 && bayer > 1 - lit / DUSK_FROM ? 0 : step < least ? least : step > CLOUD_STEPS ? CLOUD_STEPS : step]
        continue
      }
    }
    if (lit <= 0 || !shadows) {
      continue
    }
    const ic = invCos[e]
    const reach = (HEIGHT / TAU) * ic / (lit > LOWEST_SUN ? lit : LOWEST_SUN)
    const east = (u * ltoward - lx * (v * st + z * ct)) * ic * reach
    const north = (lnorth - (v * ct - z * st) * lit) * reach * 2
    const r = ((latF - north) * H) | 0
    const thick = (texels[(r < 0 ? 0 : r < H ? r : H - 1) * W + (((lf + east) * W) & (W - 1))] & 255) - VEIL_ZERO
    if (thick > 0) {
      out[e] = (thick > SHADOW_EDGE ? 1 : thick / SHADOW_EDGE) * (lit > LOWEST_SUN ? 1 : lit / LOWEST_SUN) * SHADOW_STEPS
    }
  }
  return out
}
