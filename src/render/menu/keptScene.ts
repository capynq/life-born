import type { Framebuffer } from '../framebuffer'
import { GAS_CELL, GasLight } from './gasLight'
import { KEPT_GAS, KEPT_HOME, KEPT_SEEK, KEPT_STAR, KEPT_VIEW } from './keptScene.constants'
import type { KeptSky } from './keptSky'
import type { ScenePose } from './menuTypes'

const TAU = Math.PI * 2

/* Where the player last looked; `zoom` in art pixels a unit. */
export interface LeftView {
  x: number
  y: number
  zoom: number
}

export interface KeptPose {
  /* How far right of the middle the fullest place lies, in shares of the width, to leave room for words. */
  aside: number
  /* 0 the window of the card, 1 the very view the game goes on with. */
  back: number
}

/* The Continue card: the universe one left, every star and every people at its own place, with the window drifting round it. */
export class KeptScene {
  private readonly light = new GasLight()
  private x: number
  private y: number
  private found = false
  private last = 0

  constructor(private readonly sky: KeptSky, private readonly left: LeftView) {
    this.x = left.x
    this.y = left.y
  }

  draw(fb: Framebuffer, p: ScenePose, { aside, back }: KeptPose): void {
    const { gas, stars, starInks, homes } = this.sky
    const plain = this.scaleOf(p)
    if (!this.found) {
      this.seek(p.w / 2 / plain, p.h / 2 / plain)
      this.found = true
    }
    const dt = Math.max(0, Math.min(0.1, p.time - this.last))
    this.last = p.time
    this.x += (dt * (KEPT_VIEW.rest + (KEPT_VIEW.wake - KEPT_VIEW.rest) * p.wake) * p.w) / plain
    const scale = plain * (this.left.zoom / plain) ** back
    /* The way over goes with the width of the view, so the place it ends at only ever comes nearer. */
    const over = Math.abs(plain - this.left.zoom) < plain * 0.01 ? back : (1 / plain - 1 / scale) / (1 / plain - 1 / this.left.zoom)
    const mx = this.x + this.away(this.left.x - this.x) * over - (aside * p.w) / scale
    const my = this.y + this.away(this.left.y - this.y) * over
    const seen = (at: Float32Array, room: number, paint: (x: number, y: number, k: number) => void): void => {
      for (let k = 0; k < at.length; k += 2) {
        const dx = this.away(at[k] - mx) * scale
        const dy = this.away(at[k + 1] - my) * scale
        if (Math.abs(dx) < p.w / 2 + room && Math.abs(dy) < p.h / 2 + room) {
          paint(p.cx + dx, p.cy + dy, k >> 1)
        }
      }
    }
    this.light.begin(fb.width, fb.height)
    const reach = Math.min(KEPT_GAS.widest, this.gasApart(scale) * KEPT_GAS.reach)
    const weight = KEPT_GAS.mean * (reach / KEPT_GAS.reach / GAS_CELL) ** 2
    seen(gas, reach, (x, y) => this.light.cloud(x, y, weight, reach))
    this.light.paint(fb, p, KEPT_GAS)
    const glow = KEPT_STAR.glow + KEPT_STAR.wake * p.wake
    seen(stars, 1, (x, y, k) => {
      fb.set(x, y, starInks[k])
      fb.emit(x, y, starInks[k], glow)
    })
    const lit: number[] = []
    seen(homes, KEPT_HOME.reach, (x, y, k) => {
      for (let n = 0; n < lit.length; n += 2) {
        if (Math.hypot(lit[n] - x, lit[n + 1] - y) < KEPT_HOME.apart) {
          return
        }
      }
      lit.push(x, y)
      spark(fb, Math.floor(x), Math.floor(y), 0.5 + 0.5 * Math.sin((p.time / KEPT_HOME.periodS + k * 0.381966) * TAU))
    })
  }

  private scaleOf(p: ScenePose): number {
    const { period } = this.sky
    if (period <= 0) {
      return p.w / KEPT_VIEW.plain
    }
    return Math.max(p.w / (period * KEPT_VIEW.share), p.h / (period * KEPT_VIEW.tallest))
  }

  /* How far apart the grains of gas would lie, in art pixels, if they lay evenly. */
  private gasApart(scale: number): number {
    const { period, gas } = this.sky
    return ((period <= 0 ? KEPT_VIEW.plain : period) * scale) / Math.sqrt(Math.max(1, gas.length / 2))
  }

  /* The nearest image of a distance in a box that repeats. */
  private away(d: number): number {
    const { period } = this.sky
    return period <= 0 ? d : d - Math.round(d / period) * period
  }

  /* The fullest window, and of two alike the one nearest to where the player last looked. */
  private seek(halfW: number, halfH: number): void {
    const { stars } = this.sky
    const count = stars.length >> 1
    const step = Math.max(1, Math.floor(count / KEPT_SEEK.samples))
    let most = 0
    let nearest = Number.POSITIVE_INFINITY
    let at = { x: this.x, y: this.y }
    for (let s = 0; s < count; s += step) {
      let sx = 0
      let sy = 0
      let n = 0
      for (let k = 0; k < count; k++) {
        const dx = this.away(stars[k * 2] - stars[s * 2])
        const dy = this.away(stars[k * 2 + 1] - stars[s * 2 + 1])
        if (Math.abs(dx) < halfW && Math.abs(dy) < halfH) {
          sx += dx
          sy += dy
          n++
        }
      }
      const far = Math.hypot(this.away(stars[s * 2] - this.x), this.away(stars[s * 2 + 1] - this.y))
      if (n > most || (n === most && far < nearest)) {
        most = n
        nearest = far
        at = { x: stars[s * 2] + sx / n, y: stars[s * 2 + 1] + sy / n }
      }
    }
    this.x = at.x
    this.y = at.y
  }
}

function spark(fb: Framebuffer, x: number, y: number, swell: number): void {
  const reach = Math.round(1 + swell * (KEPT_HOME.reach - 1))
  for (let k = 1; k <= reach; k++) {
    for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) {
      fb.set(x + dx, y + dy, KEPT_HOME.ray)
    }
  }
  fb.set(x, y, KEPT_HOME.core)
  fb.emit(x, y, KEPT_HOME.glow, KEPT_HOME.glowAt * (0.5 + 0.5 * swell))
}
