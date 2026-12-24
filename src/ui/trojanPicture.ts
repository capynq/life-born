import { C, PALETTE_HEX } from '../render/palette'
import { SWARM_LOOK } from '../render/trojans/trojan.constants'
import { hash32 } from '../sim/rng'
import { TROJANS } from '../systems/trojans.constants'
import { artCanvas } from './artUnit'
import { TROJAN_PICTURE as S } from './rareTile.constants'

const UNIT = 1 / 4294967296
const INKS = [SWARM_LOOK.face, SWARM_LOOK.lit, SWARM_LOOK.face, SWARM_LOOK.lit, SWARM_LOOK.dark] as const

/* The two swarms of a giant's orbit behind a picture of it at the top and its sun below, each where it really is: a sixth of a turn ahead of it and behind it. */
export class TrojanPicture {
  readonly canvas = document.createElement('canvas')
  private seed: number | null = null

  constructor(private readonly art: number) {
    artCanvas(this.canvas, art)
  }

  show(seed: number): void {
    if (seed !== this.seed) {
      this.seed = seed
      this.canvas.oncontextrestored = () => this.paint(seed)
      this.paint(seed)
    }
  }

  private paint(seed: number): void {
    const g = this.canvas.getContext('2d')
    if (g === null) {
      return
    }
    const { art } = this
    const [cx, cy, r] = [art / 2, art * S.sunY, art * S.reach]
    const at = (k: number): number => hash32(seed, k) * UNIT
    const put = (ink: number, angle: number, out: number): void => {
      g.fillStyle = PALETTE_HEX[ink]
      g.fillRect(Math.floor(cx + Math.sin(angle) * out), Math.floor(cy - Math.cos(angle) * out), 1, 1)
    }
    g.clearRect(0, 0, art, art)
    for (let k = 0; k < S.dots; k++) {
      put(C.slate, (k / S.dots) * 2 * Math.PI, r)
    }
    for (let k = 0; k < S.rocks; k++) {
      const side = k % 2 === 0 ? 1 : -1
      const angle = side * (TROJANS.turn + (at(3 * k) + at(3 * k + 1) - 1) * S.along)
      put(INKS[(k >> 1) % INKS.length], angle, r + (at(3 * k + 2) * 2 - 1) * S.across * art)
    }
  }
}
