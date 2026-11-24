import { Kind } from '../sim/bodies'

export interface KindCounts {
  stars: number
  gas: number
  dark: number
  remnants: number
}

export interface HoleFacts {
  mass: number
  stellarMass: number
}

export interface GalaxyInput {
  uid: number
  name: string
  count: number
  type: string
  hole: HoleFacts | undefined
  worldX: number
  worldY: number
  screenX: number
  screenY: number
  radiusPx: number
  outlined: boolean
  labelShown: boolean
  key?: number
}

export interface GalaxyRow {
  id: number
  key?: number
  name: string
  stars: number
  type: string
  holeShare: number | null
  x: number
  y: number
  worldX: number
  worldY: number
  radiusPx: number
  outlined: boolean
  labelShown: boolean
}

export interface CameraReadout {
  x: number
  y: number
  zoom: number
  following: boolean
  followId: number | null
  followKind: 'body' | 'galaxy' | null
  mode: string
}

export interface CameraInput {
  x: number
  y: number
  zoom: number
  stop: string
  bodyFollow: boolean
  bodyId: number | null
  galaxyFollow: boolean
  galaxyUid: number | null
}

export function cameraReadoutOf(input: CameraInput): CameraReadout {
  const following = input.bodyFollow || input.galaxyFollow
  const followKind = input.bodyFollow ? 'body' : input.galaxyFollow ? 'galaxy' : null
  return {
    x: input.x,
    y: input.y,
    zoom: input.zoom,
    following,
    followId: followKind === 'body' ? input.bodyId : followKind === 'galaxy' ? input.galaxyUid : null,
    followKind,
    mode: input.stop,
  }
}

export interface HudNode {
  hidden: boolean | string
  textContent: string | null
}

export function hudLinesOf(nodes: readonly HudNode[]): string[] {
  return nodes.filter((node) => !node.hidden).map((node) => node.textContent ?? '')
}

export interface FrameSource {
  time: number
  epoch: string
  scale: number
  hubble: number
  period: number
  originX: number
  originY: number
  fateEnd: string | null
  count: number
  kind: ArrayLike<number>
}

export interface FrameReadout {
  time: number
  epoch: string
  scale: number
  hubble: number
  period: number
  originX: number
  originY: number
  fateEnd: string | null
  bodies: number
  kinds: KindCounts
}

export function kindCounts(kind: ArrayLike<number>, count: number): KindCounts {
  const out: KindCounts = { stars: 0, gas: 0, dark: 0, remnants: 0 }
  for (let i = 0; i < count; i++) {
    const k = kind[i]
    if (k === Kind.Star) {
      out.stars++
    } else if (k === Kind.Dust) {
      out.gas++
    } else if (k === Kind.DarkMatter) {
      out.dark++
    } else if (k === Kind.WhiteDwarf || k === Kind.NeutronStar) {
      out.remnants++
    }
  }
  return out
}

export function fieldShare(kind: ArrayLike<number>, ids: ArrayLike<number>, count: number, memberSets: readonly ReadonlySet<number>[]): number | null {
  const inGalaxy = new Set<number>()
  for (const members of memberSets) {
    for (const id of members) {
      inGalaxy.add(id)
    }
  }
  let all = 0
  let inside = 0
  for (let i = 0; i < count; i++) {
    if (kind[i] !== Kind.Star) {
      continue
    }
    all++
    if (inGalaxy.has(ids[i])) {
      inside++
    }
  }
  return all === 0 ? null : 1 - inside / all
}

export function holeShareOf(hole: HoleFacts | undefined): number | null {
  return hole === undefined || !(hole.stellarMass > 0) ? null : hole.mass / hole.stellarMass
}

export function galaxyRow(input: GalaxyInput): GalaxyRow {
  return {
    id: input.uid,
    ...(input.key === undefined ? {} : { key: input.key }),
    name: input.name,
    stars: input.count,
    type: input.type,
    holeShare: holeShareOf(input.hole),
    x: input.screenX,
    y: input.screenY,
    worldX: input.worldX,
    worldY: input.worldY,
    radiusPx: input.radiusPx,
    outlined: input.outlined,
    labelShown: input.labelShown,
  }
}

export function frameReadout(source: FrameSource): FrameReadout {
  return {
    time: source.time,
    epoch: source.epoch,
    scale: source.scale,
    hubble: source.hubble,
    period: source.period,
    originX: source.originX,
    originY: source.originY,
    fateEnd: source.fateEnd,
    bodies: source.count,
    kinds: kindCounts(source.kind, source.count),
  }
}
