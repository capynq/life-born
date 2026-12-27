import { hash32 } from '../../sim/rng'
import { bangTiles } from '../bang/bangTiles'
import { drawSingularityPoint } from '../bang/singularity'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import type { ScenePose } from '../menu/menuTypes'
import { drawMenuShip } from '../menu/pilot/menuShip'
import { holeAt, PilotScene, shipIn } from '../menu/pilot/pilotScene'
import { BODY } from './hero.constants'
import { HeroPaint, type HeroPose } from './heroPaint'
import { drawSpark, sparkOf } from './spark'
import { drawTouchHint } from './touchHint'
import { ARM, BOB, COMES, FALLS_IN, HERO, LEANS, LEAST_CARD, LINE, PAN, SHINES, SHIP_LIES, TREMBLE } from './touchScene.constants'

const UNIT = 1 / 4294967296

/* What the hand and the clock have made of the scene by now. */
export interface TouchPose {
  /* Seconds since the card was chosen, and those of the picture, which holds its breath at the touch. */
  age: number
  time: number
  /* 0 to 1: how near he is; 1 is the touch. */
  near: number
  /* 0 to 1, one after another: the held breath, the light up his arm, and how far all is drawn in. */
  hush: number
  charge: number
  gather: number
  /* Seconds since all but he is dark. */
  dark: number
  /* 0 to 1: the hint, and with reduced motion how far the scene has come up. */
  hint: number
  /* 1 to 0 after a press of what does nothing; his way since the right one, 0 to 1, below 0 before it; whether the mouse does the same. */
  nudge: number
  reach: number
  mouse: boolean
  calm: boolean
}

/* Where he is, how tall and how he leans, in art pixels: what Story throws back. */
export interface HeroStand {
  x: number
  y: number
  size: number
  lean: number
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v))
const smooth = (a: number, b: number, v: number): number => clamp((v - a) / (b - a)) ** 2 * (3 - 2 * clamp((v - a) / (b - a)))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/* The Story card's own sky goes on over the whole view: the hole comes to the middle with the Singularity in its shadow, and the pilot floats to it out of his ship. Nothing of the card's is made anew. */
export class TouchScene {
  readonly stand: HeroStand = { x: 0, y: 0, size: 0, lean: 0 }
  private readonly hero = new HeroPaint()

  private card: Omit<ScenePose, 'time'>
  private readonly view: { width: number; height: number }

  /* `first`: the window the scene was chosen in, as it stood then in a view so large. */
  constructor(private readonly pilot: PilotScene, private readonly first: Omit<ScenePose, 'time'>, { width, height }: { width: number; height: number }) {
    this.view = { width, height }
    this.card = first
    pilot.fit(first)
  }

  /* The view is another size: all of it is made as large as it would have been there. */
  fit(width: number, height: number): void {
    const { first, view } = this
    const across = width / view.width
    const down = height / view.height
    this.card = { ...first, cx: Math.round(first.cx * across), cy: Math.round(first.cy * down), w: Math.max(LEAST_CARD, Math.round(first.w * across)), h: Math.max(LEAST_CARD, Math.round(first.h * down)) }
    this.pilot.fit(this.card)
  }

  /* Where the point is now. */
  pointAt(w: number, h: number, p: Pick<TouchPose, 'age' | 'calm'>): { x: number; y: number } {
    const from = holeAt(this.card)
    const t = p.calm ? 1 : smooth(PAN.from, PAN.to, p.age)
    return { x: Math.round(mix(from.x, w / 2, t)), y: Math.round(mix(from.y, h / 2, t)) }
  }

  get shadow(): number {
    return this.pilot.deep.shadow
  }

  /* A slice of the gas that the card has not shown; true once there is no more. */
  widen(w: number, h: number, budgetMs: number): boolean {
    return this.pilot.deep.widen(this.card.cx, this.card.cy, w, h, budgetMs)
  }

  draw(fb: Framebuffer, p: TouchPose): void {
    const { card, pilot } = this
    const { width: w, height: h } = fb
    const { x, y } = this.pointAt(w, h, p)
    const pan = p.calm ? 1 : smooth(PAN.from, PAN.to, p.age)
    const wake = mix(card.wake, 1, pan) * (1 - p.hush)
    const size = p.gather <= 0 ? 1 : p.calm ? (p.gather < 0.5 ? 1 : 0) : 1 - smooth(0, FALLS_IN, p.gather)
    pilot.deep.draw(fb, { gasX: card.cx, gasY: card.cy, x, y, time: p.time, wake, gas: 1 - p.hush, size, gather: p.calm ? 0 : p.gather }, true)
    const pose = { ...card, time: p.time, wake: card.wake * (1 - pan) }
    if (pan < 1) {
      pilot.passing.draw(fb, pose, 1 - pan)
    }
    const ship = shipIn(pose, { x, y })
    ship.x = mix(ship.x, w / 2 + SHIP_LIES.x * h, pan)
    ship.y = mix(ship.y, h / 2 + SHIP_LIES.y * h, pan)
    ship.burn *= 1 - pan
    ship.light = Math.atan2(y - ship.y, x - ship.x)
    this.point(fb, p, x, y)
    const comes = p.calm ? 1 : smooth(COMES.from, COMES.to, p.age)
    const dark = smooth(FALLS_IN, 1, p.gather)
    if (comes > 0) {
      const at = this.place(p, x, y, h, ship, comes)
      this.hero.paint(at)
      if (dark < 1) {
        this.line(fb, p, ship)
        drawMenuShip(fb, ship)
      }
      this.hero.lay(fb, p.calm ? smooth(0.2, 1.6, p.age) : 1)
      drawSpark(fb, x, y, p)
    } else {
      drawMenuShip(fb, ship)
    }
    if (p.gather <= 0) {
      drawTouchHint(fb, x, y, this.shadow, p)
    }
  }

