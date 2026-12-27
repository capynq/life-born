import { DEED_KEYS, KEYS, PLACE_OF, STEERING } from './keys.constants'
import { Pointing } from './point/pointing'

const STEERS: ReadonlySet<string> = new Set(STEERING)

/* What is aimed while its key is down. */
const AIMED = [...KEYS.tool, ...KEYS.look]

/* A hand that lets go sooner than this only tapped, in ms. */
const TAP_MS = 550
/* A click waits so long for a drawn button to take it, in ms. */
const CLICK_MS = 250
/* The buttons that mean something, by their number. */
const BUTTONS: readonly (string | undefined)[] = ['Left', undefined, 'Right']
/* So many are kept for one who asks late. */
const HEARD = 24

/* One press or its end, a button by the name of its side. `tap`: it was let go before a hold could begin. */
export interface Heard {
  code: string
  up: boolean
  tap: boolean
}

/* Keys and mouse as they are now; nothing is decided here. There is one for the page, and the scene that runs reads it. */
export class Input {
  /* The pointer in the cells of what is painted: from near that is a smaller sheet than the picture. */
  mx = 0
  my = 0
  /* The same in the picture itself. */
  px = 0
  py = 0
  private readonly lens = { z: 1, x: 0, y: 0 }
  private readonly pointing: Pointing | undefined = new Pointing()
  seen = false
  /* Steered with the mouse last, and not with the keys. */
  byMouse = false
  /* "Mouse control" in the settings: the buttons go and do only while it is on. */
  private on = false
  /* When the last click came that no drawn button has taken: they answer whatever the setting. */
  private tapped = -Infinity
  held = false
  /* The left button is down, whatever the setting: what his hands work with. Of its own it walks nobody anywhere. */
  grips = false
  private gripped = false
  /* The right button is down. */
  aim = false
  clicked = false
  /* The page lost the hand while the button was down: nobody let it go. */
  lost = false
  /* The hand had moved before the press was given on: it leads, and is no long press on what is under it. */
  strayed = false
  /* Keys that went down since they were last taken. */
  private readonly fresh = new Set<string>()
  private readonly keys = new Set<string>()
  /* All that was pressed and let go since it was last asked, whoever took it. */
  private readonly told: Heard[] = []
  private readonly since = new Map<string, number>()
  /* Keys that count only from their next press on. */
  private readonly stale = new Set<string>()
  private place = ''

  constructor(canvas: HTMLElement, private readonly cell: () => number) {
    addEventListener('mousemove', this.at)
    canvas.addEventListener('mousedown', (e: MouseEvent) => {
      this.at(e)
      if (e.button === 0) {
        this.tapped = performance.now()
        this.grips = this.gripped = true
        this.lost = false
        this.pointing?.presses()
      }
      if (!this.on) {
        /* His hands have it, or nothing does: it is answered in either case. */
        this.tell(e.button === 0 ? BUTTONS[0] : undefined, false)
        return
      }
      if (e.button === 0) {
        this.held = true
        this.strayed = false
        this.clicked = true
      }
      this.tell(BUTTONS[e.button], false)
      this.aim ||= e.button === 2
    })
    addEventListener('mouseup', (e: MouseEvent) => {
      if (e.button === 0) {
        this.held = this.grips = false
      }
      if (this.on) {
        this.tell(BUTTONS[e.button], true)
      }
      this.aim &&= e.button !== 2
    })
    addEventListener('contextmenu', (e) => e.preventDefault())
    addEventListener('keydown', this.press)
    addEventListener('keyup', (e: KeyboardEvent) => {
      this.keys.delete(e.code)
      this.stale.delete(e.code)
      this.tell(e.code, true)
    })
    addEventListener('blur', () => {
      this.keys.clear()
      this.stale.clear()
      this.since.clear()
      this.lose()
      this.gripped = false
      this.aim = false
      this.pointing?.ends()
    })
  }

  get mouse(): boolean {
    return this.on
  }

  set mouse(on: boolean) {
    this.on = this.byMouse = on
    if (!on) {
      this.held = this.aim = this.clicked = false
    }
  }

  /* The pointer leads his tools and his looks, whatever the setting: the mouse was moved of late, or what it aims is still held up. */
  get leads(): boolean {
    const { pointing } = this
    pointing?.aimed(this.held || this.grips || AIMED.some((k) => this.keys.has(k)))
    return pointing?.on === true
  }

