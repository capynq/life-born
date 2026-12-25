import type { Command } from '../../engine/commands'
import { STAGE } from '../../systems/civ/config'
import { ruinShown } from '../../systems/world/ruins'
import { AskKeys } from '../../ui/askKeys'
import type { FocusTarget } from '../../ui/feedTypes'
import { civWord } from '../../names/civNames'
import type { PeopleSide } from '../../ui/people/peopleSide'
import type { TipLayer } from '../../ui/tooltip'
import type { FrameData } from '../../worker/protocol'
import { AskDesk } from '../askDesk'
import type { CameraControl } from '../cameraControl'
import type { CivBook } from '../civBook'
import { CivHold } from '../civHold'
import type { CivLayer } from '../civLayer'
import type { CivPeople } from '../civPeople'
import type { CivPresence } from '../civRosterUi'
import type { CivTimeline } from '../civTimeline'
import type { CivWatch } from '../civWatch'
import { DangerPace } from './pace/dangerPace'
import { OwnSelection } from './ownSelection'
import { PeopleBack } from './story/peopleBack'
import { dangerOf } from './view/peopleDanger'
import { PeopleDesk } from './peopleDesk'
import { PeoplePace } from './pace/peoplePace'
import { PeopleSights } from './peopleSights'
import type { SelectionControl } from '../selectionControl'
import { WatchMode, type WatchDeps } from '../watchMode'
import { WorldStory, type WorldStoryPort } from './story/worldStory'

/* The civ page as the people's card needs it. */
export interface PeoplePage {
  readonly layer: CivLayer
  readonly watch: CivWatch
  readonly people: CivPeople
  readonly presence: CivPresence
  readonly timeline: CivTimeline
  readonly held: boolean
}

interface PagePort {
  seed: number
  ui: HTMLElement
  client: { readonly latest: FrameData | null; command(command: Command): void }
  focus(target: FocusTarget): void
  civTab?(sysId: number, planet: number | null): void
  autopilot(): boolean
  covered(): boolean
  pace: { attachHold(hold: () => number | null, about: () => { civ: number } | null): void; sync(): void; dropAtOnce(): void }
}

/* What the people's card and watch mode need from the page beyond the civ page itself, handed over once the camera and selection exist (main.ts). */
export type PeopleWiring = Pick<WatchDeps, 'speed' | 'syncSpeed' | 'camera' | 'now'> & {
  tips: TipLayer
  selector: SelectionControl
  cam: CameraControl
  controls: { onTheirPace(action: () => void): void; onRelease(action: () => void): void }
  /* The card of what is selected (LB-135): the people's card stands over it, and a question waits while a name is typed on it. */
  card: { readonly renaming: boolean; readonly spot: { measure(): void }; readonly peopleSide: PeopleSide }
  world?: WorldStoryPort
  showUi(): void
  lifeWatch: { setMindsAction(action: (host: number, slot: number, where: FocusTarget) => void): void }
}

export interface PeopleParts {
  mode: WatchMode
  hold: CivHold
  desk: PeopleDesk
  back: PeopleBack
  /* A question stands on the card. */
  readonly asking: boolean
  /* What a save stores as the clock pick: never their pace, nor a clock the game slowed. */
  restingSpeed(current: number): number
  toggleWatch(civ?: number): void
  step(): void
  tick(frame: FrameData | null): void
}

