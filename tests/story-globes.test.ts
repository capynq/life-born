import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobeClient } from '../src/story/globes/globeClient'
import { GlobeDesk } from '../src/story/globes/globeDesk'
import type { Facing, Picture } from '../src/story/globes/messages'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { ARRIVE } from '../src/story/start/start.constants'
import { globeTime } from '../src/story/system/storySystem'
import { openPage, StillWorker } from './helpers/storyPage'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const system = flownSystem(found)
const wet = system.worlds.find((w) => w.moon < 0 && found.facts.planets[w.planet].slot === found.cradle.wet)
const time = globeTime(found.since, ARRIVE.lastsS)
const R = 40

function pictureOf(turn: number | null, faced = true): Picture {
  const id = wet?.id ?? 0
  const facing: Facing = { id, lx: 1, ly: 0, time, turn }
  const desk = new GlobeDesk()
  desk.system(found.facts.look, rigPrepsOf(system), true, true, faced ? facing : null)
  desk.sort([id])
  while (desk.work()) {
    continue
  }
  let picture = desk.globe({ id, r: R, lx: 1, ly: 0, time, buffer: null }, 0)
  for (let k = 1; !picture.made && k < 200; k++) {
    picture = desk.globe({ id, r: R, lx: 1, ly: 0, time, buffer: null }, k / 10)
  }
  return picture
}

/* Cells of the lit half that are blue or brown rather than white. */
function open({ size, buffer }: Picture): number {
  const cells = new Uint8Array(buffer)
  let n = 0
  for (let o = 0; o < size * size * 4; o += 4) {
    const [r, g, b, a] = cells.subarray(o, o + 4)
    n += a === 255 && r + g + b > 150 && Math.min(r, g, b) < 120 ? 1 : 0
  }
  return n
}

/* The share of the cells that differ. The first picture of a process has a few of its own (14 of 5350 seen here). */
function changed(a: Picture, b: Picture): number {
  const [p, q] = [new Uint32Array(a.buffer), new Uint32Array(b.buffer)]
  return p.reduce((n, v, k) => n + (v === q[k] ? 0 : 1), 0) / (a.size * a.size)
}

describe('the first world', () => {
  const chosen = pictureOf(null)

  test('turns the side with open sea and land toward her, and shows more of it than most ways would', () => {
    expect(chosen.made).toBe(true)
    const others = [0, 1, 2, 3, 4, 5].map((k) => open(pictureOf((k / 6) * Math.PI * 2)))
    expect(others.filter((n) => n <= open(chosen)).length).toBeGreaterThanOrEqual(4)
  })

  test('is turned the same way again when that was kept', () => {
    const again = pictureOf(chosen.turn)
    expect(again.turn).toBe(chosen.turn)
    expect(changed(again, chosen)).toBeLessThan(0.01)
    expect(changed(pictureOf(chosen.turn + 1), chosen)).toBeGreaterThan(0.1)
    expect(pictureOf(null, false).turn).toBe(0)
  })

  test('has ground on its night side: more than two darks, and none as bright as by day', () => {
    const cells = new Uint8Array(chosen.buffer)
    const seen = new Set<number>()
    const mid = chosen.size / 2
    for (let y = -20; y <= 20; y++) {
      const o = (Math.floor(mid + y) * chosen.size + Math.floor(mid - R * 0.75)) * 4
      seen.add(cells[o] + cells[o + 1] * 256 + cells[o + 2] * 65536)
      expect(cells[o + 1]).toBeLessThan(90)
    }
    expect(seen.size).toBeGreaterThan(2)
  })
})

describe('the pictures the page asks for', () => {
  let page: ReturnType<typeof openPage>
  beforeAll(() => {
    page = openPage()
  })
  afterAll(() => page.leave())
  const picture = (turn: number, made = true) => ({ id: 0, r: 20, size: 41, made, turn, buffer: new ArrayBuffer(41 * 41 * 4) })

  test('of another system are never shown, however late they come, and hold up none of this one', () => {
    const client = new GlobeClient()
    const worker = StillWorker.of('globe.worker')
    const asked = () => worker.sent.filter((k) => k.type === 'globe')
    client.open(system, null)
    client.world(0, 20, 0, 0, 0)
    const [{ gen }] = asked()
    client.open(system, null)
    worker.answer({ gen, picture: picture(1.25) })
    expect(client.turnOf(0)).toBeNull()
    expect(client.world(0, 20, 0, 0, 1)).toBeNull()
    expect(asked().length).toBe(2)
    worker.answer({ gen: asked()[1].gen, picture: picture(0.5) })
    expect(client.turnOf(0)).toBe(0.5)
    expect(client.world(0, 20, 0, 0, 1)?.size).toBe(41)
  })

  test('stay up while the same worlds change, one ask at a time', () => {
    const client = new GlobeClient()
    const worker = StillWorker.of('globe.worker')
    const asked = () => worker.sent.filter((k) => k.type === 'globe')
    client.open(system, null)
    client.world(0, 20, 0, 0, 0)
    client.world(0, 30, 0, 0, 5)
    expect(asked().length).toBe(1)
    worker.answer({ gen: asked()[0].gen, picture: picture(1.25) })
    client.renew(system)
    expect(client.world(0, 20, 0, 0, 9)?.made).toBe(true)
    expect(client.turnOf(0)).toBe(1.25)
    expect(asked().length).toBe(2)
  })
})
