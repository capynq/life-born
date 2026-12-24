import type { StarLook, StarPortrait } from './starPortrait'
import type { CardIcon } from './cardIcons'
import type { LadderStepView } from './cardLadder'
import { LifeHostOf } from './lifeHost'
import { besideSwarm, type CardFacts, galaxyFacts, moonFacts, planetFacts, starFacts } from './cardFacts'
import type { CardPlace } from './cardFrame'
import { CardSpot } from './cardSpot'
import { SMALL_ART } from './artUnit'
import { ABSORBED_NAME_TIP, followTip, RENAME_TIP } from './cardText'
import { CardTitle } from './cardTitle'
import type { CityCardView } from './cityRow'
import type { CivTabView } from './civTab'
import type { CardLines, GalaxyCardLines, GalaxyHistory, MoonCardLines, PlanetCardLines } from './describe'
import { element, setText } from './dom'
import type { HandAction, HandBarView } from './handBar'
import { buildCardDom, type CardDom } from './infoCardDom'
import { paintHistory } from './infoCardHistory'
import { paintMetalStrip } from './infoCardMetals'
import type { NameEditOutcome } from './nameEdit'
import type { PlanetStrip, StripSystem } from './planetStrip'
import { PlanetPortrait } from './portrait'
import type { ShareView } from './shareBar'
import type { SwarmCardView } from './swarmRow'
import type { SystemRowView } from './systemRow'
import { refreshElementTip, type TipLayer } from './tooltip'
import type { TrafficView } from './trafficRow'
import type { HomeWorldCard } from './worldBar'
import type { WorldPicture } from './worldFacts'
import { WorldPortraitTip, type NameAtCell } from './worldPortraitTip'
import type { RenameCheck } from '../names/book'
import type { GalaxyModel } from '../render/galaxyPicture'

export interface InfoCardHandlers {
  onFollow(): void
  onFollowEnder(): void
  onBookmark(): void
  onClose(): void
  onSelectPlanet(index: number): void
  onSelectMoon(index: number): void
  onBack(): void
  /* One star of a pair (LB-137). */
  onSelectSun?(sun: 0 | 1): void
  onBackToPlanet(): void
  onFrame(): void
  onToggleClouds(): void
  onRenameStart(): void
  checkName(text: string): RenameCheck
  onRename(text: string): NameEditOutcome
  onRelease(): void
  onPickCiv(civ: number): void
  /* The people's Watch key (LB-124 watch). */
  onWatchCiv?(civ: number): void
  /* The hand (LB-8): a power pressed, Do it or Cancel. */
  onHand?(action: HandAction): void
}

export interface CloseCardView {
  inClose: boolean
  clouds: boolean
}

type Mode = 'star' | 'planet' | 'galaxy' | 'moon'

const NO_FACTS: CardFacts = { word: '', story: [], chips: [], more: [] }

/* The one card of everything you can select (LB-124 card), low on the bottom bar since LB-135. The card phase calls `show…` for the kind of body, then the setters for what belongs to it, and `setPlace` last. */
export class InfoCard {
  private readonly parent: HTMLElement
  private readonly dom: CardDom
  private readonly tips: TipLayer
  private readonly title: CardTitle
  private readonly homeTip: WorldPortraitTip
  private shownHistory: GalaxyHistory | undefined
  private mode: Mode = 'star'
  private compact = false
  private portraitLook: StarLook | null = null
  private portraitTime: number | undefined
  private ended = false
  private facts = NO_FACTS
  private storyKey = ''
  private pathOn = false
  readonly portrait: PlanetPortrait
  readonly starPortrait: StarPortrait
  /* The world a comet falls on, small, for the comet's path. */
  readonly target = new PlanetPortrait(SMALL_ART)
  readonly strip: PlanetStrip
  readonly spot: CardSpot
  /* What the life line of a watched people needs of this card. */
  readonly life: LifeHostOf

