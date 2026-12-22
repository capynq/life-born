import type { StarLook, StarPortrait } from './starPortrait'
import { type CardLines, type GalaxyCardLines, type GalaxyHistory, type MoonCardLines, type PlanetCardLines } from './describe'
import { element, setText } from './dom'
import type { NameEditOutcome } from './nameEdit'
import { CardTitle } from './cardTitle'
import type { PlanetPortrait } from './portrait'
import type { PlanetStrip, StripSystem } from './planetStrip'
import type { TipLayer } from './tooltip'
import type { RenameCheck } from '../names/book'
import { ABSORBED_NAME_TIP, buildCardDom, GALAXY_TYPE_ROW, PLANET_OPTIONAL_ROWS, RENAME_TIP, SAVE_TIP, UNSAVE_TIP, type CardDom } from './infoCardDom'
import { paintHistory } from './infoCardHistory'
import { paintMetalStrip } from './infoCardMetals'
import { CardMore } from './cardMore'
import { CardSteady } from './cardSteady'
import type { CardIcon } from './cardIcons'
import type { CardPlace } from './cardFrame'
import type { CardTab } from './cardTabs'
import type { CivTabView } from './civTab'
import type { WorldPicture } from './worldFacts'
import type { HandAction, HandBarView } from './handBar'
import type { ShareView } from './shareBar'
import type { GalaxyLook } from './galaxyPortrait'
import type { HomeWorldCard } from './worldBar'
import { WorldPortraitTip, type NameAtCell } from './worldPortraitTip'
import { SwarmRow, type SwarmCardView } from './swarmRow'
import { TrafficRow, type TrafficView } from './trafficRow'
import { CityRow, type CityCardView } from './cityRow'

export { PORTRAIT_TIP, RELEASE_TIP, RENAME_TIP } from './infoCardDom'

export interface InfoCardHandlers {
  onFollow(): void
  onFollowEnder(): void
  onBookmark(): void
  onClose(): void
  onSelectPlanet(index: number): void
  onSelectMoon(index: number): void
  onBack(): void
  onBackToPlanet(): void
  onFrame(): void
  onToggleClouds(): void
  onRenameStart(): void
  checkName(text: string): RenameCheck
  onRename(text: string): NameEditOutcome
  onRelease(): void
  onPickCiv(civ: number): void
  onPickAsk(key: string): void
  /* The Civilisation tab's Watch button (LB-124 watch). */
  onWatchCiv?(civ: number): void
  /* The World tab's hand row (LB-8): a power pressed, Do it or Cancel. */
  onHand?(action: HandAction): void
}

export interface CloseCardView {
  inClose: boolean
  clouds: boolean
}

type Mode = 'star' | 'planet' | 'galaxy' | 'moon'

function setOptionalLine(node: HTMLDivElement, text: string | undefined): void {
  node.hidden = text === undefined
  setText(node, text ?? '')
}

export class InfoCard {
  private readonly parent: HTMLElement
  private readonly handlers: InfoCardHandlers
  private readonly dom: CardDom
  private readonly title: CardTitle
  private shownHistory: GalaxyHistory | undefined
  private moonListKey = ''
  private backTarget: 'star' | 'planet' = 'star'
  private closeKey = ''
  private mode: Mode = 'star'
  private compact = false
  private portraitLook: StarLook | null = null
  private portraitTime: number | undefined
  private ended = false
  private tab: CardTab = 'main'
  private hasMore = false
  readonly portrait: PlanetPortrait
  readonly starPortrait: StarPortrait
  readonly strip: PlanetStrip
  private readonly more: CardMore
  private readonly steady: CardSteady
  private readonly homeTip: WorldPortraitTip
  private readonly swarm: SwarmRow
  private readonly traffic: TrafficRow
  private readonly city: CityRow

  constructor(parent: HTMLElement, handlers: InfoCardHandlers, tips: TipLayer) {
    this.parent = parent
    this.handlers = handlers
    this.dom = buildCardDom(handlers, tips, () => this.title.begin(), () => this.backTarget, (tab) => {
      this.tab = tab
      this.showMore(this.hasMore)
    })
    this.title = new CardTitle(this.dom, handlers)
    this.more = new CardMore(this.dom.moreToggle, this.dom.moreBox)
    this.portrait = this.dom.portrait
    const [impact, life] = PLANET_OPTIONAL_ROWS.map((k) => this.dom.planetRows[k])
    this.steady = new CardSteady(this.dom.root, [impact, life, this.dom.frame.hand.root], [impact])
    this.dom.frame.hand.steady = this.steady
    this.starPortrait = this.dom.starPortrait
    this.strip = this.dom.strip
    this.homeTip = new WorldPortraitTip(this.portrait, tips)
    this.swarm = new SwarmRow(tips)
    this.dom.civ.before(this.swarm.root)
    this.traffic = new TrafficRow(tips)
    this.swarm.root.after(this.traffic.root)
    this.city = new CityRow(tips)
    this.dom.subtitle.after(this.city.root)
  }