  /* How much of the pointer is seen: all of it while it leads or steers. */
  get shows(): number {
    return this.byMouse ? 1 : (this.pointing?.shows ?? 1)
  }

  down(first: string, second = first): number {
    return this.keys.has(first) || this.keys.has(second) ? 1 : 0
  }

  /* Whether this key went down since it was last asked for. */
  took(code: string): boolean {
    return this.fresh.delete(code)
  }

  /* A drawn button takes the click, and then it is nobody else's. */
  tap(): boolean {
    if (!(performance.now() - this.tapped < CLICK_MS)) {
      return false
    }
    this.tapped = -Infinity
    this.clicked = this.grips = this.gripped = false
    return true
  }

  /* Whether the picture was clicked since it was last asked. */
  click(): boolean {
    const was = this.clicked
    this.clicked = false
    return was
  }

  /* So for his hands, whatever the setting. */
  grip(): boolean {
    const was = this.gripped
    this.gripped = false
    return was
  }

  /* What the hand did since this was last asked. */
  heard(): readonly Heard[] {
    return this.told.splice(0)
  }

  /* Nothing pressed for one scene reaches the next. */
  forget(): void {
    this.fresh.clear()
    this.clicked = this.gripped = false
    this.tapped = -Infinity
  }

  /* The step is over, and a press that nothing took in it is gone: it does nothing later. In another `place` than before, a deed's key still held counts from its next press. */
  lapse(place = ''): void {
    this.fresh.clear()
    this.gripped = false
    const at = PLACE_OF[place]
    if (at === undefined || at === this.place) {
      return
    }
    this.place = at
    DEED_KEYS.filter((code) => this.keys.delete(code)).forEach((code) => this.stale.add(code))
  }

  /* What is held now does nothing until it is pressed anew. */
  letGo(): void {
    this.keys.forEach((code) => this.stale.add(code))
    this.keys.clear()
    this.forget()
  }

  /* So with all that is pressed, the buttons too: nobody let them go, and nobody hears of it. */
  drop(): void {
    this.letGo()
    this.lose()
    this.aim = false
    this.told.length = 0
  }

  /* The button is up, and nobody let it go. */
  private lose(): void {
    this.lost ||= this.held || this.grips
    this.held = this.grips = false
  }

  private tell(code: string | undefined, up: boolean): void {
    if (code === undefined) {
      return
    }
    const now = performance.now()
    if (!up) {
      this.since.set(code, now)
    }
    this.told.push({ code, up, tap: up && now - (this.since.get(code) ?? -Infinity) < TAP_MS })
    this.told.splice(0, this.told.length - HEARD)
  }

  private readonly at = (e: MouseEvent): void => {
    const x = e.clientX / this.cell()
    const y = e.clientY / this.cell()
    /* It came up where the page did not hear of it. */
    if (e.buttons === 0) {
      this.lose()
    }
    this.byMouse ||= this.on && Math.abs(x - this.px) + Math.abs(y - this.py) > 1
    this.px = x
    this.py = y
    this.pointing?.to(x, y)
    this.seen = true
    this.aimed()
  }

  /* From now on one looks at a sheet whose cells are `z` cells of the picture wide, with its place (x, y) in the corner. */
  see(z: number, x: number, y: number): void {
    const { lens } = this
    if (lens !== undefined && (z !== lens.z || x !== lens.x || y !== lens.y)) {
      Object.assign(lens, { z, x, y })
      this.aimed()
    }
  }

  /* Rounded, it is the very cell that is seen under the pointer. */
  private aimed(): void {
    const { z, x, y } = this.lens
    const half = (1 - 1 / z) / 2
    this.mx = this.px / z + x - half
    this.my = this.py / z + y - half
  }

  private readonly press = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey) {
      return
    }
    if (e.code === KEYS.hop[0] || e.code.startsWith('Arrow')) {
      e.preventDefault()
    }
    if (!e.repeat) {
      this.fresh.add(e.code)
      this.tell(e.code, false)
      this.stale.delete(e.code)
    }
    if (this.stale.has(e.code)) {
      return
    }
    this.keys.add(e.code)
    this.byMouse &&= !STEERS.has(e.code)
  }
}
