import { SMBH } from '../config'
import type { SimEvent } from '../engine/events'
import { followHeir } from '../galaxies/follow'
import { centralHoleFacts, type CentralHoleFacts } from '../galaxies/centralHole'
import { GalaxyChronicle, chronicleRows, restoredChronicle, type ChronicleEntry, type ChronicleView, type ChronicleWind, type GalaxyChronicleState, type HoleOf } from '../galaxies/chronicle'
import { HaloPairs, type HaloPairsState } from '../galaxies/haloPairs'
import { HeartTitles, type HeartTitlesState } from '../galaxies/heartLatch'
import { HOLE_CAPPED, haloHintsOf, haloRowsOf, isCentralHoleState, type HaloRow } from '../galaxies/haloRows'
import { LiveMeasure, emptyLive, type LiveGalaxy } from '../galaxies/measure'
import { GalaxyMetals, type MetalBands } from '../galaxies/metalBands'
import { ghzRingOf, type GhzRing } from '../render/ghzRing'
import type { AvoidRect, GalaxyLabel } from '../galaxies/labels'
import { settleStarGalaxy, type GalaxyHold } from '../galaxies/starGalaxy'
import { GalaxyTracker, type Galaxy, type GalaxyTrackerState } from '../galaxies/tracker'
import { galaxyRowsOf, type GalaxyRow } from '../features/galaxyRecords/frame'
import { HOLE_STATE } from '../features/smbh'
import type { CosmicClock } from '../ui/timeScale'
import { galaxyHistory, type GalaxyHistory, type HaloFacts } from '../ui/describe'
import type { OnceKeys } from '../ui/onceKeys'
import { GalaxyFirstToasts, GalaxyToasts } from '../ui/galaxyToasts'
import type { FocusTarget } from '../ui/feedTypes'
import { GalaxySpots, type FirstGalaxy, type GalaxyPing } from './galaxySpots'
import type { FrameData } from '../worker/protocol'
import type { GalaxyWatchPort } from './ports'
import { TOP_PANELS } from './topPanels.constants'

const WIND_BUFFER = 256
const AVOID_REFRESH_MS = 500
const NOTE_BUFFER = 16
const EMPTY_MEMBERS: ReadonlySet<number> = new Set<number>()
export const MISS_GRACE_MS = 500

export interface GalaxySel {
  uid: number
  name: string
  members: ReadonlySet<number>
  following: boolean
}

export type GalaxyLost = { kind: 'rewound' } | { kind: 'dissolved'; name: string }

export interface GalaxyTrack {
  tracked: Galaxy | undefined
  lost: GalaxyLost | null
}

export interface GalaxyWatchDeps {
  seed: number
  ui: HTMLElement
  onces: OnceKeys
  haloPairs: HaloPairsState | undefined
  heartTitles: HeartTitlesState | undefined
  port: GalaxyWatchPort
}

interface HistoryKey {
  uid: number
  rev: number
  epoch: number
  value: GalaxyHistory | undefined
}

/* Where the top panels stand, in the labels' own pixels: a centred panel is moved by a transform, which the offsets do not see. */
function panelRects(ui: HTMLElement): AvoidRect[] {
  const origin = ui.getBoundingClientRect()
  return TOP_PANELS.flatMap((selector) => {
    const panel = ui.querySelector<HTMLElement>(selector)
    const box = panel === null || panel.hidden ? null : panel.getBoundingClientRect()
    return box === null || box.width === 0 ? [] : [{ x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height }]
  })
}

export class GalaxyWatch {
  readonly tracker: GalaxyTracker
  readonly labelList: GalaxyLabel[] = []
  private readonly deps: GalaxyWatchDeps
  private readonly spots: GalaxySpots
  private readonly measure: LiveMeasure
  private readonly live: LiveGalaxy = emptyLive()
  private readonly haloPairs: HaloPairs
  private readonly heartTitles: HeartTitles
  private readonly toasts: GalaxyToasts
  private readonly firsts: GalaxyFirstToasts
  private chronicle = new GalaxyChronicle()
  private chronicleRev = 0
  private winds: ChronicleWind[] = []
  private historyKey: HistoryKey | null = null
  private avoidRects: AvoidRect[] = []
  private avoidAt = Number.NEGATIVE_INFINITY
  private seenRewinds = 0
  private missingSince: number | null = null
  private selection: GalaxySel | null = null
  private current: LiveGalaxy | null = null
  private starHold: { starId: number; hold: GalaxyHold | null } | null = null
  private notes: { uid: number; time: number }[] = []
  private newestBorn: number | null = null
  private readonly metals = new GalaxyMetals()

