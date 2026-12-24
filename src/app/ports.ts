import type { FinalePort } from './finaleController'
import type { GalaxyNames } from './bodyRenamer'
import type { RenameSubject } from './renameSubject'
import type { SavedRef } from '../save/format'
import type { ProbeStats } from '../render/followProbe'
import type { CameraReadout } from '../ui/devReadouts'
import type { SystemSpec } from '../systems/types'
import type { BookChange } from '../names/book'
import type { CloseBody, Stop } from '../render/closeup'
import type { Message } from '../ui/messages'
import type { PageEnd } from '../ui/fate'
import type { FrameData } from '../worker/protocol'
import type { FocusTarget } from '../ui/feedTypes'
import type { GalaxyEvent } from '../galaxies/tracker'
import type { ChronicleEntry } from '../galaxies/chronicle'

export type ProbeMode = 'star' | 'planet' | 'galaxy'

export interface FramePort {
  latest(): FrameData | null
  simTime(): number
}

export interface ClockPort {
  now(): number
}

export interface CameraMotion {
  flight: string | null
  flightMs: number | null
  flightFrom: string | null
  lock: boolean
  targetScreen: [number, number] | null
}

export interface CameraPort {
  readout(): CameraReadout
  motion(): CameraMotion
  pose(): { x: number; y: number; zoom: number }
  setPose(x: number, y: number, zoom: number): void
  maxZoom(): number
  viewSize(): { width: number; height: number }
  worldToScreen(x: number, y: number): { x: number; y: number }
  systemZoom(spec: SystemSpec): number
  galaxyZoom(radius: number): number
  cancelMotion(): void
  rememberReturn(): void
  dive(): void
}

export interface PlanetSelection {
  index: number
  name: string
  moon: number | null
}

export interface SelectionPort {
  starId(): number | null
  following(): boolean
  followsBody(): boolean
  followKey(): string | null
  sun?(): number | null
  planet(): PlanetSelection | null
  selectStar(id: number): void
  selectPlanet(starId: number, planetIndex: number, name: string): void
  selectMoon(starId: number, planetIndex: number, moonIndex: number): void
  selectGalaxy(uid: number): void
  dropPlanet(): void
  followLargestGalaxy(): void
  setFollowing(on: boolean): void
}

export interface SpeedPort {
  speed(): number
  step(direction: 'faster' | 'slower'): void
}

export interface ProbePort {
  arm(wanted: number, mode: ProbeMode, from: number, resolve: (stats: ProbeStats) => void): void
}

export interface DevPorts {
  frame: FramePort
  clock: ClockPort
  camera: CameraPort
  selection: SelectionPort
  speed: SpeedPort
  probe: ProbePort
}

export interface NamingPort {
  latest(): FrameData | null
  selected(): number | null
  subject(): RenameSubject | null
  saveOnce(ref: SavedRef): boolean
  galaxies: GalaxyNames
  quiet(): boolean
  tipsOn(): boolean
  systemOf(bodyId: number): number
  galaxyNameOfBody(id: number): string | undefined
  heartTitleOf(holeId: number): string | null
  massOf(id: number): number | undefined
  pushStory(change: BookChange, body: number | null): void
  toast(messages: readonly Message[]): void
  hint(text: string): void | (() => void)
}

export interface OpeningPort extends FinalePort {
  speed(): number
  setRate(rate: number): void
  toast(messages: readonly Message[]): void
  log(messages: readonly Message[]): void
  logEnd(end: PageEnd): void
  requestSave(): void
  galaxyCount(): number
  firstGalaxy(): number | null
  visitWorld(): void
  singularityAt(): { x: number; y: number }
  zoom(): number
  maxZoom(): number
  lastTouchAt(): number
  flyPlace(x: number, y: number, reason: string, time: number | undefined, zoom: number, starId?: number): void
}

export interface CrumbPort {
  starId(): number | null
  planet(): PlanetSelection | null
  galaxyUid(): number | undefined
  galaxyNameOfSelection(): string | null
  galaxyOfStarUid(starId: number): number | undefined
  galaxyOfStarName(starId: number): string | null
  bodyTitle(starId: number): string
  /* The star of a pair the view is on (LB-137), or null. */
  sunTitle?(starId: number): string | null
  moonName(starId: number, planetIndex: number, moonIndex: number): string | null
  planetName(): string
  stop(): Stop
  resetView(): void
  selectGalaxy(uid: number): void
  dive(): void
  selectStar(id: number): void
  selectPlanet(starId: number, planetIndex: number, name: string): void
  frame(body: CloseBody): void
  toStar(): void
  /* The surface level's city (LB-133 step 5), and the step back from it to the globe. */
  city?(): string | null
  leaveCity?(): boolean
}

export interface GalaxyWatchPort {
  latest(): FrameData | null
  now(): number
  holeState(id: number): number | undefined
  blackHoleMass(id: number): number | undefined
  observed(frame: FrameData, at: number): void
  toast(messages: readonly Message[]): void
  feedGalaxies(events: readonly GalaxyEvent[]): void
  feedChronicle(entries: readonly ChronicleEntry[]): void
}

export interface FeedWiringPort {
  quiet(): boolean
  speed(): number
  focus(target: FocusTarget): void
  flushStories(): void
}
