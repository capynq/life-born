import type { Screen } from '../../base/screen'
import type { Answerer, Force, Target } from '../../force/force'
import { Use } from '../../force/use'
import type { Input } from '../../flight/input'
import { strokeOf } from '../../gear/aboard'
import type { Gear } from '../../gear/gear'
import type { Walker } from '../../station/walk/walker'
import type { Spot } from '../look/lodeLine'
import { CORD } from './rock.constants'
import { KEYS } from '../../flight/keys.constants'

/* The cord he hangs on: loose it lies about, and it answers a pull by drawing him home to her. */
export class Cord implements Answerer {
  /* 0 loose, 1 tight. */
  private tight = 0
  private drawn = false
  private readonly winch = new Use(() => undefined)

  constructor(private readonly walker: Walker, private readonly gear: Gear) {}

  /* Where it is fast to her. */
  get tied(): Spot {
    const { dock } = this.walker.on.plan
    return { x: dock.x + 8, y: dock.y + 18 }
  }

  /* He has left the ground. */
  get aloft(): boolean {
    const { mode } = this.walker.body
    return mode === 'air' || mode === 'lost'
  }

  /* Whoever is up in space points at her to be drawn home. */
  aim(force: Force, x: number, y: number): Target | null {
    const { dock } = this.walker.on.plan
    return force === 'pull' && this.aloft && Math.abs(x - dock.x) < CORD.ship.x && Math.abs(y - dock.y) < CORD.ship.y ? this.home() : null
  }

  private home(): Target {
    const { out: x, sole: y } = this.walker.on.plan.dock
    const at = { col: x, row: y }
    return { at, off: 0, stand: at, near: () => true, hit: (blow, dt) => this.draw(dt, blow.strength), over: () => !this.aloft }
  }

  /* Over the ground until he is above the place beside her, then down to it, and slower the nearer it is. */
  private draw(dt: number, strength: number): void {
    const { walker: { body, on: { plan: { dock: { out, sole } } } }, walker } = this
    const dx = out - body.x
    const dy = sole + CORD.under - Math.min(CORD.over, Math.abs(dx) * CORD.arc) - body.y
    const far = Math.hypot(dx, dy) || 1
    const pace = Math.min(CORD.pace, CORD.least + far * CORD.slows)
    const f = 1 - Math.exp(-dt * CORD.pull * strength * this.tight)
    body.vx += ((dx / far) * pace - body.vx) * f
    body.vy += ((dy / far) * pace - body.vy) * f
    body.mode = 'air'
    walker.lostS = 0
    this.drawn = true
  }

  /* Hand over hand, for as long as he holds on: nobody waits to be fetched who can do that. True when it is done. */
  haul(dt: number, input: Input, pointer: Spot): boolean {
    const { winch, walker: { body } } = this
    const key = input.down(KEYS.hand[0]) === 1 || input.down(...KEYS.astern) === 1
    const hers = input.held ? this.aim('pull', pointer.x, pointer.y) : null
    const pull = strokeOf(this.gear, 'belly', 'pull')
    if (winch.target === null && pull !== null && this.aloft && (key || hers !== null)) {
      winch.begin(hers ?? this.home(), pull, { col: body.x, row: body.y }, hers === null ? null : pointer)
    }
    if (winch.target === null) {
      return false
    }
    input.took(KEYS.hand[0])
    winch.step(dt, { ...pointer, held: input.held, key, wx: 0, wy: 0 })
    return winch.target === null
  }

  rest(dt: number): void {
    this.tight += ((this.drawn ? 1 : 0) - this.tight) * (1 - Math.exp(-dt * CORD.eager))
    this.drawn = false
  }

  /* `ground`: where the ground is under a place of the picture; it lies on that. */
  paint(s: Screen, from: Spot, to: Spot, ground: (x: number) => number): void {
    const d = Math.hypot(to.x - from.x, to.y - from.y)
    const sag = Math.min(CORD.most, d * CORD.sags) * (1 - this.tight)
    const at = (f: number): Spot => {
      const x = from.x + (to.x - from.x) * f
      return { x, y: Math.min(ground(x) - 1, from.y + (to.y - from.y) * f + 4 * sag * f * (1 - f)) }
    }
    const parts = Math.max(1, Math.ceil(d / 12))
    for (let k = 0; k < parts; k++) {
      const [a, b] = [at(k / parts), at((k + 1) / parts)]
      s.stroke(a.x, a.y, b.x, b.y, CORD.ink, 0.6 + 0.4 * this.tight)
    }
  }
}