  constructor(deps: GalaxyWatchDeps) {
    this.deps = deps
    this.tracker = new GalaxyTracker(deps.seed)
    this.spots = new GalaxySpots(this.tracker)
    this.measure = new LiveMeasure(deps.seed)
    this.haloPairs = new HaloPairs(deps.haloPairs)
    this.heartTitles = new HeartTitles(deps.heartTitles)
    this.toasts = new GalaxyToasts(deps.onces)
    this.firsts = new GalaxyFirstToasts(deps.onces)
  }

  habitableSlotsOf = (starId: number): readonly number[] => this.measure.habitableSlotsOf(starId)

  get sel(): Readonly<GalaxySel> | null {
    return this.selection
  }

  /* The one write of the galaxy follow flag; SelectionControl, the owner of what is selected and followed, is its only caller. */
  setFollowing(on: boolean): void {
    if (this.selection !== null) {
      this.selection.following = on
    }
  }

  get established(): boolean {
    return this.tracker.established
  }

  restore(page: { galaxies?: GalaxyTrackerState; chronicle?: GalaxyChronicleState }): void {
    if (page.galaxies !== undefined) {
      this.tracker.importState(page.galaxies)
      this.spots.settleRestored()
    }
    this.chronicle = restoredChronicle(page.chronicle)
    this.chronicleRev++
  }

  chronicleState(): GalaxyChronicleState {
    return this.chronicle.toJSON()
  }

  haloPairsState(): HaloPairsState {
    return this.haloPairs.exportState()
  }

  heartTitlesState(): HeartTitlesState {
    return this.heartTitles.exportState()
  }

  chronicleView(uid: number): ChronicleView | undefined {
    return this.chronicle.view(uid)
  }

  select(uid: number): void {
    const picked = this.tracker.find(uid)
    this.selection = { uid, name: picked?.name ?? '', members: picked?.members ?? new Set<number>(), following: false }
  }

  drop(): void {
    this.selection = null
  }

  /* Names a galaxy (empty text gives its own name back); the selection's copy of the name follows. */
  renameGalaxy(uid: number, text: string): void {
    if (this.tracker.rename(uid, text) && this.selection !== null && this.selection.uid === uid) {
      this.selection.name = this.tracker.find(uid)?.name ?? this.selection.name
    }
  }

  /* The lowercase names of the other galaxies, which a galaxy may not take. */
  otherNames(uid: number): string[] {
    return this.tracker.list.filter((g) => g.uid !== uid).map((g) => g.name.toLowerCase())
  }

  selected(): Galaxy | undefined {
    return this.selection === null ? undefined : this.tracker.find(this.selection.uid)
  }

  readout(): LiveGalaxy | null {
    return this.current
  }

  /* The sim's record of the galaxy a page galaxy is linked to, once it has one. */
  recordOf(uid: number): GalaxyRow | undefined {
    const key = this.tracker.keyOf(uid)
    const frame = this.deps.port.latest()
    return key === undefined || !frame ? undefined : galaxyRowsOf(frame.galaxies).find((row) => row.key === key)
  }

  noteEvent(event: SimEvent): void {
    if (event.type === 'halosMerged') {
      this.tracker.noteMerge(event.lostUid, event.keepUid)
    }
    if (event.type === 'haloEncounter' || event.type === 'halosMerged') {
      const a = event.type === 'haloEncounter' ? event.aUid : event.keepUid
      const b = event.type === 'haloEncounter' ? event.bUid : event.lostUid
      const nameA = this.tracker.haloName(a)
      const nameB = this.tracker.haloName(b)
      if (nameA !== undefined && nameB !== undefined) {
        this.haloPairs.note(nameA, nameB, event.time)
      }
    }
  }

  noteWind(hole: number, time: number): void {
    this.winds.push({ hole, time })
    if (this.winds.length > WIND_BUFFER) {
      this.winds.shift()
    }
  }

