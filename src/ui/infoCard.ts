import { SMBH } from '../config'
import { iconSvg } from './icons'
import { HISTORY_ROWS, SPARK_H, SPARK_W, sparkColumns, type CardLines, type CardNaming, type GalaxyCardLines, type GalaxyHistory, type MoonCardLines, type PlanetCardLines } from './describe'
import { element, iconButton, setText } from './dom'
import { NameEdit, nameWriteOf, type NameEditOutcome } from './nameEdit'
import { PlanetPortrait } from './portrait'
import { PlanetStrip, type StripSystem } from './planetStrip'
import { attachElementTip, type TipLayer } from './tooltip'
import type { RenameCheck, RenameResult } from '../names/book'

export interface InfoCardHandlers {
  onFollow(): void
  onClose(): void
  onSelectPlanet(index: number): void
  onSelectMoon(index: number): void
  onBack(): void
  onBackToPlanet(): void
  onCloseButton(): void
  onToggleClouds(): void
  onRenameStart(): void
  checkName(text: string): RenameCheck
  onRename(text: string): RenameResult
  onRelease(): void
}

export const RENAME_TIP = 'Click to rename'
export const RELEASE_TIP = 'Let go · this star stops being yours · your earlier log rows stay'

export interface CloseCardView {
  label: string
  chip: string
  inClose: boolean
  clouds: boolean
}

export const PORTRAIT_TIP = 'Zoom to the surface'

type Mode = 'star' | 'planet' | 'galaxy' | 'moon'

const PLANET_ROW_KEYS = ['cls', 'zone', 'mass', 'radius', 'orbit', 'year', 'temp', 'moons', 'host'] as const
const GALAXY_ROW_KEYS = ['habitable', 'type', 'members', 'halo', 'mass', 'dark', 'hole', 'planets', 'age'] as const
const HOLE_CAP_TITLE = `Stops growing by feeding at ${Math.round(SMBH.share * 100)}% of its stars' mass. Black holes that merge in can push it past that.`
const HALO_TITLE = 'Stars that belong to this galaxy but sit outside its drawn edge. Hover or select it to see them tinted.'
const GALAXY_HOLE_ROW = GALAXY_ROW_KEYS.indexOf('hole')
const GALAXY_HALO_ROW = GALAXY_ROW_KEYS.indexOf('halo')
const SPARK_COLOR = '#9fe0e6'
const MOON_ROW_KEYS = ['type', 'parent', 'size', 'period'] as const
const NOTE_ROWS = 3

function setOptionalLine(node: HTMLDivElement, text: string | undefined): void {
  node.hidden = text === undefined
  setText(node, text ?? '')
}

export class InfoCard {
  private readonly parent: HTMLElement
  private readonly handlers: InfoCardHandlers
  private readonly root: HTMLDivElement
  private readonly title: HTMLDivElement
  private readonly titleText: HTMLSpanElement
  private readonly nameHost: HTMLSpanElement
  private readonly nameButton: HTMLButtonElement
  private readonly nameText: HTMLSpanElement
  private readonly edit: NameEdit
  private readonly tagNode: HTMLSpanElement
  private readonly subtitle: HTMLDivElement
  private readonly beneathText: HTMLSpanElement
  private readonly noteRows: HTMLDivElement[]
  private namingKey = ''
  private naming: CardNaming | undefined
  private readonly kind: HTMLDivElement
  private readonly mass: HTMLDivElement
  private readonly stage: HTMLDivElement
  private readonly age: HTMLDivElement
  private readonly life: HTMLDivElement
  private readonly remnant: HTMLDivElement
  private readonly summary: HTMLDivElement
  private readonly planetRows: HTMLDivElement[]
  private readonly galaxyRows: HTMLDivElement[]
  private readonly historyBox: HTMLDivElement
  private readonly sparkCanvas: HTMLCanvasElement
  private readonly historyRows: HTMLDivElement[]
  private shownHistory: GalaxyHistory | undefined
  private readonly moonRows: HTMLDivElement[]
  private readonly moonList: HTMLDivElement
  private moonListKey = ''
  private backTarget: 'star' | 'planet' = 'star'
  private readonly status: HTMLDivElement
  private readonly followButton: HTMLButtonElement
  private readonly releaseButton: HTMLButtonElement
  private readonly backLink: HTMLButtonElement
  private readonly starRows: HTMLDivElement[]
  private readonly closeRow: HTMLDivElement
  private readonly closeButton: HTMLButtonElement
  private readonly cloudsButton: HTMLButtonElement
  private closeKey = ''
  private mode: Mode = 'star'
  private compact = false
  readonly portrait: PlanetPortrait
  readonly strip: PlanetStrip

