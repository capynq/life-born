import { mix } from '../base/math'
import type { Screen } from '../base/screen'
import { layPlate } from '../station/view/fore'
import { spriteOf } from '../station/view/sprites'
import type { Load } from '../station/loads/carry.constants'
import type { Lens } from '../view/lens'
import { ORE, OWN, STRAY } from './belt.constants'
import type { Great } from './family'
import type { Piece } from './rock/pieces'

interface Hull { x: number; y: number; vx: number; vy: number }

interface Stray {
  g: Great
  is: Piece['is']
  /* From its rock, in steps of space. */
  x: number
  y: number
  vx: number
  vy: number
  turn: number
  /* On its way into her, 0 to 1. */
  comes: number
}

/* Pieces he let go: they hang about their rock, and a ship that comes gently has them. */
export class Strays {
  readonly all: Stray[] = []
  private t = 0

  add(g: Great, p: Omit<Piece, 'lode'>): void {
    this.all.push({ g, is: p.is, x: p.x / OWN, y: p.y / OWN, vx: p.vx / OWN, vy: p.vy / OWN, turn: p.turn, comes: 0 })
  }

  /* `won` is told of each that is in her, `broke` of one she ran into. */
  step(dt: number, s: Hull, won: (load: Load) => void, broke: (x: number, y: number, k: Great) => void): void {
    this.t += dt
    const slow = Math.exp(-dt * STRAY.slows)
    for (const k of [...this.all]) {
      k.vx *= slow
      k.vy *= slow
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.turn += dt * 0.4
      const dx = s.x - k.g.x - k.x
      const dy = s.y - k.g.y - k.y
      if (k.comes > 0) {
        k.comes += dt / STRAY.comesS
        const f = Math.min(1, dt * 9)
        k.x += dx * f
        k.y += dy * f
        if (k.comes >= 1) {
          this.drop(k)
          won(k.is)
        }
      } else if (Math.hypot(dx, dy) < STRAY.reach) {
        if (Math.hypot(s.vx - k.g.vx, s.vy - k.g.vy) < STRAY.gentle) {
          k.comes = 0.01
        } else {
          this.drop(k)
          broke(k.g.x + k.x, k.g.y + k.y, k.g)
        }
      }
    }
  }

  private drop(k: Stray): void {
    this.all.splice(this.all.indexOf(k), 1)
  }

  paint(s: Screen, lens: Lens): void {
    for (const k of this.all) {
      const x = Math.round(lens.x(k.g.x + k.x))
      const y = Math.round(lens.y(k.g.y + k.y))
      const share = k.comes > 0 ? 1 - k.comes : 1
      if (lens.z > OWN * 0.6) {
        layPlate(s, spriteOf(k.is, k.turn), x, y)
      } else {
        const r = mix(1.2, 2.6, Math.min(1, lens.z / 4))
        s.disc(x, y, r, ORE.mid, share)
        s.ink(x - 1, y - 1, ORE.light, share)
      }
      s.glow(x, y, 13, ORE.glow, share * (0.42 + 0.2 * Math.sin(this.t * 1.9 + k.g.hue)), 5)
    }
  }
}