  onFrame(frame: FrameData, at: number, haloRows: readonly HaloRow[]): void {
    const port = this.deps.port
    const observed = this.tracker.observe(frame, frame.time, at, haloHintsOf(haloRows), new Set(galaxyRowsOf(frame.galaxies).map((row) => row.key)))
    if (observed === null) {
      return
    }
    port.observed(frame, at)
    this.metals.notePass()
    const galaxyEvents = this.haloPairs.filter(observed, frame.time, haloRows.length > 0)
    const followedGone = this.selection !== null && this.selected() === undefined
    const shown = followedGone ? galaxyEvents.filter((e) => !(e.type === 'dispersed' && e.name === this.selection?.name)) : galaxyEvents
    this.spots.note(galaxyEvents, at)
    const batch = this.spots.takeFirstBatch()
    const first = batch === null ? undefined : { name: this.tracker.find(batch.uid)?.name ?? '', more: batch.count - 1 }
    port.toast(this.toasts.observe(shown, at, this.placeOfName(frame.time), first))
    port.feedGalaxies(batch === null ? galaxyEvents : galaxyEvents.map((e) => (e.type === 'formed' && e.name === first?.name ? { ...e, batch: batch.count } : e)))
    const entries = this.chronicle.observe(frame.time, chronicleRows(this.tracker.list, (uid) => this.holeOfCovering(uid, haloRows)), observed, this.winds)
    this.winds = []
    this.noteEntries(entries)
    this.chronicleRev++
    port.feedChronicle(entries)
    port.toast(this.firsts.observe(entries, at, (uid) => this.placeOfUid(uid, frame.time)))
  }

  takePings(): GalaxyPing[] {
    return this.spots.takePings()
  }

  firstFresh(): FirstGalaxy | null {
    return this.spots.firstFresh()
  }

  firstUid(): number | null {
    return this.spots.firstUid()
  }

  firstGroup(): number {
    return this.spots.firstGroup()
  }

  private placeOfName(time: number): (name: string) => FocusTarget | undefined {
    return (name) => this.placeOf(this.tracker.byName(name), time)
  }

  private placeOfUid(uid: number, time: number): FocusTarget | undefined {
    return this.placeOf(this.tracker.find(uid), time)
  }

  private placeOf(galaxy: Galaxy | undefined, time: number): FocusTarget | undefined {
    return galaxy === undefined ? undefined : { subject: { kind: 'galaxy', id: galaxy.uid, uid: galaxy.uid }, x: galaxy.cx, y: galaxy.cy, time }
  }

  notableUids(simTime: number, windowS: number): number[] {
    return this.notes.filter((n) => simTime - n.time <= windowS).reverse().map((n) => n.uid)
  }

  youngestUid(): number | null {
    return this.newestBorn
  }

  private noteEntries(entries: readonly ChronicleEntry[]): void {
    for (const entry of entries) {
      if (entry.kind === 'born') {
        this.newestBorn = entry.uid
      } else if (entry.kind === 'merge' || entry.kind === 'burst' || (entry.kind === 'core' && entry.awake)) {
        this.notes.push({ uid: entry.uid, time: entry.time })
        if (this.notes.length > NOTE_BUFFER) {
          this.notes.shift()
        }
      }
    }
  }

  track(frame: FrameData | null, at: number): GalaxyTrack {
    const rewound = this.seenRewinds !== this.tracker.rewinds
    this.seenRewinds = this.tracker.rewinds
    let tracked = this.selected()
    let lost: GalaxyLost | null = null
    const sel = this.selection
    if (sel !== null && tracked === undefined) {
      const heir = followHeir(sel.members, this.tracker.list)
      if (heir !== undefined) {
        sel.uid = heir.uid
        sel.name = heir.name
        tracked = heir
      } else if (rewound) {
        this.missingSince = null
        lost = { kind: 'rewound' }
      } else {
        if (this.missingSince === null) {
          this.missingSince = at
        }
        if (at - this.missingSince >= MISS_GRACE_MS) {
          lost = { kind: 'dissolved', name: sel.name }
          this.missingSince = null
        }
      }
    } else {
      this.missingSince = null
    }
    if (sel !== null && tracked !== undefined) {
      sel.members = tracked.members
      sel.name = tracked.name
    }
    this.current = frame && tracked !== undefined ? this.measure.measure(frame, tracked.members, this.live) : null
    if (this.current !== null && frame && tracked !== undefined) {
      this.current.age = this.tracker.ageOf(tracked.uid, frame.time) ?? this.current.age
    }
    if (frame) {
      this.metals.update(frame, this.current === null ? undefined : tracked?.uid, tracked?.members ?? EMPTY_MEMBERS, this.current?.x ?? 0, this.current?.y ?? 0)
    }
    return { tracked, lost }
  }

