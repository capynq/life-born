import type { KeptSky } from '../../render/menu/keptSky'
import type { Framebuffer } from '../../render/framebuffer'
import { drawKeptShip } from '../../render/menu/keptShip'
import { KeptScene, type LeftView } from '../../render/menu/keptScene'
import type { MenuStage, StagePicture, StageRect } from '../../render/menu/menuStage'
import type { ScenePose } from '../../render/menu/menuTypes'
import { PilotScene } from '../../render/menu/pilot/pilotScene'
import { WebScene } from '../../render/menu/webScene'
import type { GameMode } from '../../save/boot'
import type { SaveRecord } from '../../save/format'
import type { CardSpot, MenuQuestion, MenuSpot } from '../../ui/menu/menu.types'
import { keptAt } from '../../ui/menu/menuSpots'
import { ASIDE, BEGIN, COME_S, GO_ON_S, OTHERS_GONE, STILL_AT_S, TALE_S, WAKE_S } from './menuFilm.constants'

/* What the film needs to know of the desk. */
export interface FilmScript {
  readonly spot: MenuSpot
  readonly question: MenuQuestion | null
  readonly chosenAt: CardSpot | null
}

interface KeptPicture {
  scene: KeptScene
  mode: GameMode
  /* The save it was made from. */
  savedAt: number
  shown: number
}

/* How long the way out of the menu takes. */
const lastsOf = (chosen: CardSpot | null): number => (typeof chosen === 'number' ? GO_ON_S : chosen === 'story' ? TALE_S : BEGIN.lastsS)
const clamp = (x: number): number => Math.max(0, Math.min(1, x))
const ease = (x: number): number => clamp(x) ** 2 * (3 - 2 * clamp(x))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

function drawKept({ scene, mode }: KeptPicture, fb: Framebuffer, pose: ScenePose, aside: number, back: number): void {
  scene.draw(fb, pose, { aside, back })
  if (mode === 'story') {
    drawKeptShip(fb, pose, { aside, back })
  }
}

/* The living pictures of the menu, and how the chosen one becomes the opening. */
export class MenuFilm {
  readonly pilot = new PilotScene()
  private readonly web = new WebScene()
  private readonly kept = new Map<number, KeptPicture>()
  private readonly wakes = new Map<CardSpot, number>()
  /* Draws what the Story card has become, once it was chosen. */
  tale: ((fb: Framebuffer) => void) | null = null
  private left: { at: number; from: StageRect } | null = null
  private time = 0

  constructor(private readonly stage: MenuStage, private readonly places: number) {}

  /* The Story card as it stands now, and what its clock shows. */
  taleFrom(box: StageRect, calm: boolean): { card: Omit<ScenePose, 'time'>; time: number } {
    const { x, y, w, h } = box
    return { card: { cx: x + w / 2, cy: y + h / 2, w, h, wake: calm ? 0 : ease(this.wakes.get('story') ?? 0) }, time: calm ? STILL_AT_S : this.time }
  }

  has(place: number, savedAt: number): boolean {
    return this.kept.get(place)?.savedAt === savedAt
  }

  /* A save another page went on with takes the picture over where it stands. */
  meet(place: number, { mode, savedAt }: Pick<SaveRecord, 'mode' | 'savedAt'>, sky: KeptSky, from: LeftView): void {
    this.kept.set(place, { scene: new KeptScene(sky, from), mode, savedAt, shown: this.kept.get(place)?.shown ?? 0 })
  }

  /* One frame after `dt` seconds. True once the chosen picture is the opening. */
  frame(dt: number, desk: FilmScript, boxOf: (spot: CardSpot) => StageRect, calm: boolean): boolean {
    this.time += dt
    const time = calm ? STILL_AT_S : this.time
    const chosen = desk.chosenAt
    if (chosen !== null && this.left === null) {
      this.left = { at: this.time, from: boxOf(chosen) }
    }
    const goesOn = typeof chosen === 'number'
    const tale = chosen === 'story'
    const at = keptAt(desk.spot)?.place ?? desk.spot
        const done = this.left === null ? 0 : calm ? 1 : clamp((this.time - this.left.at) / lastsOf(chosen))
    const others = 1 - clamp(done / OTHERS_GONE)
    const pictures: StagePicture[] = []
    const add = (spot: CardSpot, draw: StagePicture['draw'], shown = 1): void => {
      const mine = this.left !== null && (goesOn || tale ? chosen === spot : spot === 'explore')
      const wake = this.wake(spot, mine || at === spot, dt, calm)
      pictures.push(mine ? { rect: this.grown(tale ? done * BEGIN.opened : done, goesOn, boxOf(spot), calm), wake, shown: calm && !goesOn ? 0 : shown, draw } : { rect: boxOf(spot), wake, shown: shown * others, draw })
    }
    /* The universe that would go stands behind the question. */
    const going = desk.question === null || this.left !== null ? undefined : this.kept.get(desk.question.place)
    const mode = (spot: GameMode, draw: StagePicture['draw']): void => {
      add(spot, going !== undefined && desk.question?.mode === spot ? (fb, pose) => drawKept(going, fb, pose, 0, 0) : draw)
    }
    const fall = goesOn || tale || calm ? 0 : ease((done - 0.12) / 0.8)
    mode('story', (fb, pose) => (tale && this.tale !== null ? this.tale(fb) : this.pilot.draw(fb, pose)))
    for (let place = 0; place < this.places; place++) {
      const kept = this.kept.get(place)
      if (kept !== undefined) {
        const back = chosen === place && !calm ? ease(done) : 0
        kept.shown = calm ? 1 : clamp(kept.shown + dt / COME_S)
        add(place, (fb, pose) => drawKept(kept, fb, pose, ASIDE * (1 - back), back), kept.shown)
      }
    }
    mode('explore', (fb, pose) => this.web.draw(fb, pose, fall))
    /* The chosen one lies over the rest. */
    pictures.sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h)
    const point = this.left === null || goesOn || tale || calm ? null : 1 - ease((done - BEGIN.point) / (1 - BEGIN.point))
    this.stage.paint(pictures, time, point !== null && point >= 1 ? null : point, calm)
    return done >= 1
  }

  private wake(spot: CardSpot, on: boolean, dt: number, calm: boolean): number {
    const was = this.wakes.get(spot) ?? 0
    const now = calm ? 0 : clamp(was + (on ? dt : -dt) / WAKE_S)
    this.wakes.set(spot, now)
    return ease(now)
  }

  private grown(done: number, goesOn: boolean, box: StageRect, calm: boolean): StageRect {
    if (this.left === null || calm) {
      return box
    }
    const { from } = this.left
    const t = ease(done / (goesOn ? 1 : BEGIN.opened))
    const x = Math.round(mix(from.x, 0, t))
    const y = Math.round(mix(from.y, 0, t))
    return { x, y, w: Math.round(mix(from.x + from.w, this.stage.width, t)) - x, h: Math.round(mix(from.y + from.h, this.stage.height, t)) - y }
  }
}
