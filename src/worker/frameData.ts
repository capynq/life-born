import { actsFrame } from '../features/acts/frame'
import { handFrame } from '../features/hand/frame'
import { BINARY_COMPONENT, pairFrameOf } from '../features/binaries'
import { bangEpoch } from '../features/bang'
import { COSMOS_ID, cosmosState } from '../features/cosmos'
import { dustCap } from '../features/dustCap'
import { fateEndOf } from '../features/fate'
import { haloFrame } from '../features/halos'
import { galaxyFrame } from '../features/galaxyRecords'
import { civFrame } from '../features/civs'
import { emptySwarmTables, swarmFrame } from '../features/civs/swarmFrame'
import { emptyWorldTables, worldFrame } from '../features/worlds'
import { emptyImpactTables } from './impactTables'
import { emptySysTripTables } from './sysTripsTables'
import { lifeFrame } from '../features/life'
import { formingBits, NO_ROGUE, recordOf } from '../features/planetSystems'
import { fillHoleStates } from '../features/smbh'
import { fuelOf } from '../features/stellarFuel'
import { metalLedger, metalsOn, relZ } from '../features/metals'
import { fillSpinColumns } from './frameSpin'
import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'
import type { FrameData } from './protocol'

type FrameArrays = Pick<
  FrameData,
  | 'id'
  | 'kind'
  | 'x'
  | 'y'
  | 'vx'
  | 'vy'
  | 'radius'
  | 'mass'
  | 'flags'
  | 'age'
  | 'life'
  | 'sysId'
  | 'sysMask'
  | 'sysCut'
  | 'sysForming'
  | 'z'
  | 'sysBarren'
  | 'sysTraits'
  | 'sysCeiling'
  | 'originMass'
  | 'sysHit'
  | 'sysBornAt'
  | 'rogueIdx'
  | 'pairStage'
  | 'pairMassA'
  | 'pairMassB'
  | 'pairSep'
  | 'holeState'
  | 'rot'
  | 'rotAge'
  | 'feed'
  | 'holeJet'
  | 'progenitor'
>

export function nextPowerOfTwo(n: number): number {
  let capacity = 1
  while (capacity < n) {
    capacity *= 2
  }
  return capacity
}

export function allocateArrays(capacity: number): FrameArrays {
  return {
    id: new Uint32Array(capacity),
    kind: new Uint8Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
    radius: new Float32Array(capacity),
    mass: new Float32Array(capacity),
    flags: new Uint8Array(capacity),
    age: new Float32Array(capacity),
    life: new Float32Array(capacity),
    sysId: new Int32Array(capacity),
    sysMask: new Uint32Array(capacity),
    sysCut: new Float32Array(capacity),
    sysForming: new Uint16Array(capacity),
    z: new Float32Array(capacity),
    sysBarren: new Uint8Array(capacity),
    sysTraits: new Uint16Array(capacity),
    sysCeiling: new Float32Array(capacity),
    originMass: new Float32Array(capacity),
    sysHit: new Uint32Array(capacity),
    sysBornAt: new Float32Array(capacity),
    rogueIdx: new Uint8Array(capacity),
    pairStage: new Uint8Array(capacity),
    pairMassA: new Float32Array(capacity),
    pairMassB: new Float32Array(capacity),
    pairSep: new Float32Array(capacity),
    holeState: new Uint8Array(capacity),
    rot: new Float32Array(capacity),
    rotAge: new Float32Array(capacity),
    feed: new Float32Array(capacity),
    holeJet: new Uint8Array(capacity),
    progenitor: new Float32Array(capacity),
  }
}

export function allocateFrame(capacity: number): FrameData {
  return {
    time: 0,
    epochTime: 0,
    steps: 0,
    epoch: 'singularity',
    speed: 0,
    effectiveSpeed: 0,
    worldYear: 0,
    paceScale: 1,
    dustCount: 0,
    dustCap: 0,
    period: 0,
    originX: 0,
    originY: 0,
    hubble: 0,
    scale: 1,
    fateEnd: null,
    count: 0,
    events: [],
    halos: new Float32Array(0),
    galaxies: new Float32Array(0),
    lifeRows: new Float64Array(0),
    civRows: new Float64Array(0),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: new Float64Array(0),
    civShips: new Float64Array(0),
    ...emptySwarmTables(),
    hand: new Float64Array(0),
    acts: new Float64Array(0),
    runTo: -1,
    runFrom: 0,
    ...emptyWorldTables(),
    ...emptyImpactTables(),
    ...emptySysTripTables(),
    ...allocateArrays(capacity),
  }
}