  metalsOf(galaxyUid: number): MetalBands | null {
    return this.metals.of(galaxyUid)
  }

  ghzRing(galaxyUid: number, live: LiveGalaxy, period: number): GhzRing | undefined {
    return ghzRingOf(this.metals.of(galaxyUid), live.x, live.y, period)
  }

  haloRow(galaxyUid: number): HaloRow | undefined {
    const haloUid = this.tracker.coveringHalo(galaxyUid)
    const frame = this.deps.port.latest()
    return haloUid === undefined || !frame ? undefined : haloRowsOf(frame.halos).find((r) => r.uid === haloUid)
  }

  haloFacts(galaxyUid: number): HaloFacts | undefined {
    const row = this.haloRow(galaxyUid)
    return row === undefined ? undefined : { mass: row.mass, stellarMass: row.stellarMass }
  }

  holeFacts(galaxy: Galaxy, live: Pick<LiveGalaxy, 'stellarMass'>): CentralHoleFacts | undefined {
    const frame = this.deps.port.latest()
    if (!frame) {
      return undefined
    }
    const row = this.haloRow(galaxy.uid)
    if (row !== undefined) {
      const mass = row.centralHoleId < 0 ? undefined : this.deps.port.blackHoleMass(row.centralHoleId)
      const full = row.centralHoleId >= 0 && this.deps.port.holeState(row.centralHoleId) === HOLE_CAPPED
      return mass === undefined ? undefined : { mass, stellarMass: live.stellarMass, full }
    }
    return centralHoleFacts(frame, galaxy, live.stellarMass)
  }

  historyOf(uid: number, clock: CosmicClock): GalaxyHistory | undefined {
    const key = this.historyKey
    if (key !== null && key.uid === uid && key.rev === this.chronicleRev && key.epoch === clock.epochTime) {
      return key.value
    }
    const view = this.chronicle.view(uid)
    const built = view === undefined ? undefined : galaxyHistory(view, clock)
    const value = built !== undefined && view?.type !== this.tracker.find(uid)?.morph ? { ...built, since: undefined, sinceAge: undefined } : built
    this.historyKey = { uid, rev: this.chronicleRev, epoch: clock.epochTime, value }
    return value
  }

  heartTitle(holeId: number): string | null {
    const galaxy = this.tracker.list.find((g) => g.members.has(holeId))
    if (galaxy === undefined || galaxy.name === '') {
      return null
    }
    const row = this.haloRow(galaxy.uid)
    const central = (row !== undefined && row.centralHoleId === holeId) || isCentralHoleState(this.deps.port.holeState(holeId))
    const frame = this.deps.port.latest()
    const census = frame ? Math.floor(frame.time * SMBH.censusHz) : Number.NaN
    return this.heartTitles.observe(holeId, central, census) ? `Heart of ${galaxy.name}` : null
  }

  ofStar(starId: number): GalaxyHold | null {
    const held = this.starHold !== null && this.starHold.starId === starId ? this.starHold.hold : null
    const hold = settleStarGalaxy(
      this.tracker.list.filter((galaxy) => galaxy.members.has(starId)),
      held,
      this.deps.port.now(),
    )
    this.starHold = { starId, hold }
    return hold
  }

  avoid(at: number): AvoidRect[] {
    if (at - this.avoidAt < AVOID_REFRESH_MS) {
      return this.avoidRects
    }
    this.avoidAt = at
    this.avoidRects = panelRects(this.deps.ui)
    return this.avoidRects
  }

  private holeOfCovering(uid: number, rows: readonly HaloRow[]): HoleOf | undefined {
    const haloUid = this.tracker.coveringHalo(uid)
    const row = haloUid === undefined ? undefined : rows.find((r) => r.uid === haloUid)
    if (row === undefined || row.centralHoleId < 0) {
      return undefined
    }
    return { hole: row.centralHoleId, state: this.deps.port.holeState(row.centralHoleId) ?? HOLE_STATE.none }
  }
}
