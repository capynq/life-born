import { CLOTHS, VISOR, type Cloth, type ClothName } from './hero.constants'
import type { Limb } from './heroBody'

/* What a place of him is made of, how bright that is, and whether it is his glass: set by `clothe`, one for all, as it is asked for every cell. */
export const tone = { cloth: CLOTHS.suit as Cloth, bright: 1, glint: 0 }

const VISOR_LONG = Math.hypot(...VISOR.way)
const [VX, VY, VZ] = VISOR.way.map((v) => v / VISOR_LONG)

function wear(name: ClothName, bright = 1): void {
  tone.cloth = CLOTHS[name]
  tone.bright = bright
}

/* `t`: how far along the limb; `u`, `v` and `n`: which way the place faces, seen by himself. */
type Cut = (t: number, u: number, v: number, n: number) => void

function sleeve(t: number, from: number, to: number): void {
  if (t < 0.12) {
    wear('joint', 1.4)
  } else if (t > from && t < to) {
    wear('band')
  }
}

const CUTS: Partial<Record<Limb['part'], Cut>> = {
  helmet: (_, u, v, n) => {
    const ahead = u * VX + v * VY + n * VZ
    const ear = Math.hypot(u - 0.42, v - 0.08)
    if (ahead > VISOR.edge) {
      wear('glass')
      tone.glint = 1
    } else if (ahead > VISOR.rim) {
      wear('joint', 1.1)
    } else if (ear < 0.24) {
      wear(ear < 0.13 ? 'joint' : 'band')
    }
  },
  arm: (t) => sleeve(t, 0.78, 0.96),
  leg: (t) => sleeve(t, 0.72, 0.92),
  chest: (t, u, _, n) => {
    if (t > 0.84 && t < 0.99) {
      wear('joint', 1.3)
    } else if (u < -0.35 && t > 0.12 && t < 0.62 && Math.abs(n - 0.62) < 0.3) {
      wear('joint')
    } else if (Math.abs(u - 0.5) < 0.13 && t < 0.8) {
      wear('band')
    }
  },
  pack: (t) => {
    if ((t > 0.3 && t < 0.4) || (t > 0.75 && t < 0.83)) {
      wear('joint', 0.7)
    }
  },
}

export function clothe(cloth: ClothName, part: Limb['part'], ...at: Parameters<Cut>): void {
  wear(cloth)
  tone.glint = 0
  CUTS[part]?.(...at)
}