  constructor(parent: HTMLElement, handlers: InfoCardHandlers, tips: TipLayer) {
    this.parent = parent
    this.handlers = handlers
    this.root = element('div', 'panel card')
    this.portrait = new PlanetPortrait()
    this.portrait.canvas.hidden = true
    this.portrait.canvas.dataset.tip = PORTRAIT_TIP
    attachElementTip(tips, this.portrait.canvas)
    this.portrait.canvas.addEventListener('click', () => {
      handlers.onCloseButton()
    })
    this.strip = new PlanetStrip(tips, (index) => {
      handlers.onSelectPlanet(index)
    })

    const head = element('div', 'card-head')
    this.title = element('div', 'title')
    this.titleText = element('span', 'title-text')
    this.nameHost = element('span', 'name-host')
    this.nameButton = element('button', 'name-button')
    this.nameButton.type = 'button'
    this.nameButton.dataset.tip = RENAME_TIP
    attachElementTip(tips, this.nameButton)
    this.nameText = element('span', 'name-text')
    const pencil = element('span', 'name-pencil')
    pencil.innerHTML = iconSvg('edit')
    this.nameButton.append(this.nameText, pencil)
    this.nameButton.addEventListener('click', () => {
      this.beginRename()
    })
    this.edit = new NameEdit()
    this.nameHost.append(this.nameButton, this.edit.node)
    this.tagNode = element('span', 'name-tag')
    this.subtitle = element('div', 'line subtitle')
    this.subtitle.hidden = true
    this.beneathText = element('span', 'name-beneath')
    this.noteRows = Array.from({ length: NOTE_ROWS }, () => {
      const row = element('div', 'line note')
      row.hidden = true
      return row
    })
    this.title.append(this.titleText)
    const close = iconButton('close', 'Close (Esc)')
    close.addEventListener('click', () => {
      handlers.onClose()
    })
    head.append(this.title, close)

    this.backLink = element('button', 'btn-text back-link')
    this.backLink.type = 'button'
    this.backLink.hidden = true
    this.backLink.addEventListener('click', () => {
      if (this.backTarget === 'planet') {
        handlers.onBackToPlanet()
      } else {
        handlers.onBack()
      }
    })

    this.kind = element('div', 'line')
    this.mass = element('div', 'line')
    this.stage = element('div', 'line')
    this.age = element('div', 'line')
    this.life = element('div', 'line')
    this.remnant = element('div', 'line')
    this.summary = element('div', 'line')
    this.planetRows = PLANET_ROW_KEYS.map(() => element('div', 'line'))
    this.galaxyRows = GALAXY_ROW_KEYS.map(() => element('div', 'line'))
    this.galaxyRows[GALAXY_HOLE_ROW].dataset.tip = HOLE_CAP_TITLE
    attachElementTip(tips, this.galaxyRows[GALAXY_HOLE_ROW])
    this.galaxyRows[GALAXY_HALO_ROW].dataset.tip = HALO_TITLE
    attachElementTip(tips, this.galaxyRows[GALAXY_HALO_ROW])
    this.sparkCanvas = element('canvas', 'card-spark')
    this.sparkCanvas.width = SPARK_W
    this.sparkCanvas.height = SPARK_H
    this.sparkCanvas.setAttribute('role', 'img')
    this.sparkCanvas.setAttribute('aria-label', 'Stars in this galaxy over its life')
    this.historyRows = Array.from({ length: HISTORY_ROWS }, () => element('div', 'line card-history-row'))
    this.historyBox = element('div', 'card-history')
    this.historyBox.hidden = true
    this.historyBox.append(element('div', 'line card-history-title', 'HISTORY'), this.sparkCanvas, ...this.historyRows)
    this.moonRows = MOON_ROW_KEYS.map(() => element('div', 'line'))
    this.moonList = element('div', 'card-moons')
    this.moonList.hidden = true
    this.status = element('div', 'line flash')
    this.status.hidden = true
    this.starRows = [this.kind, this.mass, this.stage, this.age, this.life, this.remnant, this.summary]

    this.followButton = element('button', 'btn-text', 'Follow')
    this.followButton.type = 'button'
    this.followButton.setAttribute('aria-pressed', 'false')
    this.followButton.addEventListener('click', () => {
      handlers.onFollow()
    })

    this.releaseButton = element('button', 'btn-text release-button', 'Let go')
    this.releaseButton.type = 'button'
    this.releaseButton.hidden = true
    this.releaseButton.dataset.tip = RELEASE_TIP
    attachElementTip(tips, this.releaseButton)
    this.releaseButton.addEventListener('click', () => {
      handlers.onRelease()
    })

    this.closeButton = element('button', 'btn-text close-button')
    this.closeButton.type = 'button'
    this.closeButton.addEventListener('click', () => {
      handlers.onCloseButton()
    })
    this.cloudsButton = element('button', 'btn-text clouds-button', 'Clouds')
    this.cloudsButton.type = 'button'
    this.cloudsButton.addEventListener('click', () => {
      handlers.onToggleClouds()
    })
    this.closeRow = element('div', 'card-close')
    this.closeRow.hidden = true
    this.closeRow.append(this.closeButton, this.cloudsButton)

    const actions = element('div', 'card-actions')
    actions.append(this.followButton, this.releaseButton)
    this.root.append(
      head,
      this.subtitle,
      this.backLink,
      this.portrait.canvas,
      ...this.starRows,
      ...this.noteRows,
      this.strip.node,
      ...this.planetRows,
      this.moonList,
      ...this.galaxyRows,
      this.historyBox,
      ...this.moonRows,
      this.status,
      this.closeRow,
      actions,
    )
  }

