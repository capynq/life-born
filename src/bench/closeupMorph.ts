import { morphBook } from '../render/morphBook'
import type { CloseInput } from '../render/closeTypes'
import type { SystemSpec } from '../systems'

/* The close-up lab's change controls (LB-125): flip the focused world's wet and air bits, scale its star's light and set its life rung, then watch the change play. Keys W (wet), A (air), L (light: 1, 1.5, 0.35, 0.01, 40), G (life rung 0 / 3 / 6), P (pause). The morph clock runs on the lab's frames. */
const LIGHTS = [1, 1.5, 0.35, 0.01, 40]
const RUNGS = [6, 0, 3]
const LUM_EXPONENT = 3.5

export interface MorphControls {
  wet: boolean | null
  bare: boolean
  light: number
  life: number | null
  paused: boolean
}

export class LabMorph {
  readonly state: MorphControls = { wet: null, bare: false, light: 1, life: null, paused: false }
  private specKey = ''
  private spec: SystemSpec | null = null

  constructor(search: string) {
    const q = new URLSearchParams(search)
    const life = q.get('life')
    this.state.life = life === null ? null : Number(life)
    window.addEventListener('keydown', (event) => this.key(event.key.toLowerCase()))
  }

  tick(nowMs: number): void {
    morphBook.tick(nowMs, this.state.paused)
  }

  key(k: string): void {
    const s = this.state
    if (k === 'w') {
      s.wet = s.wet === null ? false : !s.wet
    } else if (k === 'a') {
      s.bare = !s.bare
    } else if (k === 'l') {
      s.light = LIGHTS[(LIGHTS.indexOf(s.light) + 1) % LIGHTS.length]
    } else if (k === 'g') {
      s.life = RUNGS[(RUNGS.indexOf(s.life ?? 0) + 1) % RUNGS.length]
    } else if (k === 'p') {
      s.paused = !s.paused
    }
  }

  /* The lab's input with the controls applied to the focused world. */
  apply(input: CloseInput): CloseInput {
    const s = this.state
    const key = `${input.planetIndex}|${s.wet}|${s.bare}`
    if (this.spec === null || key !== this.specKey) {
      this.specKey = key
      this.spec = {
        ...input.spec,
        planets: input.spec.planets.map((p, k) => (k !== input.planetIndex ? p : s.bare ? { ...p, wet: s.wet ?? p.wet, bare: true } : { ...p, wet: s.wet ?? p.wet })),
      }
    }
    const life = s.life
    return {
      ...input,
      spec: this.spec,
      mass: input.mass * Math.pow(s.light, 1 / LUM_EXPONENT),
      ...(life === null ? {} : { life: () => life }),
    }
  }
}