export function fillFrame(region: Region, frame: FrameData): void {
  const { bodies } = region
  const n = bodies.count
  frame.count = n
  frame.id.set(bodies.id.subarray(0, n))
  frame.kind.set(bodies.kind.subarray(0, n))
  frame.x.set(bodies.x.subarray(0, n))
  frame.y.set(bodies.y.subarray(0, n))
  frame.vx.set(bodies.vx.subarray(0, n))
  frame.vy.set(bodies.vy.subarray(0, n))
  frame.radius.set(bodies.radius.subarray(0, n))
  frame.mass.set(bodies.mass.subarray(0, n))
  frame.pairStage.fill(0, 0, n)
  frame.pairMassA.fill(0, 0, n)
  frame.pairMassB.fill(0, 0, n)
  frame.pairSep.fill(0, 0, n)
  frame.holeState.fill(0, 0, n)
  fillHoleStates(region, frame.holeState)
  fillSpinColumns(region, frame)
  frame.halos = haloFrame(region)
  frame.galaxies = galaxyFrame(region)
  frame.lifeRows = lifeFrame(region)
  Object.assign(frame, civFrame(region))
  Object.assign(frame, swarmFrame(region))
  frame.hand = handFrame(region)
  frame.acts = actsFrame(region)
  Object.assign(frame, worldFrame(region))
  if (region.hasComponent(BINARY_COMPONENT)) {
    for (let i = 0; i < n; i++) {
      const pair = pairFrameOf(region, bodies.id[i])
      if (pair !== undefined) {
        frame.pairStage[i] = pair.stage
        frame.pairMassA[i] = pair.mA
        frame.pairMassB[i] = pair.mB
        frame.pairSep[i] = pair.sep
      }
    }
  }
  frame.flags.set(bodies.flags.subarray(0, n))
  frame.progenitor.set(bodies.progenitor.subarray(0, n))
  frame.age.set(bodies.age.subarray(0, n))
  let dust = 0
  const ledger = metalsOn(region) ? metalLedger(region) : null
  for (let i = 0; i < n; i++) {
    if (frame.kind[i] === Kind.Dust) {
      dust++
    }
    frame.life[i] = frame.kind[i] === Kind.Star ? fuelOf(region, bodies.id[i]) : 0
    const record = recordOf(region, bodies.id[i])
    frame.sysId[i] = record === undefined ? -1 : record.sysId
    frame.sysMask[i] = record === undefined ? 0 : record.mask
    frame.sysCut[i] = record === undefined ? 0 : record.cut
    frame.sysForming[i] = record === undefined ? 0 : formingBits(region, record)
    frame.z[i] = record?.bornZ ?? relZ(region, i, ledger)
    frame.sysBarren[i] = record === undefined ? 0 : (record.barren ?? 0) & 0xff
    frame.sysTraits[i] = record?.traits ?? 0
    frame.sysCeiling[i] = record?.ceiling ?? 0
    frame.originMass[i] = record?.originMass ?? 0
    frame.sysHit[i] = record?.hit ?? 0
    frame.sysBornAt[i] = record?.bornAt ?? record?.originBornAt ?? -1
    frame.rogueIdx[i] = record === undefined ? NO_ROGUE : record.rogueIdx
  }
  frame.dustCount = dust
  frame.dustCap = dustCap(region)
  fillBox(region, frame)
}

function fillBox(region: Region, frame: FrameData): void {
  frame.period = 0
  frame.originX = 0
  frame.originY = 0
  frame.hubble = 0
  frame.scale = 1
  frame.fateEnd = fateEndOf(region)
  if (!region.installed.includes(COSMOS_ID) || bangEpoch(region) !== 'cosmos') {
    return
  }
  const box = cosmosState(region).box
  frame.period = box.size
  frame.originX = box.lowX
  frame.originY = box.lowY
  frame.hubble = region.cosmic?.hubble(region.epochTime()) ?? 0
  frame.scale = region.cosmic?.scale(region.epochTime()) ?? 1
}