  setCloseUp(view: CloseCardView): void {
    this.compact = view.inClose
    this.root.classList.toggle('is-compact', view.inClose)
    this.portrait.canvas.hidden = view.inClose || this.mode !== 'planet'
    this.cloudsButton.hidden = !view.inClose || this.mode === 'moon'
    const key = `${view.label}|${view.chip}|${view.inClose}|${view.clouds}`
    if (key === this.closeKey) {
      return
    }
    this.closeKey = key
    this.closeButton.replaceChildren(document.createTextNode(view.label), element('kbd', 'key-chip', view.chip))
    setText(this.cloudsButton, view.clouds ? 'Clouds · on' : 'Clouds · off')
    this.cloudsButton.setAttribute('aria-pressed', String(view.clouds))
  }

  get renaming(): boolean {
    return this.edit.active
  }

  cancelRename(): void {
    if (!this.edit.active) {
      return
    }
    this.edit.close()
    this.nameButton.hidden = false
  }

  showEnded(ending: string): void {
    this.attach()
    this.setMode('star', 'star')
    for (const node of this.starRows) {
      node.hidden = true
    }
    for (const node of this.noteRows) {
      node.hidden = true
    }
    this.strip.hide()
    this.moonList.hidden = true
    this.setStatus(false, true)
    this.status.hidden = false
    setText(this.status, ending)
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean, summary?: string, system?: StripSystem): void {
    this.attach()
    this.setMode('star', 'star')
    if (lines) {
      this.showNaming(lines)
      setOptionalLine(this.kind, lines.kind)
      setText(this.mass, lines.mass)
      setText(this.age, lines.age)
      setOptionalLine(this.stage, lines.stage)
      setOptionalLine(this.life, lines.life)
      setOptionalLine(this.remnant, lines.remnant)
      this.showNotes(lines.notes ?? [])
    } else {
      this.cancelRename()
    }
    setOptionalLine(this.summary, summary)
    if (system) {
      this.strip.setSystem(system)
    } else {
      this.strip.hide()
    }
    this.setStatus(following, absorbed)
  }