/* Builds the people's card with watch mode, the two holds of the clock and the look-back, and joins them to the page (LB-124, LB-128, LB-147). */
export function attachPeople(page: PeoplePage, d: PagePort, w: PeopleWiring): PeopleParts {
  const { layer, presence, timeline, watch } = page
  const { book } = layer
  const { now, speed, syncSpeed, selector, world } = w
  const dropAtOnce = (): void => d.pace.dropAtOnce()
  const hidden = (): boolean => d.ui.classList.contains('ui-hidden')
  const mode = new WatchMode({ seed: d.seed, book, client: d.client, presence, focus: (target) => d.focus(target), civTab: (sysId, planet) => d.civTab?.(sysId, planet), held: () => page.held, speed, syncSpeed, selector, cam: w.cam, camera: w.camera, now, world, slowed: (civ) => danger.slowed(civ), dropAtOnce, ended: (before) => danger.watchedEnded(before) })
  const hold = new CivHold({ seed: d.seed, book, client: d.client, selector, speed, watching: () => mode.active, busy: () => d.autopilot(), now, atWar: (civ) => world?.watch.atWar(civ) === true, dropAtOnce })
  const danger = new DangerPace({ speed, syncSpeed, theirs: (civ) => mode.watched === civ && mode.paceMode === 'theirs', held: () => page.held || hold.info !== null, near: (civ) => { const info = book.civs.get(civ); return info !== undefined && dangerOf(info) === 'near' }, now, dropAtOnce })
  const sights = new PeopleSights(book)
  const asks = new AskDesk({ seed: d.seed, ui: d.ui, watch, peopleOf: (civ, frame) => page.people.of(civ, frame, now()), hueOf: (civ) => presence.hueOf(civ, false), emblemOf: (civ) => presence.emblemOf(civ, false), hidden, showUi: w.showUi, now })
  const flyTo = (civ: number, at: { sys: number } | { civ: number }): void => {
    const frame = d.client.latest
    const target = frame === null ? null : 'sys' in at ? sights.targetOf(at.sys, frame) : presence.targetOf(at.civ, frame)
    if (target !== null) {
      desk.flyTo(civ, target)
    }
  }
  const story = world === undefined ? null : new WorldStory({ seed: d.seed, port: world, parent: d.ui, card: () => desk.card.root, tips: w.tips, born: (civ) => book.civs.get(civ)?.born ?? book.epitaphs.get(civ)?.born ?? Number.NaN, lives: (civ) => book.civs.has(civ), farms: (civ) => timeline.stagesOf(civ).get(STAGE.settled) ?? Number.NaN, turned: (open) => back.looking(open), now, emblem: (civ) => presence.emblemOf(civ, !book.civs.has(civ)) })
  const back = new PeopleBack({ seed: d.seed, book, timeline, ui: d.ui, tips: w.tips, world: story, year: () => book.worldYear, fly: flyTo, opened: (open) => desk.card.setBack(open), now })
  const desk: PeopleDesk = new PeopleDesk({
    ui: d.ui,
    tips: w.tips,
    book,
    timeline,
    side: w.card.peopleSide,
    spot: w.card.spot,
    mode,
    danger,
    pace: new PeoplePace({ speed, syncSpeed, mode, hold, danger }),
    asks,
    sights,
    back,
    own: new OwnSelection(selector, now),
    latest: () => d.client.latest,
    peopleOf: (civ, frame) => page.people.of(civ, frame, now()),
    worldWar: (civ) => world?.watch.atWar(civ) === true,
    ruins: (civ) => ruinsStand(book, world, civ),
    nameOf: (civ) => civWord(d.seed, civ).replace(/^the /i, ''),
    emblemOf: (civ) => presence.emblemOf(civ, false, true),
    mayAsk: (civ, on) => d.client.command({ type: 'civMayAsk', civ, on }),
    pick: (civ) => presence.pick(civ, d.client.latest),
    focus: (target) => d.focus(target),
    clearSelection: () => selector.clear('card-close'),
    overview: () => w.cam.resetView(),
    renaming: () => w.card.renaming,
    now,
  })
  new AskKeys(() => (desk.asked ? (asks.view?.item ?? null) : null), (key, option) => asks.choose(key, option), () => d.covered() || hidden())
  joinPage(page, d, w, { mode, hold, danger, desk })
  return {
    mode,
    hold,
    desk,
    back,
    get asking() {
      return desk.asked
    },
    restingSpeed: (current) => (current > 0 ? (danger.resting ?? mode.restingSpeed(current)) : current),
    toggleWatch: (civ) => {
      danger.handOver(civ ?? desk.civ)
      if (civ === undefined) {
        mode.toggle()
      } else {
        mode.toggleCiv(civ)
      }
      desk.watchTurned()
    },
    step: () => {
      desk.step(d.autopilot())
      mode.step()
    },
    tick: (frame) => {
      sights.observe()
      asks.tick(frame)
      desk.tick(frame)
    },
  }
}

/* Something still stands of the towns of an ended people. */
function ruinsStand(book: CivBook, world: WorldStoryPort | undefined, civ: number): boolean {
  const ended = book.epitaphs.get(civ)?.ended
  return ended !== undefined && ruinShown(ended, book.worldYear) && world?.watch.ruinsOf(civ) !== 0
}

/* The page's own keys and clock, joined to the card's parts. */
function joinPage(page: PeoplePage, d: PagePort, w: PeopleWiring, parts: { mode: WatchMode; hold: CivHold; danger: DangerPace; desk: PeopleDesk }): void {
  const { world, speed } = w
  const { mode, hold, danger, desk } = parts
  if (world !== undefined) {
    page.presence.setWorlds(() => world.watch.rows)
    page.layer.worldWatch = world.watch
  }
  page.presence.setTips(w.tips)
  w.controls.onTheirPace(() => mode.backToTheirPace())
  d.pace.attachHold(() => hold.rate(), () => hold.info)
  speed.attachStepBase(() => hold.info?.rate ?? null)
  w.controls.onRelease(() => {
    danger.refuse(desk.civ)
    hold.release()
    d.pace.sync()
  })
  w.lifeWatch.setMindsAction((host, slot, where) => mode.watchWorld(host, slot, where))
}
