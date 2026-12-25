import { hash32 } from '../../../sim/rng'
import { Starfield } from '../../background'
import { Camera } from '../../camera'
import { CloseHole } from '../../closeHole'
import type { Framebuffer } from '../../framebuffer'
import { FarGas } from './farGas'
import { bakeGas, MenuHole } from './menuHole'
import { drawMenuShip } from './menuShip'
import type { ScenePose } from '../menuTypes'
import { HOLE_AT, MOTES, PILOT_GAS, PILOT_SKY_SEED, SHIP_AT, SHIP_BURN, SHIP_HEADING, SHIP_SWAY } from './pilotScene.constants'

const UNIT = 1 / 4294967296
const TAU = Math.PI * 2

/* The Story card: a pilot in a small mended ship, passing under a hole that fills the sky. */
export class PilotScene {
  private readonly sky = new Starfield(PILOT_SKY_SEED)
  private readonly still = new Camera()
  private readonly lens = new CloseHole()
  private readonly discGas = bakeGas()
  private hole: MenuHole | null = null
  private gas: FarGas | null = null
  private gasFor = 0
  /* How far the specks have run: summed, so that a change of speed never throws them about. */
  private run = 0
  private last = 0

  /* `fall` 0 to 1: the hole draws in to the one point that waits in the middle, and only she is left. */
  draw(fb: Framebuffer, p: ScenePose, fall = 0): void {
    const left = 1 - fall
    const shadow = Math.round(p.h * HOLE_AT.shadow * left)
    if (this.hole?.shadow !== shadow && shadow >= HOLE_AT.least) {
      this.hole = new MenuHole(shadow, this.discGas)
    }
    if (this.gas === null || this.gasFor !== p.w * 4096 + p.h) {
      this.gas = new FarGas(Math.ceil(p.w / 2) + 1, Math.ceil(p.h / 2) + 1, PILOT_GAS)
      this.gasFor = p.w * 4096 + p.h
    }
    this.gas.draw(fb, p.cx, p.cy, left)
    const hx = Math.round(p.cx + p.w * HOLE_AT.x * left)
    const hy = Math.round(p.cy + p.h * HOLE_AT.y * left)
    this.lens.view({ cx: hx, cy: hy, shadowPx: shadow })
    this.sky.draw(fb, this.still, p.time, this.lens)
    if (this.hole !== null && shadow >= HOLE_AT.least) {
      this.hole.draw(fb, hx, hy, p.time, p.wake)
    }
    const dt = Math.max(0, Math.min(0.1, p.time - this.last))
    this.last = p.time
    this.run += dt * (1 + (MOTES.wake - 1) * p.wake)
    const phase = (p.time / SHIP_SWAY.periodS) * TAU
    const x = p.cx + p.w * SHIP_AT.x + (Math.sin(phase) * SHIP_SWAY.x + p.wake * SHIP_SWAY.ahead) * left
    const y = p.cy + p.h * SHIP_AT.y + (Math.sin(phase * 1.6 + 1) * SHIP_SWAY.y - p.wake * SHIP_SWAY.ahead * 0.3) * left
    this.drawMotes(fb, p, left)
    drawMenuShip(fb, {
      x,
      y,
      heading: SHIP_HEADING + Math.sin(phase * 1.6 + 2.4) * SHIP_SWAY.turn * left,
      length: Math.max(SHIP_AT.shortest, Math.min(SHIP_AT.longest, p.h * SHIP_AT.length)),
      light: Math.atan2(hy - y, hx - x),
      burn: SHIP_BURN.rest + (SHIP_BURN.wake - SHIP_BURN.rest) * p.wake,
      time: p.time,
    })
  }

  private drawMotes(fb: Framebuffer, p: ScenePose, left: number): void {
    const [slow, fast] = MOTES.speed
    const c = Math.cos(SHIP_HEADING)
    const s = Math.sin(SHIP_HEADING)
    for (let k = 0; k < MOTES.count * left; k++) {
      const near = hash32(k, 1) * UNIT
      const speed = slow + (fast - slow) * near * near
      const lane = p.h * (0.08 + 0.46 * (hash32(k, 2) * UNIT))
      const at = (hash32(k, 3) * UNIT * p.w * 1.3 - this.run * speed) % (p.w * 1.3)
      const x = p.cx - p.w * 0.65 + (at < 0 ? at + p.w * 1.3 : at)
      const tail = 1 + Math.round(near * near * (2 + 5 * p.wake))
      const ink = MOTES.inks[Math.floor(near * MOTES.inks.length)]
      for (let t = 0; t < tail; t++) {
        fb.set(x + t * c, p.cy + lane + (x - p.cx) * s * 0.5 + t * s, ink)
      }
    }
  }
}
