import { gzipSync } from 'node:zlib'
import { serialize } from 'node:v8'
import { writeFileSync } from 'node:fs'
import { Kind } from '../src/sim/bodies'
import { NameBook, type BookContext } from '../src/names/book'
import { SavedBook } from '../src/app/savedBodies'
import { buildRecord, type PagePieces } from '../src/save/persist'
import { optionsFromSearch, configUniverseDefaults } from '../src/save/boot'
import { openRecord, packSave } from '../src/save/packed'
import { emptyTally } from '../src/save/away'
import type { SavedRef, SaveRecord } from '../src/save/format'
import { SimHost } from '../src/worker/simHost'
import type { FrameData } from '../src/worker/protocol'
import { recordOf, planetsOf, isLost } from '../src/features/planetSystems/record'
import type { PlanetSpec } from '../src/systems/types'
import { findHostStar } from '../src/ui/feedResolve'
import { indexOfId } from '../src/ui/selection'
import { FeedLog } from '../src/ui/feedLog'
import { Milestones } from '../src/ui/milestones'
import { ToastPolicy } from '../src/ui/toastPolicy'
import { RogueCauses } from '../src/ui/rogueCauses'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { GalaxyChronicle } from '../src/galaxies/chronicle'
import { HeartTitles } from '../src/galaxies/heartLatch'
import { HaloPairs } from '../src/galaxies/haloPairs'
import { LateBeats } from '../src/ui/lateBeats'
import { LateEras } from '../src/ui/lateEras'

const SAMPLE_EVERY = 30
const NAMES = ['Thessaly', 'Corvin', 'Ardent']

function argOf(name: string): string | undefined {
  const at = process.argv.indexOf(name)
  return at < 0 ? undefined : process.argv[at + 1]
}

const outPath = argOf('--out')
if (outPath === undefined) {
  throw new Error('usage: bun scripts/make-save-fixture.ts --out <file.v8.gz> [--seed 2] [--seconds 600]')
}
const SEED = Number(argOf('--seed') ?? 2)
const TARGET_STEPS = Math.round(Number(argOf('--seconds') ?? 600) * 30)

const options = optionsFromSearch('', configUniverseDefaults())
const host = new SimHost({
  seed: SEED,
  threads: 0,
  world: { scale: options.scale, voidContrast: options.voidContrast },
  spin: options.spin ?? undefined,
  fate: options.fate,
})
const { region } = host
host.handle({ type: 'command', command: { type: 'bang' } })

const names = new NameBook(SEED)
const view: { frame: FrameData | null } = { frame: null }
const context: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: (sysId) => (view.frame === null ? undefined : findHostStar(view.frame, sysId)),
  massOf: (id) => {
    const frame = view.frame
    if (frame === null) {
      return undefined
    }
    const index = indexOfId(frame.id, frame.count, id)
    return index < 0 ? undefined : frame.mass[index]
  },
}

function observe(): FrameData {
  const { frame } = host.snapshot(0)
  view.frame = frame
  names.apply(frame.events, context)
  names.observeFrame(frame, frame.time * 1000, context)
  return frame
}

while (region.steps < TARGET_STEPS) {
  region.step()
  if (region.steps % SAMPLE_EVERY === 0) {
    observe()
  }
}
const frame = observe()

const starIds: number[] = []
for (let i = 0; i < frame.count; i++) {
  if (frame.kind[i] === Kind.Star && names.recordOfBody(frame.id[i]) !== undefined) {
    starIds.push(frame.id[i])
  }
}
const starMass = (id: number): number => frame.mass[indexOfId(frame.id, frame.count, id)]
const withPlanets = starIds
  .filter((id) => {
    const rec = recordOf(region, id)
    return rec !== undefined && planetsOf(region, rec).length > 0
  })
  .sort((a, b) => starMass(b) - starMass(a))

if (withPlanets.length < NAMES.length) {
  throw new Error(`need ${NAMES.length} stars with planets at ${region.steps} steps, found ${withPlanets.length}`)
}

const named = withPlanets.slice(0, NAMES.length)
named.forEach((id, i) => {
  const result = names.rename(id, NAMES[i], frame.time)
  if (!result.ok) {
    throw new Error(`rename of ${id} to ${NAMES[i]} refused: ${result.reason}`)
  }
})

function livePlanet(id: number, needMoons: boolean): PlanetSpec | undefined {
  const rec = recordOf(region, id)
  if (rec === undefined) {
    return undefined
  }
  return planetsOf(region, rec).find((p) => !isLost(rec, p) && (!needMoons || p.moons.length > 0))
}

const starA = withPlanets[NAMES.length]
const starB = named.find((id) => livePlanet(id, false) !== undefined)
const moonHost = named.find((id) => livePlanet(id, true) !== undefined)
if (starB === undefined || moonHost === undefined) {
  throw new Error('no named stars with a live planet and a live moon-bearing planet')
}
const planetB = livePlanet(starB, false)!
const moonPlanet = livePlanet(moonHost, true)!

const refs: SavedRef[] = [
  { kind: 'star', id: starA },
  { kind: 'planet', id: starB, planet: planetB.index },
  { kind: 'moon', id: moonHost, planet: moonPlanet.index, moon: 0 },
]
const book = new SavedBook(() => names.adopted().map((rec) => rec.body).filter((id): id is number => id !== null))
for (const ref of refs) {
  book.toggle(ref)
}

const pieces: PagePieces = {
  names: names.exportState(),
  feed: new FeedLog().exportState(),
  galaxies: new GalaxyTracker(SEED).exportState(),
  chronicle: new GalaxyChronicle().toJSON(),
  milestones: new Milestones(() => undefined).exportState(),
  toasts: new ToastPolicy().exportState(),
  rogueCauses: new RogueCauses().exportState(),
  heartTitles: new HeartTitles().exportState(),
  haloPairs: new HaloPairs().exportState(),
  lateStory: { eras: new LateEras().exportState(), births: 0, worldSeen: false, light: 1, lightAtWaning: null, lastTime: null, beats: new LateBeats().exportState() },
  outsideZone: [],
  saved: book.exportState(),
  view: { x: 0, y: 0, zoom: 1, speed: 1, selectedBody: null, following: false },
}

const latest = observe()
const save = host.takeSave(0)
const record: SaveRecord = await openRecord(buildRecord({
  seed: SEED,
  options,
  savedAt: Date.now(),
  save: packSave(save),
  frame: latest,
  isHabitable: () => false,
  yourStars: names.adopted().filter((rec) => rec.ended === undefined).length,
  galaxies: 0,
  pendingFeed: [],
  page: pieces,
  away: emptyTally(region.time),
  lastSeen: { steps: region.steps, simTime: region.time, wallMs: 0 },
}))

const bytes = gzipSync(serialize(record))
writeFileSync(outPath, bytes)

const kinds: Record<string, number> = {}
for (let i = 0; i < latest.count; i++) {
  const name = String(latest.kind[i])
  kinds[name] = (kinds[name] ?? 0) + 1
}
const planetRows = record.snapshot.components.planetSystems?.length ?? 0
console.log(
  JSON.stringify({
    out: outPath,
    gzipBytes: bytes.length,
    steps: record.steps,
    simTime: record.summary.simTime,
    bodies: latest.count,
    kindCounts: kinds,
    stars: record.summary.stars,
    planetSystemRows: planetRows,
    names: record.page.names.records.filter((rec) => rec.given !== undefined).map((rec) => rec.given),
    nameRecords: record.page.names.records.length,
    saved: record.page.saved,
    fingerprint: record.fingerprint,
    rules: record.rules,
    key: record.key,
  }),
)
