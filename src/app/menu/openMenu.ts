import { ART_SCALE } from '../../config'
import { bangTiles } from '../../render/bang/bangTiles'
import { Z0 } from '../../render/closeup'
import { keptSkyOf } from '../../render/menu/keptSky'
import { MenuStage, type StageRect } from '../../render/menu/menuStage'
import { TouchScene } from '../../render/touch/touchScene'
import { KEEP_UNIVERSES } from '../../save/db'
import type { KeptState, MenuChoice, MenuOffer } from '../../save/boot'
import { FILE_FAILED, FILE_GIVEN } from '../../ui/menu/menu.constants'
import { MenuDesk } from '../../ui/menu/menuDesk'
import { isMenuKey, keptAt } from '../../ui/menu/menuSpots'
import type { MenuSpot } from '../../ui/menu/menu.types'
import { StartMenuView } from '../../ui/menu/startMenuView'
import { reducedMotion, setMotionSetting } from '../../ui/motion'
import { resumeSpeed } from '../../ui/speed'
import { applyUiScale, loadSettings, mouseControlOf } from '../../ui/settingsModel'
import { browserStorage } from '../../ui/storage'
import { rollKeyFrom } from '../bangStage'
import { Touch } from '../touch/touch'
import { WARM_AT, WIDEN_MS } from '../touch/touch.constants'
import { MenuFilm } from './menuFilm'
import { BAKE_SLICE_MS, LEAVE_MS, REST_FRAME_MS } from './menuFilm.constants'
import { OPEN_MODES } from './modes.constants'

/* The menu while it stands on the page: its elements, pictures and keys. */
export class OpenMenu {
  private readonly desk: MenuDesk
  private readonly view: StartMenuView
  private readonly stage: MenuStage
  private readonly film: MenuFilm
  private last = performance.now()
  private frameId = 0
  private told = false
  private left = false
  /* The scene a new Story begins with, from the moment its card is chosen. */
  touch: Touch | null = null
  private frames = 0
  /* A file is being picked or asked about: the keys belong to that. */
  private asking = false

  constructor(root: HTMLElement, private readonly offer: MenuOffer, private readonly chosen: (choice: MenuChoice) => void, private readonly warm: () => void = () => undefined) {
    const settings = loadSettings(browserStorage())
    setMotionSetting(settings.motion)
    applyUiScale(root, settings.uiScale)
    const { kept, seed } = offer
    this.desk = new MenuDesk(kept, KEEP_UNIVERSES, OPEN_MODES)
    this.view = new StartMenuView(
      root,
      { kept: kept.map(({ entry }) => entry), isOpen: (mode) => this.desk.isOpen(mode) },
      { point: (spot) => this.point(spot), press: (spot) => this.press(spot) },
    )
    this.stage = new MenuStage(this.view.canvas, seed)
    this.film = new MenuFilm(this.stage, kept.length)
    this.fit()
    window.addEventListener('resize', this.fit)
    window.addEventListener('keydown', this.onKey, true)
    window.addEventListener('keyup', this.onKeyUp, true)
    kept.forEach((_, place) => void this.look(place).then(({ kind }) => this.act(() => this.desk.learn(place, kind))))
    if (offer.asks !== null && this.desk.oldest >= 0) {
      this.desk.ask({ kind: 'room', mode: offer.asks, place: this.desk.oldest }, offer.asks)
    }
    this.act(() => undefined)
    this.frameId = requestAnimationFrame(this.onFrame)
  }

