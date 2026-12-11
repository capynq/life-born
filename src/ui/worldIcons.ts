import { iconUrl, pixelUrl } from './civIcons'
import { cardIconUrl } from './cardIcons'

/* A home world's pictures (LB-124 W4b): its eras, from camps to megastructures, and the moments of its own chronicle (the watch strip's world lane), in the civ icons' palette, 9 x 9 and drawn once each. A changed land is a coast seen from above with its old shore dotted in the sea, a country the land took is a grey flag on cracked ground, and a world that had a people before (LB-132) is new ground with a sprout over a buried layer of old stones. Plague, famine, war, breakaways and the Fall reuse the rail's and the card's pictures, so one event looks the same everywhere. */
export const ERA_ICONS = [
  ['.........', '....b....', '...bBb...', '..bBBBb..', '.bBbBbBb.', 'bBbBBBbBb', '...BoB..o', '...BoB.oy', 'GGGGGGGGG'],
  ['....r....', '...rrr...', '..rrrrr..', '..wwwww..', '..wBwBw..', '..wwwBw..', '.........', 'ylylylyly', 'GgGgGgGgG'],
  ['w.w...w.w', 'www...www', 'wWw.w.wWw', 'wwwwwwwww', 'wWwwWwwWw', 'wwwwBwwww', 'wwwwBwwww', 'wwwwBwwww', 'GGGGGGGGG'],
  ['....w....', '...ww....', '..www.w..', '.wwww.ww.', '....b.www', 'bbbbbbbbb', '.bbbbbbb.', 'uuuuuuuuu', 'UuUuUuUuU'],
  ['.kk......', 'kkk.kk...', '.k.kkk...', '..r..r...', '..r..r...', 'r.r.rrr.r', 'rrrrrrrrr', 'ryryryryr', 'RRRRRRRRR'],
  ['....s....', '...sss...', '...sus...', '...sss...', '..sssss..', '..s.o.s..', '....o....', 'k..oyo..k', 'kkkkkkkkk'],
  ['.........', '..ccccc..', '.c.....c.', 'c..uuu..c', 'cccuuuccc', 'c..uuu..c', '.c.....c.', '..ccccc..', '.........'],
  ['r...p...r', '.r..p..r.', '..r.p.r..', '....p....', '...ppp...', '...pPp...', '..ppPpp..', '.ppPPPpp.', 'ppppppppp'],
] as const

export const ERA_NAMES = ['Camps', 'Villages', 'Kingdoms', 'Early modern', 'Industrial', 'Space age', 'Interstellar', 'Megastructures'] as const

export function eraIconUrl(era: number, dim = false): string {
  const e = Math.max(0, Math.min(ERA_ICONS.length - 1, Math.floor(era)))
  return pixelUrl(`era-${e}`, ERA_ICONS[e], dim)
}

export function eraName(era: number): string {
  return ERA_NAMES[Math.max(0, Math.min(ERA_NAMES.length - 1, Math.floor(era)))]
}

const WORLD_EVENT_ICONS = {
  peace: ['.........', '.bwwww...', '.bwwwww..', '.bwwww...', '.b.......', '.b.......', '.b.......', '.b.......', 'bbb......'],
  union: ['.........', '.uuu.....', 'u...u....', 'u..cucc..', 'u..cu..c.', '.uuuc..c.', '...c...c.', '....ccc..', '.........'],
  collapse: ['.rrr.rrr.', '.rRr.rRr.', '.rr..rrr.', '.rrr..rr.', '.rr..rRr.', '.rRr.rr..', '.........', '.r.r..r..', 'KKKKKKKKK'],
  conquest: ['.....y...', '...y.yy..', '..yyyyy..', '.yyoyy...', '..yyy....', '.........', '.k.....k.', '.kk.k.kk.', 'KKKKKKKKK'],
  firstCity: ['....y....', '...ccc...', '...cyc...', '.c.ccc...', 'ccc.c.cc.', 'cyc.c.cyc', 'ccccccccc', 'ccccccccc', 'KKKKKKKKK'],
  capital: ['y.y.y....', 'yyyyy....', 'yoyoy....', 'yyyyy..w.', '.......ww', 'wwwwwwwww', '.......ww', '.......w.', '.........'],
  worldGov: ['..y.y.y..', '..yyyyy..', '..uuuuu..', '.uugguuu.', 'uuggggguu', 'uggwgguuu', 'uuugggguu', '.uuuuuuu.', '..uuuuu..'],
  land: ['.ggggtut.', 'gGgggtuuu', 'ggglgtutu', 'ggggtuuuu', 'gGggtutuu', 'ggggtuuuu', 'gggtutuuu', 'glgtuuuuu', '.ggtutuu.'],
  countryFell: ['.........', '.kWWW....', '.kWWWW...', '.kWWW....', '.k.......', '.k.......', '.k.......', 'tkbttbtbt', 'btbtbbtbb'],
  before: ['..l...l..', '...l.l...', '....g....', 'GGGGgGGGG', 'bbbbbbbbb', 'BBBBBBBBB', '.k..kkk..', 'kKk.kKk.k', 'KKKKKKKKK'],
} as const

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
