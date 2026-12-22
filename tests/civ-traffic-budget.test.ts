import { describe, expect, test } from 'bun:test'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { MAX_FLIGHTS, MAX_STREAKS } from '../src/app/civTraffic.constants'
import { CIV_ROW_COLUMNS, CIV_SHIP_MAX } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { drawMarks } from '../src/render/civMarks'
import { Framebuffer } from '../src/render/framebuffer'
import { Focus } from '../src/render/glass/focus'
import { drawShips } from '../src/render/glass/glassMarks'
import { drawLanes } from '../src/render/glass/lanes'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { LAUNCH_LOG } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import type { FrameData } from '../src/worker/protocol'

/* The galaxy level's traffic budget (LB-133 step 2): the marks for 256 flights in the air and the most streaks the recent-launch log may start at once (MAX_STREAKS of its 96) and flow on 400 lanes, built and drawn, under 1 ms median in bun. Timing tests fail under load: rerun alone before calling one a failure. */

const COLS = 20
const ROWS = 20
const SPAN = 80_000
const MEDIAN_MS = 1

function scene(): { layer: CivLayer; input: CivSceneInput } {
  const n = COLS * ROWS
  const sysId = new Int32Array(n)
  const id = new Int32Array(n)
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const lights: number[] = []
  for (let k = 0; k < n; k++) {
    sysId[k] = 1000 + k
    id[k] = k + 1
    x[k] = ((k % COLS) - COLS / 2) * 8
    y[k] = (Math.floor(k / COLS) - ROWS / 2) * 8
    const link = k % COLS < COLS - 1 ? 1001 + k : k + COLS < n && k < COLS ? 1000 + k + COLS : -1
    lights.push(1000 + k, k + 1, 1, 1, (k * 7) % 31, -2e8, 0, link, -1, -1, -1, -1, 0, 0, 0, 0)
  }
  const ships: number[] = []
  for (let s = 0; s < 256; s++) {
    ships.push(1, 1000 + ((s * 13) % n), 1000 + ((s * 29 + 7) % n), 1000, 1000 + SPAN, 0)
  }
  for (let s = 0; s < LAUNCH_LOG.cap; s++) {
    ships.push(1, 1000 + ((s * 17) % n), 1000 + ((s * 31 + 11) % n), 1000 + SPAN / 2 - 5000 - s, 1000 + SPAN / 2 - 4900 - s, 0)
  }
  const civ = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  civ[0] = 1
  civ[1] = -1
  civ[2] = 1
  civ[4] = 1000
  civ[6] = 4
  civ[9] = n
  civ[13] = PATTERN.tradeBoom
  const frame = {
    count: n,
    id,
    sysId,
    kind: new Uint8Array(n).fill(2),
    x,
    y,
    civRows: Float64Array.from(civ),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: Float64Array.from(lights),
    civShips: Float64Array.from(ships),
    worldYear: 1000 + SPAN / 2,
    speed: 1000 / YEARS_PER_GAME_SECOND,
    paceScale: 1,
  } as unknown as FrameData
  const camera = new Camera()
  camera.setView(400, 300)
  camera.x = 0
  camera.y = 0
  camera.zoom = 1.2
  const layer = new CivLayer()
  layer.observe(frame, 0)
  const view = { count: n, kind: new Uint8Array(n), x, y, radius: new Float32Array(n), sysId, id }
  return { layer, input: { view, camera, at: 0, far: 0, system: 0, selected: -1 } }
}

const median = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

describe('galaxy traffic budget', () => {
  test('256 flights in the air, MAX_STREAKS of the log\'s launches and flow on 400 lanes are all drawn', () => {
    const { layer, input } = scene()
    const out = layer.scene(input)!
    expect(layer.fx.flights.size).toBe(CIV_SHIP_MAX + MAX_STREAKS)
    expect(MAX_FLIGHTS).toBe(CIV_SHIP_MAX + LAUNCH_LOG.cap)
    expect(layer.map.drawn.length).toBeGreaterThanOrEqual(380)
    expect(out.ships.length / 5).toBeGreaterThan(100)
    expect(out.lanes.length).toBeGreaterThan(300)
    expect(drawLanes(new Framebuffer(400, 300), out.lanes, 0.3, new Focus())).toBeGreaterThan(10)
  })

  test('their marks build and draw under 1 ms median', () => {
    const { layer, input } = scene()
    const fb = new Framebuffer(400, 300)
    const focus = new Focus()
    const times: number[] = []
    for (let k = 0; k < 80; k++) {
      const begin = performance.now()
      const out = layer.scene({ ...input, at: k * 0.016 })!
      drawLanes(fb, out.lanes, out.glass.flow, focus)
      drawShips(fb, out.ships)
      drawMarks(fb, out)
      times.push(performance.now() - begin)
    }
    const m = median(times.slice(20))
    expect(m).toBeLessThan(MEDIAN_MS)
  })
})