  showPlanet(lines: PlanetCardLines, following: boolean, backLabel: string, moons: readonly string[], system?: StripSystem): void {
    this.attach()
    this.setMode('planet', 'star')
    this.showPlainTitle(lines.title)
    setText(this.backLink, `◀ ${backLabel}`)
    const values = [lines.cls, lines.zone, lines.mass, lines.radius, lines.orbit, lines.year, lines.temp, lines.moons, lines.host]
    this.planetRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setSiblings(system)
    this.setMoonList(moons)
    this.setStatus(following, false)
  }

  showMoon(lines: MoonCardLines, following: boolean, parentLabel: string, system?: StripSystem): void {
    this.attach()
    this.setMode('moon', 'planet')
    this.showPlainTitle(lines.title)
    setText(this.backLink, `◀ ${parentLabel}`)
    const values = [lines.type, lines.parent, lines.size, lines.period]
    this.moonRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setSiblings(system)
    this.setStatus(following, false)
  }

  showGalaxy(lines: GalaxyCardLines, following: boolean): void {
    this.attach()
    this.strip.hide()
    this.setMode('galaxy', 'star')
    this.showPlainTitle(lines.title)
    const values = [lines.habitable, lines.type, lines.members, lines.halo, lines.mass, lines.dark, lines.hole, lines.planets, lines.age]
    this.galaxyRows.forEach((node, k) => {
      setOptionalLine(node, values[k])
    })
    this.showHistory(lines.history)
    this.setStatus(following, false)
  }

  private showHistory(history: GalaxyHistory | undefined): void {
    if (history === this.shownHistory) {
      return
    }
    this.shownHistory = history
    this.historyBox.hidden = history === undefined
    if (history === undefined) {
      return
    }
    const ctx = this.sparkCanvas.getContext('2d')
    if (ctx !== null) {
      ctx.clearRect(0, 0, SPARK_W, SPARK_H)
      ctx.fillStyle = SPARK_COLOR
      for (const column of sparkColumns(history.points)) {
        ctx.fillRect(column.x, column.y, 1, column.h)
      }
    }
    this.historyRows.forEach((node, k) => {
      const row = history.rows[k]
      node.hidden = row === undefined
      node.replaceChildren(...(row === undefined ? [] : [element('span', 'card-history-time', row.time), ` ${row.text}`]))
    })
  }

  hide(): void {
    this.cancelRename()
    this.strip.hide()
    this.root.remove()
  }

  private beginRename(): void {
    const naming = this.naming
    if (this.edit.active || naming === undefined || !naming.editable) {
      return
    }
    this.handlers.onRenameStart()
    this.nameButton.hidden = true
    this.edit.open(naming.name, naming.generated, {
      validate: (text) => this.handlers.checkName(text),
      commit: (text): NameEditOutcome => {
        const result = this.handlers.onRename(text)
        if (result.ok) {
          this.nameButton.hidden = false
          return { ok: true }
        }
        return { ok: false, reason: result.reason }
      },
      cancel: () => {
        this.nameButton.hidden = false
      },
    })
  }