  private point(fb: Framebuffer, p: TouchPose, x: number, y: number): void {
    const shake = p.calm || p.gather > 0 ? 0 : smooth(TREMBLE.from, 1, p.near) * TREMBLE.most
    const tick = Math.floor(p.time * TREMBLE.hz)
    const by = (n: number): number => Math.round((hash32(tick, n) * UNIT - 0.5) * 2 * shake)
    drawSingularityPoint(fb, { x: x + by(1), y: y + by(2), t: p.time, hover: mix(LEANS.rest, LEANS.near, smooth(0.1, 0.9, p.near)) + p.charge * 0.5, toX: this.hero.tipX || x + 1, toY: this.hero.tipY || y, gather: p.gather, calm: p.calm }, bangTiles.smooth)
  }

  /* He floats from his far place to where his finger is on the point, all on one soft way. */
  private place(p: TouchPose, x: number, y: number, h: number, ship: { x: number; y: number }, comes: number): HeroPose {
    const { far, near, arm } = HERO
    const t = p.near
    const full = mix(far.size, near.size, t) * h
    const still = p.calm ? 0 : (1 - t * 0.75) * (1 - p.hush)
    const lean = mix(far.lean, near.lean, smooth(0, 1, t)) + Math.sin(p.age * 0.61) * BOB.turn * still
    const [sx, sy] = BODY.shoulder.at
    const c = Math.cos(near.lean)
    const s = Math.sin(near.lean)
    const touchX = x - (arm.x * arm.long + sx * c - sy * s) * near.size * h
    const touchY = y - (arm.y * arm.long + sx * s + sy * c) * near.size * h
    const hx = mix(x + far.x * h, touchX, t) + Math.sin(p.age * 0.8) * BOB.x * still
    const hy = mix(y + far.y * h, touchY, t) + Math.sin(p.age * 1.07 + 1) * BOB.y * still - Math.sin(t * Math.PI) * 0.03 * h
    this.stand.x = mix(ship.x, hx, comes)
    this.stand.y = mix(ship.y, hy, comes)
    this.stand.size = full * mix(COMES.small, 1, comes)
    this.stand.lean = lean + (1 - comes) * 0.7
    const dx = x - this.stand.x
    const dy = y - this.stand.y
    const away = Math.max(1, Math.hypot(dx, dy))
    const dark = smooth(FALLS_IN, 1, p.gather)
    return {
      ...this.stand,
      toX: x, toY: y, lightX: x, lightY: y,
      out: smooth(ARM.from, ARM.to, t) * comes,
      time: p.time,
      wide: 0,
      cold: (mix(SHINES.rest, SHINES.near, t) + SHINES.gather * smooth(0, 0.6, p.gather)) * (1 - dark) + SHINES.spark * sparkOf(p),
      fireX: dx / away, fireY: dy / away,
      fire: p.calm ? 1 - p.gather : 1 - smooth(0, FALLS_IN, p.gather),
      star: mix(mix(1, SHINES.star, t), SHINES.starDark, dark),
      charge: p.charge,
    }
  }

  /* His line hangs back to the ship. */
  private line(fb: Framebuffer, p: TouchPose, ship: { x: number; y: number }): void {
    const { packX, packY } = this.hero
    const long = Math.hypot(ship.x - packX, ship.y - packY)
    const hang = long * (LINE.hangs + LINE.swings * Math.sin(p.time * 0.5))
    const mx = (packX + ship.x) / 2 + hang * 0.7
    const my = (packY + ship.y) / 2 - hang * 0.35
    const steps = Math.min(LINE.steps, Math.ceil(long * 1.3))
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const a = (1 - t) ** 2
      const b = 2 * t * (1 - t)
      const px = Math.round(a * packX + b * mx + t * t * ship.x)
      const py = Math.round(a * packY + b * my + t * t * ship.y)
      if (t < 0.25) {
        fb.set(px, py + 1, C.void)
      }
      fb.set(px, py, LINE.inks[Math.min(LINE.inks.length - 1, Math.floor(t * LINE.inks.length))])
    }
  }
}