  setCloseUp(view: CloseCardView): void {
    this.setCompact(view.inClose)
    this.portrait.canvas.hidden = view.inClose || (this.mode !== 'planet' && this.mode !== 'moon')
    this.dom.cloudsButton.hidden = !view.inClose || this.mode === 'moon' || this.portrait.deck
    this.dom.closeRow.hidden = !view.inClose || this.mode === 'moon'
    const key = `${view.inClose}|${view.clouds}`
    if (key === this.closeKey) {
      return
    }
    this.closeKey = key
    setText(this.dom.cloudsButton, view.clouds ? 'Clouds · on' : 'Clouds · off')
    this.dom.cloudsButton.setAttribute('aria-pressed', String(view.clouds))
  }

  /* Once the universe has ended the card says so in one tag, and drops what looks ahead: the years a star has left, and Follow. */
  setEnded(ended: boolean): void {
    this.ended = ended
    this.dom.ended.hidden = !ended
  }

  /* The card of a body itself (a star, remnant, hole or rogue planet) turns compact while that body is grown past Z0; false for any other card puts it back to its full size. */
  setSelfClose(inClose: boolean): void {
    this.setCompact(inClose)
    this.dom.closeRow.hidden = true
  }

  get renaming(): boolean {
    return this.dom.edit.active
  }

  cancelRename(): void {
    this.title.cancel()
  }

  showEnded(ending: string, by: { name: string } | null = null): void {
    this.attach()
    this.setMode('star', 'star')
    for (const node of this.dom.starRows) {
      node.hidden = true
    }
    this.dom.spin.hidden = true
    for (const node of this.dom.noteRows) {
      node.hidden = true
    }
    this.hideStrip()
    this.dom.moonList.hidden = true
    this.showMore(false)
    this.setStatus(false, true)
    this.dom.status.hidden = false
    setText(this.dom.status, ending)
    this.dom.byButton.hidden = by === null
    setText(this.dom.byButton, by === null ? '' : `Follow ${by.name}`)
  }

