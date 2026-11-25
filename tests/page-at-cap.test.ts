import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { LIMITS } from '../src/config'
import { FrameIntake } from '../src/app/frameIntake'
import { galaxyRowsOf } from '../src/features/galaxyRecords/frame'
import { haloHintsOf, haloRowsOf } from '../src/galaxies/haloRows'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { Camera } from '../src/render/camera'
import { wrapCoord } from '../src/render/period'
import { SceneRenderer } from '../src/render/scene'
import type { SaveRecord } from '../src/save/format'
import { isOlderUniverse } from '../src/save/migrate'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import { openSimHost } from '../src/worker/simHost'

const FIXTURE = new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname
const WIDTH = 426
const HEIGHT = 240
const TIMEOUT = 120_000

type Column = Exclude<FrameData[keyof FrameData], number | string | boolean | null | object[]> & ArrayLike<number>

/* A real frame from the 600 game-s fixture, grown to the body cap by repeating its own rows: LIMITS.maxDust dust, the rest non-dust, every copy with a fresh id, a nudged position inside the box and no planet system. */
function frameAtCap(): FrameData {
  const record = deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
  const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
  if (!opened.ok) {
    throw new Error(opened.reason)
  }
  const host = opened.host
  for (let i = 0; i < 30; i++) {
    host.region.step()
  }
  const source = host.snapshot(1000).frame
  const n = source.count
  const dust: number[] = []
  const rest: number[] = []
  for (let i = 0; i < n; i++) {
    ;(source.kind[i] === Kind.Dust ? dust : rest).push(i)
  }
  const total = LIMITS.maxBodies
  const rows = [...Array.from({ length: LIMITS.maxDust }, (_, k) => dust[k % dust.length]), ...Array.from({ length: total - LIMITS.maxDust }, (_, k) => rest[k % rest.length])]
  const grown: Record<string, unknown> = { ...source, count: total }
  const columns = Object.entries(source).filter(([key, value]) => ArrayBuffer.isView(value) && key !== 'halos' && key !== 'galaxies' && (value as unknown as Column).length >= n)
  for (const [key, value] of columns) {
    const from = value as unknown as Column & { constructor: new (length: number) => Column & { [k: number]: number } }
    const to = new from.constructor(total)
    rows.forEach((row, k) => {
      to[k] = from[row]
    })
    grown[key] = to
  }
  const out = grown as unknown as FrameData
  let maxId = 0
  for (let i = 0; i < n; i++) {
    maxId = Math.max(maxId, source.id[i])
  }
  const seen = new Set<number>()
  const span = out.period
  rows.forEach((row, k) => {
    if (!seen.has(row)) {
      seen.add(row)
      return
    }
    out.id[k] = maxId + 1 + k
    out.sysId[k] = -1
    out.x[k] = wrapCoord(source.x[row] + ((k * 7919) % 211) * 0.001 * span - 0.1 * span, out.originX, span)
    out.y[k] = wrapCoord(source.y[row] + ((k * 104729) % 223) * 0.001 * span - 0.1 * span, out.originY, span)
  })
  ;(host.region.solver as { dispose?: () => void }).dispose?.()
  return out
}

let frame: FrameData

beforeAll(() => {
  frame = frameAtCap()
}, TIMEOUT)

describe('the page at the body cap', () => {
  test('a frame of maxBodies bodies with maxDust dust goes through the frame intake and SceneRenderer.draw', () => {
    expect(frame.count).toBe(LIMITS.maxBodies)
    let dustCount = 0
    for (let i = 0; i < frame.count; i++) {
      dustCount += frame.kind[i] === Kind.Dust ? 1 : 0
    }
    expect(dustCount).toBe(LIMITS.maxDust)
    expect(new Set(frame.id).size).toBe(frame.count)
    expect(frame.period).toBeGreaterThan(0)
    for (let i = 0; i < frame.count; i++) {
      expect(frame.x[i] >= frame.originX && frame.x[i] < frame.originX + frame.period && frame.y[i] >= frame.originY && frame.y[i] < frame.originY + frame.period).toBe(true)
    }

    const client = { latest: frame as FrameData | null, onFrame: null as ((f: FrameData) => void) | null }
    const intake = new FrameIntake(client)
    client.onFrame?.(frame)
    client.onFrame?.({ ...frame, time: frame.time + 0.1, epochTime: frame.epochTime + 0.1 })
    const camera = new Camera()
    camera.setView(WIDTH, HEIGHT)
    camera.zoom = frame.period > 0 ? WIDTH / frame.period : 0.25
    camera.x = frame.originX + 0.5 * frame.period
    camera.y = frame.originY + 0.5 * frame.period
    const rendered = intake.render(frame, frame.time * 1000 + 50, camera.x, camera.y)
    expect(rendered.view.count).toBe(frame.count)
    for (let i = 0; i < rendered.view.count; i++) {
      expect(Number.isFinite(rendered.view.x[i]) && Number.isFinite(rendered.view.y[i])).toBe(true)
    }

    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    for (const zoom of [camera.zoom, camera.zoom * 40]) {
      camera.zoom = zoom
      scene.draw(rendered.view, camera, { epoch: 'cosmos', time: rendered.epochTime, realTime: 1, showDarkMatter: true, halos: frame.halos, simTime: frame.time })
      let lit = 0
      for (let i = 0; i < scene.fb.pixels.length; i++) {
        expect(scene.fb.pixels[i]).toBeLessThan(49)
        lit += scene.fb.pixels[i] > 0 ? 1 : 0
      }
      expect(lit).toBeGreaterThan(0)
    }
  }, TIMEOUT)

  test('the galaxy tracker passes a frame of maxBodies bodies', () => {
    const tracker = new GalaxyTracker(1)
    const hints = haloHintsOf(haloRowsOf(frame.halos))
    const keys = new Set(galaxyRowsOf(frame.galaxies).map((row) => row.key))
    for (let pass = 1; pass <= 3; pass++) {
      tracker.observe(frame, frame.time + pass * 2, pass * 2000, hints, keys)
    }
    expect(tracker.galaxies.length).toBeGreaterThan(0)
    const ids = new Set(frame.id)
    for (const galaxy of tracker.galaxies) {
      expect(Number.isFinite(galaxy.cx) && Number.isFinite(galaxy.cy)).toBe(true)
      for (const id of galaxy.members) {
        expect(ids.has(id)).toBe(true)
      }
    }
  }, TIMEOUT)
})
