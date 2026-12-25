import { hash } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { Soft } from '../../../base/soft'
import type { Answerer, Force, Target } from '../../../force/force'
import type { Solid } from '../../../station/walk/solid'
import { CABLE, FIRE, STAND } from '../../belt.constants'
import type { Spot } from '../../look/lodeLine'
import type { Grit } from './grit'
import { DARK, HOOK } from '../rock.constants'
import type { Torchlight } from '../flame/torchlight'

interface Hold {
  side: -1 | 1
  x: number
  /* So far a flame has set it: 1 for good. */
  set: number
  heat: number
}

/* Her two hooks in the rock. One of them sits badly: a knock starts it sliding, and a flame sets either for good. */
export class Tethers implements Answerer {
  readonly holds: readonly [Hold, Hold]
  readonly bad: Hold
  state: 'sits' | 'slides' | 'off' = 'sits'
  private readonly free = new Soft(0, HOOK.eager)
  private readonly rests: number
  private due = 0
  private t = 0

  constructor(private readonly ground: Solid, seed: number, set: boolean, private readonly torch: Torchlight, private readonly grit: Grit, private readonly done: () => void) {
    const { hatch } = ground.plan
    const at = (side: -1 | 1): Hold => ({ side, x: hatch.x + side * STAND.hooks, set: 0, heat: 0 })
    this.holds = [at(-1), at(1)]
    this.bad = this.holds[hash(seed, 78) < 0.5 ? 0 : 1]
    this.bad.set = set ? 1 : 0
    this.rests = hatch.y
  }

  /* How far she is tipped while only one holds her. */
  get lean(): number {
    return -this.bad.side * HOOK.tip * this.free.x
  }

  private tip({ x }: Hold): Spot {
    return { x, y: this.ground.roofAt(x) }
  }

  aim(force: Force, x: number, y: number): Target | null {
    if (force !== 'heat') {
      return null
    }
    for (const h of this.holds) {
      const { x: hx, y: hy } = this.tip(h)
      const off = Math.hypot(hx - x, hy - 4 - y)
      if (h.set < 1 && off < HOOK.takes) {
        return this.answer(h, off)
      }
    }
    return null
  }

  answer(h: Hold, off = 0): Target {
    const at = this.tip(h)
    const x = at.x + h.side * 14
    return {
      at: { col: at.x, row: at.y }, off, stand: { col: x, row: this.ground.roofAt(x) },
      near: ({ col, row }) => Math.hypot(col - at.x, row - at.y) < HOOK.near,
      hit: ({ strength }, dt) => this.fuse(h, dt * strength),
      over: () => h.set >= 1,
    }
  }

  private fuse(h: Hold, dt: number): void {
    h.set = Math.min(1, h.set + dt / HOOK.setS)
    h.heat = 1
    this.torch.burn({ x: h.x, y: this.tip(h).y }, true)
    if (h.set >= 1 && h === this.bad) {
      this.state = 'sits'
      this.done()
    }
  }

  /* True when it begins to give way. */
  knock(): boolean {
    if (this.state !== 'sits' || this.bad.set >= 1) {
      return false
    }
    this.state = 'slides'
    return true
  }

  rest(dt: number): void {
    const { bad, ground: { plan: { hatch } }, holds, free } = this
    this.t += dt
    for (const h of holds) {
      h.heat = Math.max(0, h.heat - dt * HOOK.cools)
    }
    if (this.state === 'slides' && this.torch.flame === null) {
      bad.x -= bad.side * HOOK.slides * dt
      for (this.due += dt * HOOK.dust; this.due >= 1; this.due--) {
        this.grit.puff(this.tip(bad), -Math.PI / 2 + bad.side * 0.7, 0.7)
      }
      if (Math.abs(bad.x - hatch.x) < HOOK.least) {
        this.state = 'off'
      }
    }
    free.step(this.state === 'off' ? 1 : 0, dt)
    hatch.y = this.rests - HOOK.lift * free.x
  }

  paint(s: Screen, X: number, Y: number, calm: boolean): void {
    const { hatch } = this.ground.plan
    for (const h of this.holds) {
      const slides = h === this.bad && this.state === 'slides'
      const slack = h === this.bad ? this.free.x : 0
      const { x, y } = this.tip(h)
      if (h === this.bad) {
        this.scratch(s, X, Y, h)
      }
      const [ax, ay] = [X + hatch.x + h.side * 13, Y + hatch.y + 14 - h.side * 13 * Math.sin(this.lean)]
      const shiver = slides && !calm ? Math.sin(this.t * 17) * 0.9 : 0
      this.cable(s, ax, ay, X + x, Y + y - 2, shiver - slack * 9)
      this.hook(s, X + x, Y + y, h, h === this.bad && h.set < 1)
    }
  }

  private cable(s: Screen, ax: number, ay: number, x: number, y: number, bow: number): void {
    const [mx, my] = [(ax + x) / 2 + bow, (ay + y) / 2 - bow * 0.4]
    for (const [q, c, a] of [[0, CABLE.dark, 1], [-1, CABLE.light, 0.35]] as const) {
      s.stroke(ax, ay + q, mx, my + q, c, a)
      s.stroke(mx, my + q, x, y + q, c, a)
    }
  }

  /* Deep in the stone, or only by its tip. */
  private hook(s: Screen, x: number, y: number, h: Hold, shallow: boolean): void {
    const up = shallow ? 5 : 2
    s.disc(x, y - up, 1.4, CABLE.tip)
    s.stroke(x, y - up, x + h.side * (shallow ? 3 : 1), y, CABLE.tip)
    s.ink(x - h.side * 2, y - up - 2, CABLE.tip)
    if (h.heat > 0.02) {
      const c = h.heat > 0.6 ? FIRE.hot : h.heat > 0.25 ? FIRE.warm : FIRE.cool
      const w = 1 + Math.round(3 * h.set)
      s.stroke(x - w, y, x + w, y, c)
      s.stroke(x - w + 1, y - 1, x + w - 1, y - 1, c)
      s.glow(x, y, 12, FIRE.light, 0.6 * h.heat, 4)
    } else if (h.set >= 1) {
      s.stroke(x - 4, y, x + 4, y, DARK.scar)
      s.stroke(x - 3, y - 1, x + 3, y - 1, CABLE.dark)
    }
  }

  private scratch(s: Screen, X: number, Y: number, h: Hold): void {
    const from = this.ground.plan.hatch.x + h.side * STAND.hooks
    for (let x = Math.min(from, h.x); x < Math.max(from, h.x); x++) {
      const y = this.ground.roofAt(x)
      s.ink(X + x, Y + y, DARK.scar)
      s.ink(X + x, Y + y + 1, DARK.scar, 0.6)
    }
  }
}
