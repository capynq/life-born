import type { ClusterFinder } from './cluster'
import type { Identity } from './names'
import type { MorphTrack } from './morphology'
import type { Galaxy } from './trackerTypes'
import type { HeldJoin } from './trackerMatch'

interface SerialGalaxy extends Omit<Galaxy, 'members'> {
  members: number[]
}

interface SerialJoin {
  winnerUid: number
  into: string
  absorbed: SerialGalaxy
  major: boolean
  quietSince: number
  quietRun: number
}

export interface GalaxyTrackerState {
  galaxies: SerialGalaxy[]
  held: SerialJoin[]
  born: [number, { time: number; run: number }][]
  births?: [number, number][]
  run: number
  loud: number[]
  settled: [number, number][]
  initial: number[]
  started: boolean
  lastTime: number | null
  rewindCount: number
  nextUid: number
  haloNames: [number, Identity][]
  covering: [number, number][]
  morphs?: [number, MorphTrack][]
  autoNames?: [number, string][]
  aliases?: [string, number][]
  keyNames?: [number, KeyName][]
  merged?: [number, number][]
}

export interface KeyName extends Identity {
  auto?: string
}

export function serialGalaxy(g: Galaxy): SerialGalaxy {
  return { ...g, members: [...g.members] }
}

export function galaxyOfSerial(g: SerialGalaxy): Galaxy {
  return { ...g, members: new Set(g.members) }
}

export interface TrackerStore {
  finder: ClusterFinder
  galaxies: Galaxy[]
  held: HeldJoin[]
  born: Map<number, { time: number; run: number }>
  firstBirth: Map<number, number>
  run: number
  loud: Set<number>
  settled: Map<number, number>
  initial: Set<number>
  started: boolean
  lastRunMs: number
  lastTime: number
  lastRunSim: number
  rewindCount: number
  nextUid: number
  haloNames: Map<number, Identity>
  covering: Map<number, number>
  morphs: Map<number, MorphTrack>
  autoNames: Map<number, string>
  aliases: Map<string, number>
  keyNames: Map<number, KeyName>
  merged: Map<number, number>
  liveKeys: ReadonlySet<number>
  worldSeed: number
  runSimStep: number
}
