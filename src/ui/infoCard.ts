import type { StarLook, StarPortrait } from './starPortrait'
import { type CardLines, type CardNaming, type GalaxyCardLines, type GalaxyHistory, type MoonCardLines, type PlanetCardLines } from './describe'
import { element, setText } from './dom'
import type { NameEditOutcome } from './nameEdit'
import { nameWriteOf } from './nameEdit'
import type { PlanetPortrait } from './portrait'
import type { PlanetStrip, StripSystem } from './planetStrip'
import type { TipLayer } from './tooltip'
import type { RenameCheck } from '../names/book'
import { ABSORBED_NAME_TIP, buildCardDom, GALAXY_TYPE_ROW, PLANET_OPTIONAL_ROWS, RENAME_TIP, SAVE_TIP, UNSAVE_TIP, type CardDom } from './infoCardDom'
import { paintHistory } from './infoCardHistory'
import { paintMetalStrip } from './infoCardMetals'
import { CardMore } from './cardMore'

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
  private namingKey = ''
  private naming: CardNaming | undefined
  private shownHistory: GalaxyHistory | undefined
  private moonListKey = ''
  private backTarget: 'star' | 'planet' = 'star'
  private closeKey = ''
  private mode: Mode = 'star'
  private compact = false
  private ended = false
  readonly portrait: PlanetPortrait
  readonly starPortrait: StarPortrait
  readonly strip: PlanetStrip
  private readonly more: CardMore

  constructor(parent: HTMLElement, handlers: InfoCardHandlers, tips: TipLayer) {
    this.parent = parent
    this.handlers = handlers
    this.dom = buildCardDom(handlers, tips, () => this.beginRename(), () => this.backTarget)
    this.more = new CardMore(this.dom.moreToggle, this.dom.moreBox)
    this.portrait = this.dom.portrait
    this.starPortrait = this.dom.starPortrait
    this.strip = this.dom.strip
  }

  setCloseUp(view: CloseCardView): void {
    this.compact = view.inClose
    this.dom.root.classList.toggle('is-compact', view.inClose)
    this.portrait.canvas.hidden = view.inClose || this.mode !== 'planet'
    this.dom.cloudsButton.hidden = !view.inClose || this.mode === 'moon'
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
    this.compact = inClose
    this.dom.root.classList.toggle('is-compact', this.compact)
    this.dom.closeRow.hidden = true
  }

  get renaming(): boolean {
    return this.dom.edit.active
  }

  cancelRename(): void {
    if (!this.dom.edit.active) {
      return
    }
    this.dom.edit.close()
    this.dom.nameButton.hidden = false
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
    this.more.show(false)
    this.setStatus(false, true)
    this.dom.status.hidden = false
    setText(this.dom.status, ending)
    this.dom.byButton.hidden = by === null
    setText(this.dom.byButton, by === null ? '' : `Follow ${by.name}`)
  }

  setStarPortrait(look: StarLook | null): void {
    if (look === null) {
      this.starPortrait.canvas.hidden = true
      return
    }
    this.starPortrait.show(look)
    this.starPortrait.canvas.hidden = this.compact
  }

  /* The civ lines (LB-9 C5): the story line under the card's own, the numbers behind More; undefined hides them. */
  setCiv(story: string | undefined, more: string | undefined, galaxy?: string): void {
    setOptionalLine(this.dom.civ, story)
    setOptionalLine(this.dom.civMore, more)
    setOptionalLine(this.dom.galaxyCiv, galaxy)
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
      this.showNaming(lines.title, lines.naming)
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
    this.more.show(lines !== null)
    this.setStatus(following, absorbed)
  }

  showPlanet(lines: PlanetCardLines, following: boolean, backLabel: string, moons: readonly string[], system?: StripSystem): void {
    this.attach()
    this.setMode('planet', 'star')
    this.showTitle(lines.title, lines.naming)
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
    this.more.show(true)
    this.setStatus(following, false)
  }

  showMoon(lines: MoonCardLines, following: boolean, parentLabel: string, system?: StripSystem): void {
    this.attach()
    this.setMode('moon', 'planet')
    this.showTitle(lines.title, lines.naming)
    setText(this.dom.backLink, `↑ ${parentLabel}`)
    const values = [lines.type, lines.parent, lines.size, lines.period]
    this.dom.moonRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setSiblings(system)
    this.more.show(true)
    this.setStatus(following, false)
  }

  showGalaxy(lines: GalaxyCardLines, following: boolean): void {
    this.attach()
    this.hideStrip()
    this.setMode('galaxy', 'star')
    this.showTitle(lines.title, lines.naming)
    const values = [lines.habitable, lines.type, lines.members, lines.halo, lines.mass, lines.dark, lines.hole, lines.planets, lines.age, lines.stars, lines.ice, lines.minds]
    this.dom.galaxyRows.forEach((node, k) => {
      setOptionalLine(node, values[k])
    })
    this.dom.galaxyRows[GALAXY_TYPE_ROW].dataset.tip = lines.typeTip ?? ''
    paintMetalStrip(this.dom.metalStrip, lines.metals, lines.band)
    this.showHistory(lines.history)
    this.more.show(true)
    this.setStatus(following, false)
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
    this.dom.root.remove()
  }

  private beginRename(): void {
    const naming = this.naming
    if (this.dom.edit.active || naming === undefined || !naming.editable) {
      return
    }
    this.handlers.onRenameStart()
    this.dom.nameButton.hidden = true
    this.dom.edit.open(naming.name, naming.generated, {
      validate: (text) => this.handlers.checkName(text),
      commit: (text): NameEditOutcome => {
        const result = this.handlers.onRename(text)
        if (result.ok) {
          this.dom.nameButton.hidden = false
          return { ok: true }
        }
        return { ok: false, reason: result.reason }
      },
      cancel: () => {
        this.dom.nameButton.hidden = false
      },
    })
  }

  private showTitle(title: string, naming: CardNaming | undefined): void {
    if (naming === undefined) {
      this.showPlainTitle(title)
    } else {
      this.showNaming(title, naming)
    }
  }

  private showNaming(title: string, naming: CardNaming | undefined): void {
    this.naming = naming
    if (naming === undefined) {
      this.clearNaming()
      this.showPlainTitle(title)
      return
    }
    const beneath = naming.beneath !== undefined
    const key = `${beneath}|${naming.editable}|${naming.tag}`
    if (key !== this.namingKey) {
      this.namingKey = key
      this.placeNaming(beneath, naming)
    }
    this.dom.titleText.hidden = !beneath
    setText(this.dom.titleText, beneath ? title : '')
    if (beneath) {
      setText(this.dom.beneathText, ` · ${naming.beneath}`)
    }
    const written = nameWriteOf(this.dom.edit.active, naming.name)
    if (written !== undefined) {
      setText(this.dom.nameText, written)
    }
    setText(this.dom.tagNode, naming.tag)
  }

  private placeNaming(beneath: boolean, naming: CardNaming): void {
    this.dom.nameButton.hidden = !naming.editable
    this.dom.nameHost.hidden = false
    this.dom.tagNode.hidden = naming.tag === ''
    if (beneath) {
      this.dom.subtitle.replaceChildren(this.dom.nameHost, this.dom.beneathText, this.dom.tagNode)
      this.dom.subtitle.hidden = false
    } else {
      this.dom.subtitle.hidden = true
      this.dom.title.replaceChildren(this.dom.titleText, this.dom.nameHost, this.dom.tagNode)
    }
  }

  private clearNaming(): void {
    this.namingKey = ''
    this.naming = undefined
    this.cancelRename()
    this.dom.subtitle.hidden = true
    this.dom.title.replaceChildren(this.dom.titleText)
    this.dom.titleText.hidden = false
  }

  private showPlainTitle(text: string): void {
    this.cancelRename()
    this.clearNaming()
    setText(this.dom.titleText, text)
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
    this.dom.bookmark.hidden = mode === 'galaxy'
    this.portrait.canvas.hidden = mode !== 'planet' || this.compact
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
    this.dom.nameButton.dataset.tip = absorbed ? ABSORBED_NAME_TIP : RENAME_TIP
    this.dom.releaseButton.hidden = absorbed || this.mode !== 'star' || this.naming?.adopted !== true
    this.dom.status.hidden = true
    setText(this.dom.status, '')
    this.dom.byButton.hidden = true
  }

}