  constructor(parent: HTMLElement, handlers: InfoCardHandlers, tips: TipLayer) {
    this.parent = parent
    this.tips = tips
    this.dom = buildCardDom(handlers, tips, () => this.title.begin(), () => this.settle())
    this.title = new CardTitle(this.dom, handlers)
    this.portrait = this.dom.portrait
    this.starPortrait = this.dom.starPortrait
    this.strip = this.dom.strip
    this.homeTip = new WorldPortraitTip(this.portrait, tips)
    this.spot = new CardSpot(parent, this.dom.root, this.dom.more.root)
    this.life = new LifeHostOf(this.dom, () => this.title.naming?.name ?? '')
  }

  setCloseUp(view: CloseCardView): void {
    this.setCompact(view.inClose)
    this.portrait.canvas.hidden = view.inClose || (this.mode !== 'planet' && this.mode !== 'moon')
    this.dom.acts.clouds.hidden = !view.inClose || this.mode === 'moon' || this.portrait.deck
    this.dom.acts.setClouds(view.clouds)
  }

  /* Once the universe has ended the card says so in one tag, and drops what looks ahead: the years a star has left, and Follow. */
  setEnded(ended: boolean): void {
    this.ended = ended
    this.dom.ended.hidden = !ended
  }

  /* The card of a body itself (a star, remnant, hole or rogue planet) drops its picture while that body is grown past Z0; false for any other card puts it back. */
  setSelfClose(inClose: boolean): void {
    this.setCompact(inClose)
    this.dom.acts.clouds.hidden = true
  }

  get renaming(): boolean {
    return this.dom.edit.active
  }

  cancelRename(): void {
    this.title.cancel()
  }

  showEnded(ending: string, by: { name: string } | null = null): void {
    this.attach()
    this.setMode('star')
    this.setSystem(undefined, null)
    this.setFacts({ ...NO_FACTS, word: ending })
    this.setStatus(false, true)
    this.dom.byButton.hidden = by === null
    setText(this.dom.byButton, by === null ? '' : followTip(by.name))
  }

  setStarPortrait(look: StarLook | null, realTime?: number): void {
    this.portraitLook = look
    this.portraitTime = realTime
    this.paintStarPortrait()
  }

  /* A lost world's own globe, without a sun, in the place of its small picture; `warm` for one that lights itself. */
  setAdrift(warm: boolean): void {
    this.portrait.canvas.classList.toggle('is-warm', warm)
    this.setStarPortrait(null)
    this.portrait.canvas.hidden = this.compact
    this.dom.root.classList.add('is-adrift')
  }

  private setCompact(on: boolean): void {
    const changed = on !== this.compact
    this.compact = on
    this.dom.root.classList.toggle('is-compact', on)
    if (changed) {
      this.paintStarPortrait()
    }
  }

  /* A compact card hides the portrait, so nothing is drawn for it; opening the card draws it afresh in the same tick. */
  private paintStarPortrait(): void {
    if (this.portraitLook === null || this.compact) {
      this.starPortrait.canvas.hidden = true
      if (this.compact) {
        this.starPortrait.forget()
      }
      return
    }
    this.starPortrait.show(this.portraitLook, this.portraitTime)
    this.starPortrait.canvas.hidden = false
  }

  /* Last each tick (LB-124 card): the place shown, its people or the one line on peoples for a place without any; the frame picks the open side. */
  setPlace(place: CardPlace | null, civ: CivTabView | null, note?: string, galaxy?: string): void {
    this.say(this.dom.note, note ?? galaxy ?? '')
    this.dom.frame.place(place, civ, this.compact)
    this.settle()
  }

  /* What hangs on the open side and on every part being known: the row of pictures, the panel, the card's arrangement. */
  private settle(): void {
    this.tell()
    const { root, frame, row, more, foot, tale, story, note, metalStrip, low, releaseButton } = this.dom
    const lowPlace = this.mode === 'star' || root.classList.contains('is-narrow') ? foot : tale
    if (low.parentElement !== lowPlace) {
      lowPlace.append(low)
    }
    low.hidden = this.dom.traffic.root.hidden && frame.hand.chips.hidden
    this.dom.path.root.hidden = !this.pathOn || !this.dom.swarm.root.hidden
    const noteHome = !row.root.hidden && (frame.world.laddered || !this.dom.path.root.hidden || !this.dom.swarm.root.hidden) ? foot : tale
    if (note.parentElement !== noteHome) {
      noteHome.append(note, ...(low.parentElement === noteHome ? [low] : []))
    }
    const tab = frame.tabs.current
    const civ = frame.people
    root.classList.toggle('is-civ', tab === 'civ')
    root.classList.toggle('has-face', civ !== null)
    row.settle(civ, tab)
    more.show(tab === 'civ' || more.filled || !releaseButton.hidden, tab === 'civ')
    const bare = [row.root, metalStrip.strip, metalStrip.band, ...(lowPlace === foot ? [low] : [])].every((node) => node.hidden)
    foot.hidden = bare
    root.classList.toggle('no-foot', bare)
    tale.hidden = this.mode !== 'galaxy' && this.mode !== 'planet' && story.childElementCount === 0 && this.dom.path.root.hidden && (note.hidden || noteHome === foot)
  }

