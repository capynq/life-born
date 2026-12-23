import { iconUrl, pixelUrl } from './civIcons'
import { cardIconUrl } from './cardIcons'
import { ERA_ICONS, WORLD_EVENT_ICONS } from './worldIcons.constants'

/* A home world's pictures (LB-124 W4b), drawn in worldIcons.constants.ts. A changed land is a coast seen from above with its old shore dotted in the sea, a country the land took is a grey flag on cracked ground, and a world that had a people before (LB-132) is new ground with a sprout over a buried layer of old stones. Plague, famine, war, breakaways and the Fall reuse the rail's and the card's pictures, so one event looks the same everywhere. */
export const ERA_NAMES = ['Camps', 'Villages', 'Kingdoms', 'Early modern', 'Industrial', 'Space age', 'Interstellar', 'Megastructures'] as const

export function eraIconUrl(era: number, dim = false): string {
  const e = Math.max(0, Math.min(ERA_ICONS.length - 1, Math.floor(era)))
  return pixelUrl(`era-${e}`, ERA_ICONS[e], dim)
}

export function eraName(era: number): string {
  return ERA_NAMES[Math.max(0, Math.min(ERA_NAMES.length - 1, Math.floor(era)))]
}

export type WorldEventIcon = keyof typeof WORLD_EVENT_ICONS | 'war' | 'breakaway' | 'plague' | 'famine' | 'fall' | 'leap' | 'stay' | 'ended'

export function worldEventUrl(icon: WorldEventIcon): string {
  switch (icon) {
    case 'war':
      return iconUrl('war')
    case 'breakaway':
      return iconUrl('uprising')
    case 'plague':
      return iconUrl('plague')
    case 'famine':
      return iconUrl('famine')
    case 'leap':
      return iconUrl('stars')
    case 'stay':
      return iconUrl('home')
    case 'ended':
      return iconUrl('ended')
    case 'fall':
      return cardIconUrl('ruins')
    default:
      return pixelUrl(`world-${icon}`, WORLD_EVENT_ICONS[icon])
  }
}
