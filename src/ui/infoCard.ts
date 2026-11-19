import { SMBH } from '../config'
import type { CardLines, GalaxyCardLines, MoonCardLines, PlanetCardLines } from './describe'
import { element, iconButton, setText } from './dom'
import { PlanetPortrait } from './portrait'
import { PlanetStrip, type StripSystem } from './planetStrip'
import { attachElementTip, type TipLayer } from './tooltip'

export interface InfoCardHandlers {
  onFollow(): void
  onClose(): void
  onSelectPlanet(index: number): void
  onSelectMoon(index: number): void
  onBack(): void
  onBackToPlanet(): void
  onCloseButton(): void
  onToggleClouds(): void
}

export interface CloseCardView {
  label: string
  chip: string
  inClose: boolean
  clouds: boolean
}

export const PORTRAIT_TIP = 'Zoom to the surface'

type Mode = 'star' | 'planet' | 'galaxy' | 'moon'

const PLANET_ROW_KEYS = ['cls', 'zone', 'mass', 'radius', 'orbit', 'year', 'temp', 'moons', 'host'] as const
const GALAXY_ROW_KEYS = ['habitable', 'type', 'members', 'mass', 'dark', 'hole', 'planets', 'age'] as const
const HOLE_CAP_TITLE = `Stops growing by feeding at ${Math.round(SMBH.share * 100)}% of its stars' mass. Black holes that merge in can push it past that.`
const GALAXY_HOLE_ROW = GALAXY_ROW_KEYS.indexOf('hole')
const MOON_ROW_KEYS = ['parent', 'size', 'period'] as const

function setOptionalLine(node: HTMLDivElement, text: string | undefined): void {
  node.hidden = text === undefined
  setText(node, text ?? '')
}

export class InfoCard {
  private readonly parent: HTMLElement
  private readonly handlers: InfoCardHandlers
  private readonly root: HTMLDivElement
  private readonly title: HTMLDivElement
  private readonly kind: HTMLDivElement
  private readonly mass: HTMLDivElement
  private readonly stage: HTMLDivElement
  private readonly age: HTMLDivElement
  private readonly life: HTMLDivElement
  private readonly remnant: HTMLDivElement
  private readonly summary: HTMLDivElement
  private readonly planetRows: HTMLDivElement[]
  private readonly galaxyRows: HTMLDivElement[]
  private readonly moonRows: HTMLDivElement[]
  private readonly moonList: HTMLDivElement
  private moonListKey = ''
  private backTarget: 'star' | 'planet' = 'star'
  private readonly status: HTMLDivElement
  private readonly followButton: HTMLButtonElement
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
    actions.append(this.followButton)
    this.root.append(
      head,
      this.backLink,
      this.portrait.canvas,
      ...this.starRows,
      this.strip.node,
      ...this.planetRows,
      this.moonList,
      ...this.galaxyRows,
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
    this.cloudsButton.hidden = !view.inClose
    const key = `${view.label}|${view.chip}|${view.inClose}|${view.clouds}`
    if (key === this.closeKey) {
      return
    }
    this.closeKey = key
    this.closeButton.replaceChildren(document.createTextNode(view.label), element('kbd', 'key-chip', view.chip))
    setText(this.cloudsButton, view.clouds ? 'Clouds · on' : 'Clouds · off')
    this.cloudsButton.setAttribute('aria-pressed', String(view.clouds))
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean, summary?: string, system?: StripSystem): void {
    this.attach()
    this.setMode('star', 'star')
    if (lines) {
      setText(this.title, lines.title)
      setOptionalLine(this.kind, lines.kind)
      setText(this.mass, lines.mass)
      setText(this.age, lines.age)
      setOptionalLine(this.stage, lines.stage)
      setOptionalLine(this.life, lines.life)
      setOptionalLine(this.remnant, lines.remnant)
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
    setText(this.title, lines.title)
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
    setText(this.title, lines.title)
    setText(this.backLink, `◀ ${parentLabel}`)
    const values = [lines.parent, lines.size, lines.period]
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
    setText(this.title, lines.title)
    const values = [lines.habitable, lines.type, lines.members, lines.mass, lines.dark, lines.hole, lines.planets, lines.age]
    this.galaxyRows.forEach((node, k) => {
      setOptionalLine(node, values[k])
    })
    this.setStatus(following, false)
  }

  hide(): void {
    this.strip.hide()
    this.root.remove()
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
    for (const node of this.moonRows) {
      node.hidden = mode !== 'moon'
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
    this.status.hidden = !absorbed
    setText(this.status, absorbed ? 'Swallowed' : '')
  }
}