  /* Where a star, what a star left, a lost world or a giant's birth disc stands on its way; a swarm takes the place. */
  setPath(steps: readonly LadderStepView[]): void {
    this.pathOn = (this.mode === 'star' || this.mode === 'planet') && steps.length > 0
    this.dom.path.show(steps)
  }

  /* A star's swarm (W5): light captured and who built it, or none. */
  setSwarm(view: SwarmCardView | null): void {
    this.dom.swarm.show(this.mode === 'star' ? view : null)
  }

  /* The craft round a star or a people's seat world (LB-133 step 6): a glyph and count per kind, or none. */
  setTraffic(view: TrafficView | null): void {
    this.dom.traffic.show(this.mode === 'star' || this.mode === 'planet' ? view : null)
  }

  /* The city the surface level shows (LB-133 step 5), on a home world's card, or none. */
  setCity(view: CityCardView | null): void {
    this.dom.city.show(this.mode === 'planet' ? view : null)
  }

  /* The galaxy card's share bar (who holds it), or none. */
  setShare(view: ShareView | null): void {
    this.dom.share.render(this.mode === 'galaxy' ? view : null)
  }

  /* A jump from the rail or J: the card for that place opens on its people. */
  requestCiv(sysId: number, planet: number | null): void {
    this.dom.frame.tabs.requestCiv(sysId, planet)
  }

  /* A planet's pictures, or its world's orbit on a moon's card, or none. */
  setWorld(picture: WorldPicture | null): void {
    this.dom.frame.world.show(this.mode === 'planet' || this.mode === 'moon' ? picture : null, this.mode === 'moon')
  }

  /* A home world's row of views and counts, and the names its portrait gives under the pointer (LB-124 W4); null for any other card. */
  setHome(card: HomeWorldCard | null, nameAt: NameAtCell | null): void {
    const home = this.mode === 'planet' ? card : null
    this.dom.frame.world.showHome(home)
    this.dom.root.classList.toggle('is-home', home !== null)
    this.homeTip.show(home === null ? null : nameAt, home === null ? '' : home.largest.map((c) => c.name).join(', '))
  }

  /* The hand and its mark for a planet the hand can reach, or none. */
  setHand(card: { bar: HandBarView | null; mark: string | null } | null): void {
    const planet = this.mode === 'planet'
    this.dom.frame.setHand(planet ? (card?.bar ?? null) : null, planet ? (card?.mark ?? null) : null)
  }

  setKind(icon: CardIcon | null): void {
    this.dom.frame.setKind(icon)
  }

  setBookmarked(on: boolean): void {
    this.dom.acts.setBookmark(on)
  }

  /* The row of pictures round the place shown, or none. */
  setSystem(system: StripSystem | undefined, row: SystemRowView | null): void {
    if (system === undefined) {
      this.strip.hide()
    } else {
      this.strip.setSystem(system)
    }
    this.dom.row.works.show(system)
    this.dom.row.show(row)
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean, summary?: string): void {
    this.attach()
    this.setMode('star')
    if (lines) {
      this.title.showNaming(lines.title, lines.naming)
      this.setFacts(starFacts(lines, this.ended, summary))
    } else {
      this.cancelRename()
    }
    this.setStatus(following, absorbed)
  }

  showPlanet(lines: PlanetCardLines, following: boolean): void {
    this.attach()
    this.setMode('planet')
    this.title.show(lines.title, lines.naming)
    this.setFacts(planetFacts(lines), lines.impact)
    this.setStatus(following, false)
  }