  private showNaming(lines: CardLines): void {
    const naming = lines.naming
    this.naming = naming
    if (naming === undefined) {
      this.clearNaming()
      this.showPlainTitle(lines.title)
      return
    }
    const beneath = naming.beneath !== undefined
    const key = `${beneath}|${naming.editable}|${naming.tag}`
    if (key !== this.namingKey) {
      this.namingKey = key
      this.placeNaming(beneath, naming)
    }
    this.titleText.hidden = !beneath
    setText(this.titleText, beneath ? lines.title : '')
    if (beneath) {
      setText(this.beneathText, ` · ${naming.beneath}`)
    }
    const written = nameWriteOf(this.edit.active, naming.name)
    if (written !== undefined) {
      setText(this.nameText, written)
    }
    setText(this.tagNode, naming.tag)
  }

  private placeNaming(beneath: boolean, naming: CardNaming): void {
    this.nameButton.hidden = !naming.editable
    this.nameHost.hidden = false
    this.tagNode.hidden = naming.tag === ''
    if (beneath) {
      this.subtitle.replaceChildren(this.nameHost, this.beneathText, this.tagNode)
      this.subtitle.hidden = false
    } else {
      this.subtitle.hidden = true
      this.title.replaceChildren(this.titleText, this.nameHost, this.tagNode)
    }
  }

  private clearNaming(): void {
    this.namingKey = ''
    this.naming = undefined
    this.cancelRename()
    this.subtitle.hidden = true
    this.title.replaceChildren(this.titleText)
    this.titleText.hidden = false
  }

  private showPlainTitle(text: string): void {
    this.cancelRename()
    this.clearNaming()
    setText(this.titleText, text)
  }

  private showNotes(notes: readonly string[]): void {
    this.noteRows.forEach((row, k) => {
      setOptionalLine(row, notes[k])
    })
  }

  private attach(): void {
    if (!this.root.isConnected) {
      this.parent.append(this.root)
    }
  }

  private setMode(mode: Mode, back: 'star' | 'planet'): void {
    this.backTarget = back
    this.mode = mode
    this.portrait.canvas.hidden = mode !== 'planet' || this.compact
    this.closeRow.hidden = mode !== 'planet' && mode !== 'moon'
    this.backLink.hidden = mode !== 'planet' && mode !== 'moon'
    for (const node of this.starRows) {
      node.hidden = mode !== 'star'
    }
    for (const node of this.planetRows) {
      node.hidden = mode !== 'planet'
    }
    this.moonList.hidden = mode !== 'planet' || this.moonList.childElementCount === 0
    for (const node of this.galaxyRows) {
      node.hidden = mode !== 'galaxy'
    }
    this.historyBox.hidden = mode !== 'galaxy' || this.shownHistory === undefined
    for (const node of this.moonRows) {
      node.hidden = mode !== 'moon'
    }
    for (const node of this.noteRows) {
      node.hidden = mode !== 'star' || node.textContent === ''
    }
  }

  private setSiblings(system: StripSystem | undefined): void {
    if (system) {
      this.strip.setSystem(system)
    } else {
      this.strip.hide()
    }
  }

  private setMoonList(moons: readonly string[]): void {
    const key = moons.join('|')
    if (key !== this.moonListKey) {
      this.moonListKey = key
      this.moonList.replaceChildren(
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
    this.moonList.hidden = moons.length === 0
  }

  private setStatus(following: boolean, absorbed: boolean): void {
    this.followButton.setAttribute('aria-pressed', String(following))
    this.followButton.classList.toggle('active', following)
    setText(this.followButton, following ? 'Following · F stops' : 'Follow')
    this.followButton.disabled = absorbed
    this.followButton.hidden = absorbed
    this.nameButton.disabled = absorbed
    this.nameButton.dataset.tip = absorbed ? '' : RENAME_TIP
    this.releaseButton.hidden = absorbed || this.mode !== 'star' || this.naming?.adopted !== true
    this.status.hidden = true
    setText(this.status, '')
  }
}
