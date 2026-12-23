import type { StoryKind as BookKind } from '../../names/bookTypes'
import type { MessageKey } from '../messages'
import type { BurstKey, PinKey, SubjectKind } from '../feedTypes'

/* The story's scenes (LB-134): one small picture for each kind of event. */
export const STORY_SCENES = [
  'bang', 'star', 'ignite', 'metal', 'giant', 'dwarf', 'flare', 'nova', 'pulsar', 'kilonova', 'collide', 'pair', 'runaway',
  'hole', 'jet', 'torn', 'holesMerge',
  'forms', 'disc', 'merge', 'quasar', 'peak', 'waning', 'dim', 'last', 'crunch', 'rip', 'freeze',
  'world', 'rocky', 'leftZone', 'lifeEnds', 'gone', 'rogue', 'impact', 'halfWorlds', 'lastWorld',
  'life', 'minds', 'starfarers', 'contact', 'swarm', 'united', 'choice', 'war', 'lost',
] as const

export type StoryScene = (typeof STORY_SCENES)[number]

export const PIN_SCENE: Readonly<Record<PinKey, StoryScene>> = {
  starBorn: 'ignite', supernova: 'nova', galaxyFormed: 'forms', centralMerge: 'holesMerge', habitableWorld: 'world', metalRich: 'metal', rockyWorld: 'rocky',
  firstLife: 'life', firstMinds: 'minds', firstDisc: 'disc', firstMerger: 'merge', firstQuasar: 'quasar', firstKilonova: 'kilonova', firstNova: 'flare', firstTidal: 'torn', firstGiant: 'giant',
  eraPeak: 'peak', eraWaning: 'waning', eraDim: 'dim', lastStar: 'last', halfWorlds: 'halfWorlds', lastWorld: 'lastWorld', endCrunch: 'crunch', endRip: 'rip', endFreeze: 'freeze',
  firstStarfarers: 'starfarers', firstContact: 'contact', firstMegastructure: 'swarm', galaxyUnited: 'united', firstCivLost: 'lost',
}

export const BURST_SCENE: Readonly<Record<BurstKey, StoryScene>> = { starBorn: 'ignite', jet: 'jet', cap: 'ignite', nova: 'flare', pair: 'pair', hole: 'holesMerge', world: 'world' }

export const SUBJECT_SCENE: Readonly<Record<SubjectKind, StoryScene>> = { star: 'star', planet: 'world', system: 'world', galaxy: 'forms', rogue: 'rogue', none: 'star' }

/* What happened to a saved star, by the kind its name book gives the moment. */
export const BOOK_SCENE: Readonly<Record<BookKind, StoryScene>> = {
  adopted: 'star', giant: 'giant', whiteDwarf: 'dwarf', neutronStar: 'pulsar', blackHole: 'hole', supernova: 'nova', absorbed: 'collide', nova: 'flare', pairSplit: 'pair', heart: 'quasar',
  mergedInto: 'collide', scattered: 'collide', swallowed: 'hole', torn: 'torn', typeIa: 'nova', lost: 'runaway',
}

export const MESSAGE_SCENE: Readonly<Partial<Record<MessageKey, StoryScene>>> = {
  bang: 'bang', inflationEnd: 'bang', fateTurnaround: 'crunch', fateRipGalaxies: 'rip', fateRipSystems: 'rip',
  savedWorldLeft: 'leftZone', savedWorldBack: 'world',
}
