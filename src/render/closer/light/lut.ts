import { MAT_BITS, SHINES } from '../mats.constants'
import type { Field } from '../land/field'
import { NORMALS, NX, NY, NZ, N_ROOF, N_UP } from './normals'
import type { Picture } from './picture'
import type { Sun } from './sun'

/* A lit pixel is one number: its material, whether it lies in a crease, how near a lamp it is (0 to 3), and how the light falls on it (0 a wall in the shade, 1 flat ground in the shade, 2 to 7 lit). One table turns the number into a colour, so a change of light costs one small table and a cloud's shadow is the other half of it. */
export const LIGHT_BITS = 3
export const LAMP_BITS = 2
export const LAMP_AT = LIGHT_BITS
export const CREASE_AT = LIGHT_BITS + LAMP_BITS
export const MAT_AT = CREASE_AT + 1
export const TONES = 1 << (MAT_AT + MAT_BITS)

const LIT_STEPS = 6
const CREASE_DARK = 0.74
const WALL_SKY = 0.8
const CLOUD_BEAM = 0.3
const LAMP_STEP = [0, 0.42, 0.86, 1.4] as const

/* How the light falls on each of the ways a surface can face. */
export function stepsOf(sun: Sun, out: Uint8Array): void {
  for (let n = 0; n < NORMALS; n++) {
    const dot = NX[n] * sun.x + NY[n] * sun.y + NZ[n] * sun.z
    const shade = n === N_UP || n >= N_ROOF ? 1 : 0
    out[n] = dot <= 0.04 ? shade : 2 + Math.min(LIT_STEPS - 1, Math.floor(dot * LIT_STEPS))
  }
}

export type Albedo = Uint8Array

/* The colour of every tone under a light: the clear half first, then the same in a cloud's shadow. */
export function mixTones(albedo: Albedo, sun: Sun, out: Uint32Array): void {
  const mats = albedo.length / 3
  for (let cloud = 0; cloud < 2; cloud++) {
    const beamed = cloud === 1 ? CLOUD_BEAM : 1
    for (let m = 0; m < mats; m++) {
      const r = albedo[m * 3]
      const g = albedo[m * 3 + 1]
      const b = albedo[m * 3 + 2]
      const at = cloud * TONES + (m << MAT_AT)
      const shines = SHINES.has(m)
      for (let k = 0; k < 1 << MAT_AT; k++) {
        if (shines) {
          out[at + k] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0
          continue
        }
        const step = k & 7
        const lamp = LAMP_STEP[(k >> LAMP_AT) & 3] * sun.lamps
        const dark = (k >> CREASE_AT) & 1 ? CREASE_DARK : 1
        const sky = (step === 0 ? WALL_SKY : 1) * dark
        const beam = step < 2 ? 0 : ((step - 1) / LIT_STEPS) * beamed * (dark === 1 ? 1 : 0.86)
        const tone = (v: number, c: number): number => Math.min(255, Math.round(v * (sun.sky[c] * sky + sun.beam[c] * beam + sun.lamp[c] * lamp)))
        out[at + k] = (0xff000000 | (tone(b, 2) << 16) | (tone(g, 1) << 8) | tone(r, 0)) >>> 0
      }
    }
  }
}

/* Lights a picture: which pixels the star reaches, by the field's shade. */
export function lightPicture(f: Field, p: Picture, shade: Int16Array, steps: Uint8Array, lamps: Uint8Array, out: Uint16Array): void {
  const { w } = p
  const last = f.top.length - w
  for (let o = 0; o < p.mat.length; o++) {
    const c = p.cell[o]
    const way = p.way[o]
    let step = steps[way]
    if (step > 1) {
      const wall = way > N_UP && way < N_ROOF
      const under = shade[wall && c < last ? c + w : c]
      /* Small steps in the ground are no walls: they throw no shadow. */
      if (p.high[o] + (f.owner[c] === 0 ? 2 : 1) < under) {
        step = wall ? 0 : 1
      }
    }
    out[o] = (p.mat[o] << MAT_AT) | (p.crease[o] << CREASE_AT) | (lamps[o] << LAMP_AT) | step
  }
}
