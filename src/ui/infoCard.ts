import type { CardLines, GalaxyCardLines, MoonCardLines, PlanetCardLines } from './describe'
import { element, iconButton, setText } from './dom'
import { PlanetPortrait } from './portrait'
import { PlanetStrip, type StripSystem } from './planetStrip'

export interface InfoCardHandlers {
  onFollow(): void
  onClose(): void
  onSelectPlanet(index: number): void
  onSelectMoon(index: number): void
  onBack(): void
  onBackToPlanet(): void
}

type Mode = 'star' | 'planet' | 'galaxy' | 'moon'

const PLANET_ROW_KEYS = ['cls', 'mass', 'radius', 'orbit', 'year', 'temp', 'zone', 'moons', 'host'] as const
const GALAXY_ROW_KEYS = ['type', 'members', 'mass', 'planets', 'habitable', 'age'] as const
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
  private readonly speed: HTMLDivElement
  private readonly position: HTMLDivElement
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
  readonly portrait: PlanetPortrait
  readonly strip: PlanetStrip

  constructor(parent: HTMLElement, handlers: InfoCardHandlers) {
    this.parent = parent
    this.handlers = handlers
    this.root = element('div', 'panel card')
    this.portrait = new PlanetPortrait()
    this.portrait.canvas.hidden = true
    this.strip = new PlanetStrip(parent, (index) => {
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
    this.speed = element('div', 'line')
    this.position = element('div', 'line')
    this.stage = element('div', 'line')
    this.age = element('div', 'line')
    this.life = element('div', 'line')
    this.remnant = element('div', 'line')
    this.summary = element('div', 'line')
    this.planetRows = PLANET_ROW_KEYS.map(() => element('div', 'line'))
    this.galaxyRows = GALAXY_ROW_KEYS.map(() => element('div', 'line'))
    this.moonRows = MOON_ROW_KEYS.map(() => element('div', 'line'))
    this.moonList = element('div', 'card-moons')
    this.moonList.hidden = true
    this.status = element('div', 'line flash')
    this.status.hidden = true
    this.starRows = [this.kind, this.mass, this.speed, this.position, this.stage, this.age, this.life, this.remnant, this.summary]

    this.followButton = element('button', 'btn-text', 'Follow')
    this.followButton.type = 'button'
    this.followButton.setAttribute('aria-pressed', 'false')
    this.followButton.addEventListener('click', () => {
      handlers.onFollow()
    })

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
      actions,
    )
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean, summary?: string, system?: StripSystem): void {
    this.attach()
    this.setMode('star', 'star')
    if (lines) {
      setText(this.title, lines.title)
      setOptionalLine(this.kind, lines.kind)
      setText(this.mass, lines.mass)
      setText(this.speed, lines.speed)
      setText(this.position, lines.position)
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

  showPlanet(lines: PlanetCardLines, following: boolean, backLabel: string, moons: readonly string[]): void {
    this.attach()
    this.setMode('planet', 'star')
    setText(this.title, lines.title)
    setText(this.backLink, `◀ ${backLabel}`)
    const values = [lines.cls, lines.mass, lines.radius, lines.orbit, lines.year, lines.temp, lines.zone, lines.moons, lines.host]
    this.planetRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setMoonList(moons)
    this.setStatus(following, false)
  }

  showMoon(lines: MoonCardLines, following: boolean, parentLabel: string): void {
    this.attach()
    this.setMode('moon', 'planet')
    setText(this.title, lines.title)
    setText(this.backLink, `◀ ${parentLabel}`)
    const values = [lines.parent, lines.size, lines.period]
    this.moonRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setStatus(following, false)
  }

  showGalaxy(lines: GalaxyCardLines, following: boolean): void {
    this.attach()
    this.setMode('galaxy', 'star')
    setText(this.title, lines.title)
    const values = [lines.type, lines.members, lines.mass, lines.planets, lines.habitable, lines.age]
    this.galaxyRows.forEach((node, k) => {
      setText(node, values[k])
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
    this.portrait.canvas.hidden = mode !== 'planet'
    this.backLink.hidden = mode !== 'planet' && mode !== 'moon'
    if (mode !== 'star') {
      this.strip.hide()
    }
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
    this.followButton.disabled = absorbed
    this.status.hidden = !absorbed
    setText(this.status, absorbed ? 'Absorbed' : '')
  }
}