  leave(): void {
    if (this.left) {
      return
    }
    this.left = true
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        this.view.leave()
        setTimeout(() => this.close(), LEAVE_MS)
      }),
    )
  }

  private close(): void {
    this.letGo()
    this.view.remove()
  }

  /* The menu no longer runs by itself nor listens. */
  private letGo(): void {
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('resize', this.fit)
    window.removeEventListener('keydown', this.onKey, true)
    window.removeEventListener('keyup', this.onKeyUp, true)
  }

  private act(change: () => void): void {
    change()
    const { spot, question, states, choice } = this.desk
    this.view.show({ spot, question, states, chosen: choice !== null, shut: choice !== null || this.asking })
  }

  /* Reads a kept universe as it is now and shows what only the whole save tells. */
  private async look(place: number): Promise<KeptState> {
    try {
      const state = await this.offer.kept[place].read()
      if ((state.kind === 'ready' || state.kind === 'refused') && !this.film.has(place, state.record.savedAt)) {
        const { record } = state
        const { x, y, zoom, speed } = record.page.view
        const sky = keptSkyOf(record.snapshot)
        const goesAt = resumeSpeed(speed)
        this.film.meet(place, record, sky, { x, y, zoom: Math.min(zoom, Z0) })
        this.view.tell(place, { peoples: sky.homes.length / 2, pace: goesAt === 0 ? 'pause' : goesAt < speed ? 'slower' : null })
      }
      return state
    } catch {
      return { kind: 'unreadable' }
    }
  }

  private point(spot: MenuSpot): void {
    if (!this.asking) {
      this.act(() => this.desk.point(spot))
    }
  }

  private press(spot: MenuSpot): void {
    if (this.asking || this.desk.choice !== null) {
      return
    }
    /* Only the last press counts: a universe still being read does not open after another one. */
    this.desk.wanted = null
    const at = keptAt(spot)
    if (this.desk.question === null && spot === 'file') {
      void this.openFile()
    } else if (this.desk.question === null && at?.tool === 'out') {
      void this.giveFile(at.place)
    } else {
      this.act(() => this.desk.press(spot))
      const { wanted } = this.desk
      if (wanted !== null) {
        void this.look(wanted).then((state) => this.act(() => this.desk.opened(wanted, state)))
      }
    }
  }

  private async openFile(): Promise<void> {
    this.view.say('')
    this.asking = true
    this.act(() => undefined)
    const fault = await this.offer.openFile()
    this.asking = false
    this.view.say(fault ?? '')
    this.act(() => undefined)
  }

  private async giveFile(place: number): Promise<void> {
    this.view.say('')
    const state = await this.look(place)
    this.act(() => this.desk.learn(place, state.kind))
    if (state.kind === 'ready' || state.kind === 'refused') {
      this.view.say(await this.offer.giveFile(state.record).then(() => FILE_GIVEN, () => FILE_FAILED))
    }
  }

  private readonly fit = (): void => {
    this.stage.resize(window.innerWidth, window.innerHeight)
  }

  /* Whole pixels inside the card's frame, so the picture never shows past it. */
  private readonly boxOf = (spot: 'story' | 'explore' | number): StageRect => {
    const box = this.view.boxOf(spot)
    const x = Math.ceil(box.left / ART_SCALE)
    const y = Math.ceil(box.top / ART_SCALE)
    return { x, y, w: Math.floor(box.right / ART_SCALE) - x, h: Math.floor(box.bottom / ART_SCALE) - y }
  }

  private readonly onFrame = (now: number): void => {
    this.frameId = requestAnimationFrame(this.onFrame)
    const passed = now - this.last
    if (this.desk.choice === null && passed < REST_FRAME_MS) {
      return
    }
    this.last = now
    const dt = Math.min(0.1, Math.max(0, passed / 1000))
    if (this.desk.chosenAt === 'story' && this.touch === null) {
      this.touch = this.tale()
    }
    this.touch?.step(dt)
    const over = this.film.frame(dt, this.desk, this.boxOf, reducedMotion())
    if (this.desk.choice === null) {
      this.beforehand()
    }
    if (over && !this.told && this.desk.choice !== null) {
      this.told = true
      if (this.touch !== null) {
        this.letGo()
        this.touch.run()
      }
      this.chosen(this.desk.choice)
    }
  }

  /* What the choice will need, a slice a frame while the menu stands. */
  private beforehand(): void {
    if (this.frames++ === WARM_AT) {
      this.warm()
      return
    }
    const box = this.boxOf('story')
    const { x, y, w, h } = box
    /* Its card may show the universe that would go. */
    this.film.pilot.fit(box)
    if (this.film.pilot.deep.widen(x + w / 2, y + h / 2, this.stage.width, this.stage.height, WIDEN_MS.menu) && !bangTiles.whole) {
      bangTiles.step(BAKE_SLICE_MS)
    }
  }

  /* The Story card's picture is the first of the scene. */
  private tale(): Touch {
    const calm = reducedMotion()
    const { card, time } = this.film.taleFrom(this.boxOf('story'), calm)
    const { stage, view } = this
    const touch = new Touch({ canvas: view.canvas, stage, scene: new TouchScene(this.film.pilot, card, stage), time, roll: rollKeyFrom(location.search), calm, mouse: mouseControlOf(loadSettings(browserStorage())), gone: () => view.remove() })
    this.film.tale = touch.draw
    return touch
  }

  /* No key gets past the menu, so the press that chooses never sets off the Big Bang. */
  private readonly onKey = (event: KeyboardEvent): void => {
    if (this.asking || event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    event.stopImmediatePropagation()
    const chooses = event.key === 'Enter' || event.key === ' '
    if (chooses || isMenuKey(event.key)) {
      event.preventDefault()
    }
    if (isMenuKey(event.key)) {
      const { key } = event
      this.act(() => this.desk.step(key))
    } else if (event.key === 'Escape') {
      this.act(() => this.desk.escape())
    } else if (chooses && !event.repeat) {
      this.press(this.desk.spot)
    }
  }

  /* A browser presses a focused button when Space is let go; the key has already pressed it. */
  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === ' ' && !this.asking) {
      event.preventDefault()
    }
  }
}
