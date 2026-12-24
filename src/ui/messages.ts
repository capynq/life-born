import type { Morphology } from '../galaxies/morphology'
import type { FocusTarget } from './feedTypes'
import { ERA_TITLES } from './eras'
import { capitalise } from './sentence'

const MORPH_PHRASE: Record<Morphology, string> = {
  DISC: 'a disc galaxy',
  SPIRAL: 'a spiral galaxy',
  'BARRED SPIRAL': 'a barred spiral galaxy',
  IRREGULAR: 'an irregular galaxy',
  ELLIPTICAL: 'an elliptical galaxy',
}

export const FORMING_PHRASE = 'forming'

export const LOSS_PHRASE = {
  engulfed: 'swallowed by its star',
  supernova: 'lost when its star explodes',
  blackHole: 'falls into a black hole with its star',
  lost: 'lost',
} as const

function centralMergeText(a?: string, b?: string): string {
  if (a !== undefined && b !== undefined) {
    return a === b ? `${a} · central black holes merge` : `${a} and ${b} · central black holes merge`
  }
  return 'The central black holes merge'
}

export const MESSAGE_TEXT = {
  firstRare: (line: string) => line,
  bang: () => 'The Big Bang · space itself begins to stretch',
  savedEvent: (text: string) => text,
  savedWorldLeft: (name: string, why: string) => (why === '' ? `${name} is no longer habitable` : `${name} left the habitable zone · ${why}`),
  savedWorldBack: (name: string) => `${name} is back in the habitable zone`,
  inflationEnd: () => 'Inflation ends · gravity takes over',
  fateTurnaround: () => 'Space stops growing · the universe begins to fall back',
  fateRipGalaxies: () => 'Expansion is tearing the galaxies apart',
  fateRipSystems: () => 'Expansion is now tearing star systems and worlds apart',
  fateEndCrunch: () => 'The Big Crunch · everything fell back together',
  fateEndRip: () => 'The Big Rip · space tore everything apart',
  fateEndFreeze: () => 'The Big Freeze · the last stars faded into the cold',
  fateSlowing: () => 'Slowing down so you can watch',
  redGiant: () => 'A star swells into a red giant',
  supernova: () => 'A supernova · a massive star explodes',
  whiteDwarf: () => 'A star fades into a white dwarf',
  pulsar: () => 'A pulsar is born',
  firstLight: () => 'First light · the first star is born',
  stellarBlackHole: () => 'A star collapses into a black hole',
  starIgnites: () => 'A star ignites',
  starCollision: () => 'Two stars collide · dust scatters',
  starAbsorbs: (winner: string, loser: string, hole: boolean) => `${winner} absorbs ${loser}${hole ? ' · a black hole forms' : ''}`,
  starsCollide: (a: string, b: string) => `${a} and ${b} collide · dust scatters`,
  holeSwallowsNamed: (hole: string, star: string) => `${hole} swallows ${star}`,
  holeTearsNamed: (hole: string, star: string) => `${hole} tears ${star} apart`,
  compactAbsorbed: () => 'A dead star is swallowed by a neighbour',
  mergeBlackHole: () => 'Two stars merge into a black hole',
  blackHoleSwallows: () => 'A black hole swallows a star',
  blackHoleJet: () => 'A black hole jet fires',
  planetRogue: (name: string) => `${name} becomes a rogue planet`,
  planetSwallowed: (name: string) => `${name} is ${LOSS_PHRASE.engulfed}`,
  planetSupernova: (name: string) => `${name} is ${LOSS_PHRASE.supernova}`,
  planetBlackHole: (name: string) => `${name} ${LOSS_PHRASE.blackHole}`,
  planetLost: (name: string) => `${name} is ${LOSS_PHRASE.lost}`,
  rogueSwallowed: (by: string) => `A rogue planet is swallowed by a ${by}`,
  gasRoom: (n: number) => `Room for gas clouds grows to ${n}`,
  gasRoomBurst: (n: number) => `Room for gas clouds grows ${n} times`,
  galaxyForms: (name: string) => `A galaxy forms · ${name}`,
  firstGalaxies: (name: string, more: number) => `The first galaxies form · ${name} and ${more} more`,
  galaxyMerging: (into: string, absorbed: string) => `${into} and ${absorbed} merge`,
  galaxyAbsorbs: (into: string) => `${into} absorbs a small group`,
  galaxyDispersed: (name: string) => `${name} disperses`,
  galaxyBecomes: (name: string, morph: Morphology) => `${name} becomes ${MORPH_PHRASE[morph]}`,
  galaxyBursts: (name: string) => `${name} is bursting with new stars`,
  coreAwakens: (name?: string) => (name === undefined ? 'A galaxy core awakens' : `${name}'s core awakens`),
  firstDisc: (name: string) => `First disc galaxy · ${name}`,
  firstMerger: (into: string, absorbed: string) => `First galaxy merger · ${into} and ${absorbed}`,
  firstQuasar: (name?: string) => (name === undefined ? 'First quasar' : `First quasar · ${name}`),
  firstKilonova: () => 'First kilonova · two neutron stars merge',
  calendarGone: () => 'No longer there · flying to where it was',
  habitableWorld: (name: string) => `A habitable world is found · ${name}`,
  firstMetalRich: (name: string) => `The first metal-rich star · ${name}`,
  firstRockyWorld: (name: string) => `The first rocky world · ${name}`,
  firstLife: (name: string) => `First life · microbes stir on ${name} · its card tells the story`,
  firstMinds: (name: string) => `First minds · ${name}`,
  savedWorldMinds: (name: string) => `Minds have risen on ${name}`,
  savedWorldShieldHeld: (name: string) => `The shield held · ${name} keeps its life`,
  firstStarfarers: (civ: string) => `First starfarers · ${civ} settle another star`,
  firstContact: (a: string, b: string) => `First contact · ${a} meet ${b}`,
  firstMegastructure: (civ: string) => `First megastructure · ${civ} wrap a star in a swarm of collectors`,
  galaxyUnited: (civ: string, galaxy: string) => `A galaxy united · ${civ} hold most of ${galaxy}`,
  firstCivLost: (civ: string, why: string) => `First civilisation lost · ${civ} · ${why}`,
  civAsk: (civ: string, tp: string) => `A turning point for ${civ} · ${tp} · answer on their card`,
  civChose: (civ: string, did: string) => `${capitalise(civ)} ${did}`,
  civDecidedAlone: (civ: string, did: string) => `${capitalise(civ)} decided alone · they ${did}`,
  civEnded: (civ: string, why: string) => `${capitalise(civ)} have ended · ${why}`,
  civAskHint: () => 'Press a number or click an answer · the clock holds at a year a second while you choose',
  savedWorldLifeEnded: (name: string, why: string) => `Life on ${name} has ended · ${why}`,
  noLongerHabitable: (name: string, why: string) => (why === '' ? `${name} is no longer habitable` : `${name} is no longer habitable · ${why}`),
  habitableWorlds: (n: number) => `${n} habitable worlds found`,
  worldsLost: (label: string | undefined, count: number, span: string, cause?: string) => worldsLostText(label, count, span, cause),
  planetarySystem: () => 'A planetary system · the habitable zone is where water stays liquid',
  temperateHabitable: () => 'A temperate world in the habitable zone · a place life could start',
  lavaWorld: () => 'A lava world is scorched by its star',
  overlayRings: () => 'Green rings mark stars with habitable worlds',
  nova: () => 'A white dwarf flares as a nova',
  novaBurst: (n: number) => `${n} novae flare`,
  novaRepeat: (n: number) => `A white dwarf flares again · ${n} novae`,
  typeIa: () => 'A white dwarf explodes as a supernova',
  remnantCollapsed: () => 'A neutron star grows past its limit and collapses into a black hole',
  tidalDisruption: (galaxy?: string) => (galaxy === undefined ? 'A black hole tears a star apart' : `A black hole tears a star apart in ${galaxy}`),
  pairBroken: () => 'A binary pair comes apart',
  pairBursts: (n: number) => `${n} binary pairs come apart`,
  firstNova: () => 'First nova',
  firstTidal: () => 'First star torn apart',
  firstBinary: () => 'First binary star',
  haloEncounter: (a: string, b: string) => `${a} and ${b} begin to merge`,
  haloMerged: (a: string, b: string) => `${a} and ${b} have merged`,
  haloSmallJoin: () => 'A small halo joins a larger one',
  holeMerge: () => 'Two black holes merge',
  holeMerges: (n: number) => `${n} black holes merge`,
  centralHolesMerge: (a?: string, b?: string) => centralMergeText(a, b),
  yourStarGiant: (text: string) => text,
  yourStarRemnant: (text: string) => text,
  yourStarSupernova: (text: string) => text,
  yourStarNova: (text: string) => text,
  yourStarAbsorbs: (text: string) => text,
  yourStarMerged: (text: string) => text,
  yourStarScattered: (text: string) => text,
  yourStarSwallowed: (text: string) => text,
  yourStarTorn: (text: string) => text,
  yourStarRunaway: (text: string) => text,
  yourStarHeart: (text: string) => text,
  yourStarLost: (text: string) => text,
  starAdopted: (name: string) => `${name} is saved · Y opens Saved`,
  closeWheelBlocked: () => 'Point at a planet or star, then keep zooming to see it up close',
  closeFirstHint: () => 'Drag to turn · Esc or Backspace steps out',
  closeFirstHintMap: () => 'Drag to turn · Esc steps out to the map',
  closeFirstHintStill: () => 'Esc steps out to the map',
  eraPeak: (since?: string) => (since === undefined ? `${ERA_TITLES.peak} · new stars form at their fastest` : `Star birth has peaked · fastest at ${since}`),
  eraWaning: (since?: string) => (since === undefined ? `${ERA_TITLES.waning} · fewer new stars each age` : `${ERA_TITLES.waning} · under half its peak since ${since}`),
  eraDim: (since?: string) => (since === undefined ? `${ERA_TITLES.dim} · the old stars grow faint, and few new ones form` : `${ERA_TITLES.dim} · under a fifth of its peak since ${since}`),
  lastStar: () => 'The last star is born · no new light will come',
  halfWorlds: () => 'Half the habitable worlds are gone · the peak is behind us',
  lastWorld: () => 'The last habitable world is gone',
  galaxyLastWorld: (name: string) => `${name} loses its last habitable world`,
  galaxyLastBirth: (name: string) => `The last star is born in ${name}`,
} as const

