import type { CardLines, GalaxyCardLines, PlanetCardLines } from './describe'
import { element, iconButton, setText } from './dom'
import { PlanetPortrait } from './portrait'
import { PlanetStrip, type StripSystem } from './planetStrip'

export interface InfoCardHandlers {
  onFollow(): void
  onClose(): void
  onSelectPlanet(index: number): void
  onBack(): void
}

type Mode = 'star' | 'planet' | 'galaxy'

const PLANET_ROW_KEYS = ['cls', 'mass', 'radius', 'orbit', 'year', 'temp', 'zone', 'moons', 'host'] as const
const GALAXY_ROW_KEYS = ['type', 'members', 'mass', 'planets', 'habitable', 'age'] as const

function setOptionalLine(node: HTMLDivElement, text: string | undefined): void {
  node.hidden = text === undefined
  setText(node, text ?? '')
}

export class InfoCard {
  private readonly parent: HTMLElement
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
  private readonly status: HTMLDivElement
  private readonly followButton: HTMLButtonElement
  private readonly backLink: HTMLButtonElement
  private readonly starRows: HTMLDivElement[]
  readonly portrait: PlanetPortrait
  readonly strip: PlanetStrip

  constructor(parent: HTMLElement, handlers: InfoCardHandlers) {
    this.parent = parent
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
      handlers.onBack()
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
      ...this.galaxyRows,
      this.status,
      actions,
    )
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean, summary?: string, system?: StripSystem): void {
    this.attach()
    this.setMode('star')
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

  showPlanet(lines: PlanetCardLines, following: boolean, backLabel: string): void {
    this.attach()
    this.setMode('planet')
    setText(this.title, lines.title)
    setText(this.backLink, `◀ ${backLabel}`)
    const values = [lines.cls, lines.mass, lines.radius, lines.orbit, lines.year, lines.temp, lines.zone, lines.moons, lines.host]
    this.planetRows.forEach((node, k) => {
      setText(node, values[k])
    })
    this.setStatus(following, false)
  }

  showGalaxy(lines: GalaxyCardLines, following: boolean): void {
    this.attach()
    this.setMode('galaxy')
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

  private setMode(mode: Mode): void {
    this.portrait.canvas.hidden = mode !== 'planet'
    this.backLink.hidden = mode !== 'planet'
    if (mode !== 'star') {
      this.strip.hide()
    }
    for (const node of this.starRows) {
      node.hidden = mode !== 'star'
    }
    for (const node of this.planetRows) {
      node.hidden = mode !== 'planet'
    }
    for (const node of this.galaxyRows) {
      node.hidden = mode !== 'galaxy'
    }
  }

  private setStatus(following: boolean, absorbed: boolean): void {
    this.followButton.setAttribute('aria-pressed', String(following))
    this.followButton.classList.toggle('active', following)
    this.followButton.disabled = absorbed
    this.status.hidden = !absorbed
    setText(this.status, absorbed ? 'Absorbed' : '')
  }
}