  showMoon(lines: MoonCardLines, following: boolean): void {
    this.attach()
    this.setMode('moon')
    this.title.show(lines.title, lines.naming)
    this.setFacts(moonFacts(lines))
    this.setStatus(following, false)
  }

  showGalaxy(lines: GalaxyCardLines, following: boolean): void {
    this.attach()
    this.setMode('galaxy')
    this.setSystem(undefined, null)
    this.title.show(lines.title, lines.naming)
    this.setFacts(galaxyFacts(lines))
    this.dom.word.dataset.tip = lines.typeTip ?? this.facts.word
    paintMetalStrip(this.dom.metalStrip, lines.metals, lines.band)
    if (lines.history !== this.shownHistory) {
      this.shownHistory = lines.history
      paintHistory(this.dom, lines.history)
    }
    this.setStatus(following, false)
  }

  /* The galaxy card's portrait, each tick while it shows a galaxy. */
  setGalaxyModel(model: GalaxyModel | null): void {
    this.dom.galaxyPortrait.show(this.mode === 'galaxy' ? model : null)
  }

  hide(): void {
    this.cancelRename()
    this.setSystem(undefined, null)
    this.dom.frame.place(null, null)
    if (this.dom.root.isConnected) {
      this.dom.root.remove()
      this.dom.more.root.remove()
      this.spot.measure()
    }
  }

  private setFacts(facts: CardFacts, alert?: string): void {
    this.facts = facts
    this.say(this.dom.word, facts.word)
    this.say(this.dom.alert, alert ?? '')
    const galaxy = this.mode === 'galaxy'
    this.dom.tallies.show(galaxy ? facts.chips : [])
    this.dom.chips.show(galaxy ? [] : facts.chips)
  }

  /* The story beside the pictures and the rows of the panel, once it is known whether a swarm shows. */
  private tell(): void {
    const { story, more } = this.dom.swarm.root.hidden ? this.facts : besideSwarm(this.facts)
    const key = story.join('\n')
    if (key !== this.storyKey) {
      this.storyKey = key
      this.dom.story.replaceChildren(...story.map((line) => element('div', 'line', line)))
    }
    this.dom.more.setRows(more)
  }

  /* A line of the head: cut when there is no room, so its tip has it whole. */
  private say(node: HTMLElement, text: string): void {
    node.hidden = text === ''
    if (node.textContent !== text) {
      setText(node, text)
      node.dataset.tip = text
      refreshElementTip(this.tips, node)
    }
  }

  private attach(): void {
    if (!this.dom.root.isConnected) {
      this.parent.append(this.dom.root, this.dom.more.root)
      this.spot.measure()
    }
  }

  private setMode(mode: Mode): void {
    this.mode = mode
    this.dom.root.dataset.kind = mode
    const galaxy = mode === 'galaxy'
    this.pathOn = false
    this.dom.root.classList.remove('is-adrift')
    if (mode !== 'planet' && mode !== 'moon') {
      this.dom.frame.world.show(null)
    }
    this.dom.acts.bookmark.hidden = galaxy
    this.dom.acts.clouds.hidden = true
    this.portrait.canvas.hidden = (mode !== 'planet' && mode !== 'moon') || this.compact
    this.portrait.note.allow(mode === 'planet')
    if (!galaxy) {
      this.dom.galaxyPortrait.show(null)
      this.dom.spark.hidden = true
      this.dom.historyBox.hidden = true
      this.dom.metalStrip.strip.hidden = true
      this.dom.metalStrip.band.hidden = true
      this.shownHistory = undefined
    }
  }

  private setStatus(following: boolean, absorbed: boolean): void {
    this.dom.acts.setFollow(following, absorbed || this.ended)
    this.dom.nameButton.disabled = absorbed
    const naming = this.title.naming
    const name = naming === undefined ? '' : naming.tag === '' ? naming.name : `${naming.name} ${naming.tag}`
    this.dom.nameButton.dataset.tip = absorbed ? ABSORBED_NAME_TIP : name === '' ? RENAME_TIP : `${name} · ${RENAME_TIP}`
    this.dom.releaseButton.hidden = absorbed || this.mode !== 'star' || naming?.adopted !== true
    this.dom.byButton.hidden = true
  }
}