export type MessageKey = keyof typeof MESSAGE_TEXT

export interface Message {
  key: MessageKey
  text: string
  featured?: boolean
  where?: FocusTarget
  /* A picture before its words on the toast. */
  picture?: HTMLElement
}

export function say<K extends MessageKey>(key: K, ...args: Parameters<(typeof MESSAGE_TEXT)[K]>): Message {
  const render = MESSAGE_TEXT[key] as (...values: Parameters<(typeof MESSAGE_TEXT)[K]>) => string
  return { key, text: render(...args) }
}

const SYSTEM_LOSS_PHRASE = new Map<string, string>([
  ['engulfed', 'its star swallows them'],
  ['supernova', 'its star explodes'],
  ['swallowed', 'its star falls into a black hole'],
])

export function worldsLostText(label: string | undefined, count: number, span: string, cause: string | undefined): string {
  const subject = label === undefined || label === '' ? '' : `${label} · `
  const noun = count === 1 ? 'world' : 'worlds'
  const phrase = cause === undefined ? undefined : SYSTEM_LOSS_PHRASE.get(cause)
  const base = `${subject}${count} ${noun} lost ${span}`
  return phrase === undefined ? base : `${base} · ${phrase}`
}

export const DEATH_CLAUSE = {
  blackHole: 'collapses into a black hole',
  supernova: 'explodes as a supernova',
  neutronStar: 'becomes a pulsar',
  whiteDwarf: 'fades into a white dwarf',
  plain: 'dies',
} as const

export function planetLossMessage(name: string, cause: string | undefined): Message {
  if (cause === 'engulfed') {
    return say('planetSwallowed', name)
  }
  if (cause === 'supernova') {
    return say('planetSupernova', name)
  }
  if (cause === 'swallowed') {
    return say('planetBlackHole', name)
  }
  return say('planetLost', name)
}
