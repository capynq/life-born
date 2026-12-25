import { beforeEach, describe, expect, test } from 'bun:test'
import { CloseScenes, type CloseScenesDeps } from '../src/app/closeScenes'
import { DrawPhase, type DrawPhaseDeps } from '../src/app/phases/drawPhase'
import { SystemWorlds } from '../src/app/systemWorlds'
import { fillDiscs } from '../src/render/birthDisc/discBook'
import { fillLoneDiscs } from '../src/render/birthDisc/loneBook'
import type { RigPrep } from '../src/render/closeBodyRig'
import { CloseRigs } from '../src/render/closeRigs'
import { rogueKey } from '../src/render/closeRogue'
import { moonKey, planetKey } from '../src/render/closeSceneDraw'
import { starSystemSeed } from '../src/systems'
import { bornFor, giant, id, NOW, ROGUE, SEED, star, torn, viewOf } from './helpers/tornRows'

/* What the page hands the painters for a giant alone with its disc, and for the worlds of a star that ended. */

const LIGHT = { x: 0, y: 1 }
type Kept = Map<string, { rig: unknown; asked: number; since: number }>
const keptIn = (rigs: CloseRigs): Kept => (rigs as unknown as { rigs: Kept }).rigs

describe('the globe of a giant alone with its disc', () => {
  beforeEach(() => {
    const bornAt = bornFor(0.4)
    const view = viewOf([star({ bornAt }), torn({ bornAt, x: 3 })])
    for (const rows of [viewOf([]), view]) {
      fillDiscs(rows, NOW, SEED)
      fillLoneDiscs(rows, NOW, SEED)
    }
  })

  test('is made of the seed of the system it came from, so its bands are those it had there', () => {
    const scenes = new CloseScenes({ seed: SEED, client: { latest: null } } as unknown as CloseScenesDeps)
    const made: [string, RigPrep][] = []
    const { rigs } = scenes as unknown as { rigs: CloseRigs }
    rigs.acquire = (key, _, prep) => {
      made.push([key, prep()])
      return null
    }
    expect(scenes.worlds.lone(ROGUE, LIGHT, NOW)).toBeNull()
    expect(scenes.worlds.lone(ROGUE + 1, LIGHT, NOW)).toBeNull()
    expect(made.map(([key]) => key)).toEqual([rogueKey(ROGUE)])
    expect(made[0][1]).toMatchObject({ starSeed: starSystemSeed(SEED, id), seedIndex: giant.index, planet: { index: giant.index } })
    expect(starSystemSeed(SEED, id)).not.toBe(starSystemSeed(SEED, ROGUE))
  })

  test('is what the picture of the map is given to draw it by', () => {
    const none = (): undefined => undefined
    const worlds = new SystemWorlds(new CloseRigs(), () => null, () => 0)
    const phase = new DrawPhase({
      camera: { x: 0, y: 0, zoom: 1 }, cam: { riding: false, touch: none, rideMarker: none }, selection: { id: null }, opening: { stage: { step: none }, finale: { streakLook: none, twinkle: none } },
      fateDirector: {}, galaxyWatch: { sel: null }, habitability: {}, overlayPrefs: {}, milestones: { has: () => false }, flags: {}, closeUp: { beginFrame: none, sceneSubject: () => null, worlds },
      pace: { rate: 1 }, civs: { scene: () => null, seen: false }, civPage: {}, lookup: {}, impacts: { look: {} },
    } as unknown as DrawPhaseDeps)
    const c = { at: 0, realTime: 0, elapsedMs: 16, frame: null, epoch: 'galaxy', haloRows: [], view: viewOf([]), systemTime: 0, index: -1, hoverIndex: -1 }
    phase.compose(c as never)
    const { sceneState } = c as unknown as { sceneState: { loneRig: unknown; worldRig: unknown } }
    expect(sceneState.loneRig).toBe(worlds.lone)
    expect(sceneState.worldRig).toBe(worlds.rig)
  })
})

describe('the worlds of a star that ended', () => {
  test('keep their globes and those of their moons round what it left, and no other star loses one', () => {
    const rigs = new CloseRigs()
    const worlds = new SystemWorlds(rigs, () => null, () => 0)
    const globes = keptIn(rigs)
    const keys = [planetKey(1, 0), planetKey(1, 2), moonKey(1, 2, 1), planetKey(12, 0), moonKey(12, 0, 0), rogueKey(1)]
    keys.forEach((key) => globes.set(key, { rig: { ready: true, key }, asked: 0, since: 0 }))
    worlds.passAll(1, 90)
    const held = (key: string): unknown => (globes.get(key)?.rig as { key: string } | undefined)?.key
    expect([planetKey(90, 0), planetKey(90, 2), moonKey(90, 2, 1)].map(held)).toEqual(keys.slice(0, 3))
    expect(keys.slice(3).map(held)).toEqual(keys.slice(3))
    expect(keys.slice(0, 3).map(held)).toEqual([undefined, undefined, undefined])
    expect(worlds.peek(90, 2)).not.toBeNull()
  })
})
