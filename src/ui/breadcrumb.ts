import { element } from './dom'
import { iconSvg } from './icons'

export type CrumbLevel = 'universe' | 'galaxy' | 'star' | 'sun' | 'planet' | 'moon' | 'city'

export interface Crumb {
  level: CrumbLevel
  label: string
}

export interface CrumbSource {
  galaxy: string | null
  star: string | null
  /* One star of a pair, whose pair `star` then is (LB-137). */
  sun?: string | null
  planet: string | null
  moon: string | null
  /* The city the surface level shows (LB-133 step 5). */
  city?: string | null
}

export const UNIVERSE_LABEL = 'Universe'

export type CrumbAction = CrumbLevel | 'toSystem' | 'toPlanetClose'

export function crumbAction(level: CrumbLevel, state: { inClose: boolean; fromMoon: boolean }): CrumbAction {
  if (level === 'star' && state.inClose) {
    return 'toSystem'
  }
  if (level === 'planet' && state.fromMoon) {
    return 'toPlanetClose'
  }
  return level
}

export function breadcrumbParts(source: CrumbSource): Crumb[] {
  const parts: Crumb[] = []
  if (source.galaxy === null && source.star === null && source.planet === null && source.moon === null) {
    return parts
  }
  parts.push({ level: 'universe', label: UNIVERSE_LABEL })
  if (source.galaxy !== null) {
    parts.push({ level: 'galaxy', label: source.galaxy })
  }
  if (source.star !== null) {
    parts.push({ level: 'star', label: source.star })
  }
  if (source.sun !== undefined && source.sun !== null) {
    parts.push({ level: 'sun', label: source.sun })
  }
  if (source.planet !== null) {
    parts.push({ level: 'planet', label: source.planet })
  }
  if (source.moon !== null) {
    parts.push({ level: 'moon', label: source.moon })
  }
  if (source.city !== undefined && source.city !== null) {
    parts.push({ level: 'city', label: source.city })
  }
  return parts
}

function partsKey(parts: readonly Crumb[]): string {
  return parts.map((part) => `${part.level}:${part.label}`).join('|')
}

export class Breadcrumb {
  private readonly root: HTMLElement
  private key = ''

  constructor(
    parent: HTMLElement,
    private readonly onStep: (level: CrumbLevel) => void,
  ) {
    this.root = element('nav', 'breadcrumb')
    this.root.setAttribute('aria-label', 'Where you are')
    this.root.hidden = true
    const row = element('div', 'crumb-row')
    row.append(this.root)
    parent.append(row)
  }

  update(parts: readonly Crumb[]): void {
    const key = partsKey(parts)
    if (key === this.key) {
      return
    }
    this.key = key
    this.root.replaceChildren()
    if (parts.length === 0) {
      this.root.hidden = true
      return
    }
    parts.forEach((part, index) => {
      if (index > 0) {
        const next = element('span', 'crumb-sep')
        next.setAttribute('aria-hidden', 'true')
        next.innerHTML = iconSvg('next')
        this.root.append(next)
      }
      if (index === parts.length - 1) {
        const current = element('span', 'crumb is-current', part.label)
        current.setAttribute('aria-current', 'page')
        this.root.append(current)
        return
      }
      const button = element('button', 'crumb', part.label)
      button.type = 'button'
      button.addEventListener('click', () => {
        this.onStep(part.level)
      })
      this.root.append(button)
    })
    this.root.hidden = false
  }
}
