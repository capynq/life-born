import { ART_SCALE } from '../../config'
import { bangTiles } from '../../render/bang/bangTiles'
import type { Framebuffer } from '../../render/framebuffer'
import type { MenuStage } from '../../render/menu/menuStage'
import type { HeroStand, TouchScene } from '../../render/touch/touchScene'
import { MOST_DT_S, PIECES_MS, PRESS_KEYS, REFIT_S, WIDEN_MS } from './touch.constants'
import { TouchState } from './touchState'

/* What is to be made, step by step; 'idle' says that nothing more can be done this frame. */
type Pieces = Iterator<'idle' | undefined, unknown>

export interface TouchPorts {
  canvas: HTMLElement
  stage: MenuStage
  scene: TouchScene
  /* What the picture's clock shows as it takes over. */
  time: number
  roll: number
  calm: boolean
  /* The mouse is switched on for Story: a click does what Space does, and he follows the pointer. */
  mouse: boolean
  /* Takes the picture off the page. */
  gone: () => void
}

/* The cut scene before a new Story: the menu's own picture goes on, the pilot floats to the Singularity, and a press has him touch it. Meanwhile the game is made behind it, a piece a frame. */
export class Touch {
  readonly roll: number
  readonly state: TouchState
  private work: { pieces: Pieces; done: () => void; failed: (error: unknown) => void } | null = null
  private made = false
  private banged: (() => void) | null = null
  private last = 0
  private frameId = 0
  private over = false
  /* The size the picture is made for, and seconds since the view took another one. */
  private wide: number
  private high: number
  private waited = 0
  private px = 0
  private py = 0

  constructor(private readonly ports: TouchPorts) {
    this.roll = ports.roll
    this.wide = ports.stage.width
    this.high = ports.stage.height
    this.state = new TouchState(ports.time, ports.roll, ports.calm, () => this.made && bangTiles.whole, ports.mouse)
    window.addEventListener('pointermove', this.point)
    window.addEventListener('pointerdown', this.press)
  }

  /* The menu has let go of the page: the scene goes on by itself. */
  run(): void {
    window.addEventListener('keydown', this.key, true)
    window.addEventListener('resize', this.fit)
    this.last = performance.now()
    this.frameId = requestAnimationFrame(this.frame)
  }

  /* Makes what the game needs, a few pieces after each painted frame. */
  through(pieces: Pieces): Promise<void> {
    return new Promise((done, failed) => {
      this.work = { pieces, done, failed }
    })
  }

  /* All is dark: the Big Bang is asked for now. */
  asked(): Promise<void> {
    return new Promise((resolve) => {
      this.banged = resolve
    })
  }

  /* Where he is, in CSS pixels, for the picture that goes on from here. */
  hero(): HeroStand {
    const { x, y, size, lean } = this.ports.scene.stand
    return { x: x * ART_SCALE, y: y * ART_SCALE, size: size * ART_SCALE, lean }
  }

  end(): void {
    if (this.over) {
      return
    }
    this.over = true
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('pointermove', this.point)
    window.removeEventListener('pointerdown', this.press)
    window.removeEventListener('keydown', this.key, true)
    window.removeEventListener('resize', this.fit)
    this.ports.gone()
  }

  /* One step of the scene; its picture is drawn with `draw`. */
  step(dt: number): void {
    const { stage, scene, canvas } = this.ports
    const { width: w, height: h } = stage
    const { state } = this
    this.keepFit(w, h, dt)
    if (state.pointer !== null) {
      const at = scene.pointAt(w, h, state)
      state.pointer = Math.hypot(this.px - at.x, this.py - at.y) / h
      canvas.style.cursor = state.reaching ? '' : 'pointer'
    }
    if (state.step(dt)) {
      this.banged?.()
    }
  }

  /* The hole is dear to make, so an edge being dragged is waited for. */
  private keepFit(w: number, h: number, dt: number): void {
    const { scene } = this.ports
    if (w === this.wide && h === this.high) {
      this.waited = 0
      scene.widen(w, h, WIDEN_MS.scene)
      return
    }
    this.waited += dt
    if (this.waited >= REFIT_S) {
      scene.fit(w, h)
      this.waited = 0
      this.wide = w
      this.high = h
    }
  }

  readonly draw = (fb: Framebuffer): void => {
    this.ports.scene.draw(fb, this.state)
  }

  private readonly frame = (now: number): void => {
    this.frameId = requestAnimationFrame(this.frame)
    this.step(Math.min(MOST_DT_S, Math.max(0, (now - this.last) / 1000)))
    this.last = now
    this.ports.stage.whole(this.draw)
    this.piece()
  }

  private piece(): void {
    const { work } = this
    if (work === null) {
      if (this.made && !bangTiles.whole) {
        bangTiles.step(WIDEN_MS.scene)
      }
      return
    }
    try {
      const until = performance.now() + PIECES_MS
      while (this.work !== null && performance.now() < until) {
        const next = work.pieces.next()
        if (next.done === true) {
          this.work = null
          this.made = true
          work.done()
        } else if (next.value === 'idle') {
          break
        }
      }
    } catch (error) {
      this.work = null
      work.failed(error)
    }
  }

  private readonly fit = (): void => {
    this.ports.stage.resize(window.innerWidth, window.innerHeight)
    this.waited = 0
  }

  private readonly point = (event: { clientX: number; clientY: number }): void => {
    this.px = event.clientX / ART_SCALE
    this.py = event.clientY / ART_SCALE
    if (this.ports.mouse) {
      this.state.pointer ??= 1
    }
  }

  private readonly press = (event: PointerEvent): void => {
    this.point(event)
    if (this.ports.mouse && event.button === 0) {
      this.state.press()
    } else {
      this.state.wrong()
    }
  }

  private readonly key = (event: KeyboardEvent): void => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    if (PRESS_KEYS.includes(event.key)) {
      event.preventDefault()
      this.state.press()
    } else {
      this.state.wrong()
    }
  }
}