  setStarPortrait(look: StarLook | null, realTime?: number): void {
    this.portraitLook = look
    this.portraitTime = realTime
    this.paintStarPortrait()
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

  /* Last each tick (LB-124 card): the place shown, its Civilisation tab or the one civ line for a place without one, and a galaxy's civ line; the frame picks the open tab. */
  setPlace(place: CardPlace | null, civ: CivTabView | null, note?: string, galaxy?: string): void {
    setOptionalLine(this.dom.civ, note)
    setOptionalLine(this.dom.galaxyCiv, galaxy)
    this.tab = this.dom.frame.place(place, civ)
    this.showMore(this.hasMore)
  }

  /* A star's swarm row (W5): light captured and who built it, or none. */
  setSwarm(view: SwarmCardView | null): void {
    this.swarm.show(this.mode === 'star' ? view : null)
  }

  /* The Traffic row of a star or a people's seat world (LB-133 step 6): a glyph and count per kind of craft, or none. */
  setTraffic(view: TrafficView | null): void {
    this.traffic.show(this.mode === 'star' || this.mode === 'planet' ? view : null)
  }

  /* The city the surface level shows (LB-133 step 5), on a home world's card, or none. */
  setCity(view: CityCardView | null): void {
    this.city.show(this.mode === 'planet' ? view : null)
  }

  /* The galaxy card's share bar (who holds it), or none. */
  setShare(view: ShareView | null): void {
    this.dom.share.render(this.mode === 'galaxy' ? view : null)
  }

  /* A jump from the rail or J: the card for that place opens on Civilisation. */
  requestCiv(sysId: number, planet: number | null): void {
    this.dom.frame.tabs.requestCiv(sysId, planet)
  }

  /* The World tab's pictures for a planet, or none. */
  setWorld(picture: WorldPicture | null): void {
    this.dom.frame.world.show(this.mode === 'planet' ? picture : null)
  }

  /* A home world's row of views and counts, and the names its portrait gives under the pointer (LB-124 W4); null for any other card. */
  setHome(card: HomeWorldCard | null, nameAt: NameAtCell | null): void {
    const home = this.mode === 'planet' ? card : null
    this.dom.frame.world.showHome(home)
    this.homeTip.show(home === null ? null : nameAt, home === null ? '' : home.largest.map((c) => c.name).join(', '))
  }

  /* The hand row and mark for a planet the hand can reach, or none. */
  setHand(card: { bar: HandBarView | null; mark: string | null } | null): void {
    const planet = this.mode === 'planet'
    this.steady.sync(planet && card?.bar?.preview?.busy === true)
    this.dom.frame.setHand(planet ? (card?.bar ?? null) : null, planet ? (card?.mark ?? null) : null)
  }

  setKind(icon: CardIcon | null): void {
    this.dom.frame.setKind(icon)
  }

  private showMore(hasMore: boolean): void {
    this.hasMore = hasMore
    this.more.show(hasMore && this.tab === 'main')
  }

  setBookmarked(on: boolean): void {
    this.dom.bookmark.setAttribute('aria-pressed', String(on))
    this.dom.bookmark.classList.toggle('is-on', on)
    this.dom.bookmark.dataset.tip = on ? UNSAVE_TIP : SAVE_TIP
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean, summary?: string, system?: StripSystem): void {
    this.attach()
    this.setMode('star', 'star')
    if (lines) {
      this.title.showNaming(lines.title, lines.naming)
      setOptionalLine(this.dom.kind, lines.kind)
      setOptionalLine(this.dom.mass, lines.mass)
      setText(this.dom.age, lines.age)
      setOptionalLine(this.dom.stage, lines.stage)
      setOptionalLine(this.dom.life, this.ended ? undefined : lines.life)
      setOptionalLine(this.dom.feed, lines.feed)
      setOptionalLine(this.dom.pair, lines.pair)
      setOptionalLine(this.dom.remnant, lines.remnant)
      setOptionalLine(this.dom.metals, lines.metals)
      this.dom.metals.dataset.tip = lines.metalsTip ?? ''
      setOptionalLine(this.dom.barren, lines.barren)
      setOptionalLine(this.dom.spin, lines.spin)
      this.showNotes(lines.notes ?? [])
    } else {
      this.cancelRename()
    }
    setOptionalLine(this.dom.summary, summary)
    this.setSiblings(system)
    this.showMore(lines !== null)
    this.setStatus(following, absorbed)
  }

  showPlanet(lines: PlanetCardLines, following: boolean, backLabel: string, moons: readonly string[], system?: StripSystem): void {
    this.attach()
    this.setMode('planet', 'star')
    this.title.show(lines.title, lines.naming)
    setText(this.dom.backLink, `↑ ${backLabel}`)
    const values = [lines.cls, lines.zone, lines.mass, lines.radius, lines.orbit, lines.year, lines.temp, lines.moons, lines.host, lines.impact ?? '', lines.life ?? '', lines.lifeStep ?? '', lines.lifeSpan ?? '']
    this.dom.planetRows.forEach((node, k) => {
      setText(node, values[k])
    })
    for (const k of PLANET_OPTIONAL_ROWS) {
      this.dom.planetRows[k].hidden = values[k] === ''
    }
    this.setSiblings(system)
    this.setMoonList(moons)
    this.showMore(true)
    this.setStatus(following, false)
  }

  showMoon(lines: MoonCardLines, following: boolean, parentLabel: string, system?: StripSystem): void {
    this.attach()
    this.setMode('moon', 'planet')
    this.title.show(lines.title, lines.naming)
    setText(this.dom.backLink, `↑ ${parentLabel}`)
    const values = [lines.type, lines.parent, lines.size, lines.period]
    this.dom.moonRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setSiblings(system)
    this.showMore(true)
    this.setStatus(following, false)
  }

  showGalaxy(lines: GalaxyCardLines, following: boolean): void {
    this.attach()
    this.hideStrip()
    this.setMode('galaxy', 'star')
    this.title.show(lines.title, lines.naming)
    const values = [lines.habitable, lines.type, lines.members, lines.halo, lines.mass, lines.dark, lines.hole, lines.planets, lines.age, lines.stars, lines.ice, lines.minds]
    this.dom.galaxyRows.forEach((node, k) => {
      setOptionalLine(node, values[k])
    })
    this.dom.galaxyRows[GALAXY_TYPE_ROW].dataset.tip = lines.typeTip ?? ''
    paintMetalStrip(this.dom.metalStrip, lines.metals, lines.band)
    this.showHistory(lines.history)
    this.showMore(true)
    this.setStatus(following, false)
  }


  /* The galaxy card's portrait, each tick while it shows a galaxy (it redraws only on a new key). */
  setGalaxyLook(look: GalaxyLook | null): void {
    this.dom.galaxyPortrait.show(this.mode === 'galaxy' ? look : null)
  }

  private showHistory(history: GalaxyHistory | undefined): void {
    if (history === this.shownHistory) {
      return
    }
    this.shownHistory = history
    paintHistory(this.dom, history)
  }

  hide(): void {
    this.cancelRename()
    this.hideStrip()
    this.dom.frame.place(null, null)
    this.dom.root.remove()
  }

  private showNotes(notes: readonly string[]): void {
    this.dom.noteRows.forEach((row, k) => {
      setOptionalLine(row, notes[k])
    })
  }

  private attach(): void {
    if (!this.dom.root.isConnected) {
      this.parent.append(this.dom.root)
    }
  }

  private setMode(mode: Mode, back: 'star' | 'planet'): void {
    this.backTarget = back
    this.mode = mode
    if (mode !== 'planet') {
      this.dom.frame.world.show(null)
    }
    this.dom.bookmark.hidden = mode === 'galaxy'
    this.portrait.canvas.hidden = (mode !== 'planet' && mode !== 'moon') || this.compact
    this.portrait.note.allow(mode === 'planet')
    this.dom.closeRow.hidden = true
    this.dom.backLink.hidden = mode !== 'planet' && mode !== 'moon'
    for (const node of this.dom.starRows) {
      node.hidden = mode !== 'star'
    }
    this.dom.spin.hidden = mode !== 'star'
    for (const node of this.dom.planetRows) {
      node.hidden = mode !== 'planet'
    }
    this.dom.moonList.hidden = mode !== 'planet' || this.dom.moonList.childElementCount === 0
    for (const node of this.dom.galaxyRows) {
      node.hidden = mode !== 'galaxy'
    }
    this.dom.historyBox.hidden = mode !== 'galaxy' || this.shownHistory === undefined
    if (mode !== 'galaxy') {
      this.dom.galaxyPortrait.show(null)
    }
    this.dom.historyMore.hidden = this.dom.historyBox.hidden
    if (mode !== 'galaxy') {
      this.dom.metalStrip.strip.hidden = true
      this.dom.metalStrip.band.hidden = true
    }
    for (const node of this.dom.moonRows) {
      node.hidden = mode !== 'moon'
    }
    for (const node of this.dom.noteRows) {
      node.hidden = mode !== 'star' || node.textContent === ''
    }
  }

  private setSiblings(system: StripSystem | undefined): void {
    if (system) {
      this.strip.setSystem(system)
    } else {
      this.hideStrip()
    }
  }

  private hideStrip(): void {
    this.strip.hide()
    this.dom.strip.history.hidden = true
  }

  private setMoonList(moons: readonly string[]): void {
    const key = moons.join('|')
    if (key !== this.moonListKey) {
      this.moonListKey = key
      this.dom.moonList.replaceChildren(
        ...moons.map((name, index) => {
          const button = element('button', 'btn-text moon-link', name)
          button.type = 'button'

          button.addEventListener('click', () => {
            this.handlers.onSelectMoon(index)
          })
          return button
        }),
      )
    }
    this.dom.moonList.hidden = moons.length === 0
  }

  private setStatus(following: boolean, absorbed: boolean): void {
    this.dom.followButton.setAttribute('aria-pressed', String(following))
    this.dom.followButton.classList.toggle('active', following)
    setText(this.dom.followButton, following ? 'Following (F stops)' : 'Follow (F)')
    this.dom.followButton.disabled = absorbed || this.ended
    this.dom.followButton.hidden = absorbed || this.ended
    this.dom.nameButton.disabled = absorbed
    const naming = this.title.naming
    const name = naming === undefined ? '' : naming.tag === '' ? naming.name : `${naming.name} ${naming.tag}`
    this.dom.nameButton.dataset.tip = absorbed ? ABSORBED_NAME_TIP : name === '' ? RENAME_TIP : `${name} · ${RENAME_TIP}`
    this.dom.releaseButton.hidden = absorbed || this.mode !== 'star' || this.title.naming?.adopted !== true
    this.dom.status.hidden = true
    setText(this.dom.status, '')
    this.dom.byButton.hidden = true
  }

}
