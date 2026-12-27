import { clamp } from '../../base/math'
import { HARD } from '../../hurt/hurt.constants'
import { inBox } from '../plans/plan'
import type { Walker } from '../walk/walker'
import type { Fault } from './faultPlan'
import type { Faults } from './faults'
import { FALLS, LEAK, LIVES, STING } from './faults.constants'
import { cableAt, driveAt, type Beat } from './rhythm'

/* What a dead station does to him who comes into it: a cable strikes, the weight comes and goes, and in one room there is no air. */
export class Harms {
  /* How long his lamp is still dim from a strike, and how dim it is just now, 0 to 1: it goes down and comes up softly. */
  dimS = 0
  dim = 0
  private stungS = 0
  private puffS = 0
  /* How fast he fell a moment ago; 0 on his feet. */
  private fell = 0

  constructor(private readonly of: Faults) {}

  /* It has just struck him. */
  get stung(): boolean {
    return this.stungS > 0
  }

  step(dt: number, w: Walker): void {
    this.dimS = Math.max(0, this.dimS - dt)
    const slow = this.of.at.calm ? STING.calm : 1
    this.dim = clamp(this.dim + (this.dimS > STING.eases ? dt / STING.falls : -dt / STING.eases) / slow)
    this.stungS = Math.max(0, this.stungS - dt)
    this.weighs()
    this.stings(w)
    this.falls(w)
    this.breathes(dt, w)
  }

  /* The room whose drive starves is without weight, and has it for a moment. */
  private weighs(): void {
    const k = this.of.broken.faults.find((q) => q.is === 'weight')
    const [part] = this.of.parts
    if (k === undefined || part === undefined) {
      return
    }
    part.now = !this.of.mended(k) ? driveAt(this.of.t).now : (this.of.livesIn(k.room)?.forS ?? 0) >= LIVES.fullS ? 'full' : 'none'
  }

  /* What a torn cable does just now, or null without one. */
  get beat(): { at: Fault; now: Beat } | null {
    const at = this.of.broken.faults.find((k) => k.is === 'cable')
    return at === undefined || this.of.mended(at) ? null : { at, now: cableAt(this.of.t) }
  }

  private stings(w: Walker): void {
    const { beat, of: { torch } } = this
    if (beat === null || beat.now.is !== 'spits' || this.stungS > 0) {
      return
    }
    const { x, y } = w.middle
    /* From outside it goes along his flame, if that is what touches it. */
    const { box } = beat.at
    if (!inBox(box, x, y) && (torch.flame === null || !inBox(box, torch.flame.x, torch.flame.y))) {
      return
    }
    const side = Math.sign(x - beat.at.at.x) || 1
    w.stop()
    Object.assign(w.body, { mode: 'air', vx: side * STING.vx, vy: -STING.vy, edge: NaN, bare: false })
    torch.flame = null
    this.stungS = STING.again
    this.dimS = STING.dimS
    this.of.motes.sparks({ x, y }, 16, 50)
    this.of.at.airs?.(STING.air)
    this.of.at.hurts?.struck('cable', HARD.cable)
  }

  /* The weight came while he was high up. */
  private falls({ body, middle, on }: Walker): void {
    if (body.mode === 'air' && on.weightAt(middle.x, middle.y) === 'full') {
      this.fell = body.vy
      return
    }
    if (body.mode === 'stand' && this.fell > FALLS.hard) {
      this.of.motes.dust({ x0: body.x - 8, y0: body.y - 4, x1: body.x + 8, y1: body.y }, 14)
      this.of.at.airs?.(FALLS.air)
      this.of.at.hurts?.struck('fall', HARD.tumble)
    }
    this.fell = 0
  }

  /* Where he is there is no air: the crack it went through, or null. */
  airless({ middle: { x, y } }: Walker): Fault | null {
    return this.of.broken.faults.find((k) => k.is === 'air' && !this.of.mended(k) && inBox(k.box, x, y)) ?? null
  }

  /* How much faster his own goes. */
  get breath(): number {
    return this.of.walker !== null && this.airless(this.of.walker) !== null ? LEAK.breath : 1
  }

  private breathes(dt: number, w: Walker): void {
    const crack = this.airless(w)
    this.puffS += dt
    if (crack !== null && this.puffS > LEAK.puffS) {
      this.puffS = 0
      this.of.motes.breath({ x: w.middle.x + (w.left ? -5 : 5), y: w.middle.y - 5 }, crack.at)
    }
  }
}
