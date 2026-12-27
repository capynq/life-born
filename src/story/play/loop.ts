import { clamp } from '../base/math'
import { Dissolve } from '../base/dissolve'
import { COSTS_KEPT, CUT_S, STEP } from './play.constants'
import type { Screen } from '../base/screen'
import type { Scene } from './scene'
import type { Stage } from './stage'

/* What is painted over every scene, by what the scene tells of itself. */
export interface Over {
  /* Before the scene steps. */
  first?(dt: number): void
  /* He looks at something that covers the game: it is held meanwhile. */
  readonly holds?: boolean
  step(dt: number, scene: Scene): void
  paint(s: Screen): void
}

/* Story's own frame loop: one scene steps and paints, and nothing of Explore runs. */
export class Loop {
  /* What the last frames cost the page, in ms, the oldest overwritten first. */
  readonly costs = new Float32Array(COSTS_KEPT)
  frames = 0
  private last = 0
  private clock = 0

  private scene: Scene | null = null
  private readonly was = new Dissolve()
  private wants = false
  private left = 0

  constructor(private readonly stage: Stage, private readonly before: (dt: number) => void, private readonly over: Over) {}

  get now(): Scene | null {
    return this.scene
  }

  go(scene: Scene): void {
    this.scene = scene
    scene.fit?.(this.stage.screen)
  }

  /* Where nothing may move: the picture that is there now goes over into the next one. */
  readonly cut = (): void => {
    this.wants = true
  }

  start(): void {
    requestAnimationFrame(this.frame)
  }

  private advance(dt: number): void {
    if (this.stage.fit()) {
      this.scene?.fit?.(this.stage.screen)
    }
    this.left = Math.max(0, this.left - dt)
    this.over.first?.(dt)
    if (this.over.holds === true) {
      return
    }
    this.before(dt)
    const parts = Math.max(1, Math.ceil(dt / STEP.part))
    for (let k = 0; k < parts; k++) {
      this.clock += dt / parts
      this.scene?.step(dt / parts, this.clock)
    }
    if (this.scene !== null) {
      this.over.step(dt, this.scene)
    }
  }

  private show(): void {
    const { screen } = this.stage
    if (this.wants) {
      this.wants = false
      this.was.take(screen)
      this.left = CUT_S
    }
    this.scene?.paint(screen, this.clock)
    this.was.over(screen, clamp(this.left / CUT_S))
    this.over.paint(this.stage.screen)
    this.stage.show()
  }

  private readonly frame = (at: number): void => {
    requestAnimationFrame(this.frame)
    const from = performance.now()
    this.advance(this.last === 0 ? 0.016 : Math.min(STEP.most, Math.max(0.001, (at - this.last) / 1000)))
    this.last = at
    this.show()
    this.costs[this.frames++ % COSTS_KEPT] = performance.now() - from
  }
}
