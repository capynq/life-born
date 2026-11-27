import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { GALAXY_RECORDS } from '../src/config'
import { galaxyRecords, galaxyRowsOf } from '../src/features/galaxyRecords'
import { ownersOf } from '../src/features/halos/owner'
import { haloRecords } from '../src/features/halos/model'
import { isStellar, type GalaxySource } from '../src/galaxies/cluster'
import { haloHintsOf, haloRowsOf, type HaloHint } from '../src/galaxies/haloRows'
import { identityOf } from '../src/galaxies/names'
import { isBigRecord, NO_KEY, ownerKeysOf, resolveKey } from '../src/galaxies/recordLink'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { isOlderUniverse } from '../src/save/migrate'
import { Kind } from '../src/sim/bodies'
import { galaxyCardLines } from '../src/ui/describe'
import { galaxyRows } from '../src/ui/galaxyList'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import { openSimHost } from '../src/worker/simHost'
import type { SaveRecord } from '../src/save/format'

const SEED = 7
const RT = 60

interface Blob {
  first: number
  x: number
  y: number
  n: number
}

function sourceOf(blobs: readonly Blob[]): GalaxySource {
  const total = blobs.reduce((sum, b) => sum + b.n, 0)
  const id = new Float64Array(total)
  const kind = new Uint8Array(total)
  const x = new Float64Array(total)
  const y = new Float64Array(total)
  let at = 0
  for (const b of blobs) {
    for (let k = 0; k < b.n; k++, at++) {
      const angle = (2 * Math.PI * k) / b.n
      id[at] = b.first + k
      kind[at] = Kind.Star
      x[at] = b.x + 8 * Math.cos(angle)
      y[at] = b.y + 8 * Math.sin(angle)
    }
  }
  return { count: total, id, kind, x, y, vx: new Float32Array(total), vy: new Float32Array(total), mass: new Float32Array(total).fill(1), age: new Float32Array(total) }
}

function groupOf(blob: Blob, source: GalaxySource): number[] {
  const out: number[] = []
  for (let i = 0; i < source.count; i++) {
    if (source.id[i] >= blob.first && source.id[i] < blob.first + blob.n) {
      out.push(i)
    }
  }
  return out
}

const hint = (uid: number, x: number, y: number): HaloHint => ({ uid, x, y, rs: RT / 6, rt: RT, anchorId: uid })

class Drive {
  readonly tracker = new GalaxyTracker(SEED)
  private clock = 0
  private time = 0

  run(blobs: readonly Blob[], groups: readonly Blob[], halos: readonly HaloHint[], keys: readonly number[], tracker = this.tracker): void {
    const source = sourceOf(blobs)
    const lists = groups.map((g) => groupOf(g, source))
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => lists }
    this.clock += 2000
    this.time += 2
    tracker.observe(source, this.time, this.clock, halos, new Set(keys))
  }
}

const A: Blob = { first: 1, x: 0, y: 0, n: 30 }
const B: Blob = { first: 101, x: 400, y: 0, n: 20 }

describe('a page galaxy links to its sim record', () => {
  test('each galaxy links to the record whose halo holds most of its stars, and has none while no record exists', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [])
    expect(d.tracker.list.map((g) => g.key)).toEqual([undefined, undefined])
    const names = d.tracker.list.map((g) => g.name)
    d.run([A, B], [A, B], halos, [3])
    expect(d.tracker.list.map((g) => g.key)).toEqual([3, undefined])
    d.run([A, B], [A, B], halos, [3, 4])
    expect(d.tracker.list.map((g) => g.key)).toEqual([3, 4])
    expect(d.tracker.list.map((g) => g.name)).toEqual(names)
  })

  test('a galaxy far outside every halo reach has no link, one at 2 halo radii has', () => {
    const d = new Drive()
    d.run([A], [A], [hint(3, 2 * RT, 0)], [3])
    expect(d.tracker.list[0].key).toBe(3)
    const far = new Drive()
    far.run([A], [A], [hint(3, 4 * RT, 0)], [3])
    expect(far.tracker.list[0].key).toBeUndefined()
  })

  test('of two galaxies in one halo only the larger carries the key', () => {
    const d = new Drive()
    const small: Blob = { first: 101, x: 20, y: 0, n: 13 }
    d.run([A, small], [A, small], [hint(3, 0, 0)], [3])
    expect(d.tracker.list.filter((g) => g.key === 3).map((g) => g.count)).toEqual([30])
  })
})

describe('the page rule is the sim owner rule', () => {
  const fixture = deserialize(gunzipSync(readFileSync(new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname))) as SaveRecord

  test('on a saved universe frame every stellar body gets the owner the sim gives it', () => {
    const opened = openSimHost({ seed: fixture.seed, threads: 0, resume: { snapshot: fixture.snapshot, host: fixture.host, tolerant: isOlderUniverse(fixture) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const { region } = opened.host
    for (let i = 0; i < 130; i++) {
      region.step()
    }
    const frame = allocateFrame(region.bodies.count)
    fillFrame(region, frame)
    const rows = haloRowsOf(frame.halos)
    expect(rows.length).toBeGreaterThan(3)
    const sim = ownersOf(region, haloRecords(region), GALAXY_RECORDS.reach, isStellar)
    const uids = haloRecords(region).map((h) => h.uid)
    const page = ownerKeysOf(frame, haloHintsOf(rows))
    let stellar = 0
    let same = 0
    for (let i = 0; i < region.bodies.count; i++) {
      if (!isStellar(region.bodies.kind[i])) {
        continue
      }
      stellar++
      const owner = sim[i] < 0 ? NO_KEY : uids[sim[i]]
      same += page.get(region.bodies.id[i]) === owner ? 1 : 0
    }
    expect(stellar).toBeGreaterThan(200)
    expect(same / stellar).toBeGreaterThan(0.995)
    const records = galaxyRecords(region)
    const keys = new Set(galaxyRowsOf(frame.galaxies).map((r) => r.key))
    expect(keys.size).toBe(records.length)
    const tracker = new GalaxyTracker(fixture.seed)
    tracker.observe(frame, frame.time, 10_000, haloHintsOf(rows), keys)
    const linked = tracker.list.filter((g) => g.key !== undefined)
    expect(linked.length).toBeGreaterThan(0)
    for (const g of linked) {
      const record = records.find((r) => r.key === g.key)
      expect(record).toBeDefined()
      const shared = [...g.members].filter((id) => record?.members.includes(id)).length
      expect(shared).toBeGreaterThanOrEqual(0.5 * g.count * 0.5)
    }
  }, 120_000)
})

describe('names follow the record key', () => {
  test('a galaxy that is found again under a new uid takes the name its key was locked to', () => {
    const d = new Drive()
    const halos = [hint(3, 1.5 * RT, 0)]
    d.run([A], [A], halos, [3])
    const first = d.tracker.list[0]
    const name = first.name
    expect(d.tracker.keyOf(first.uid)).toBe(3)
    d.run([A], [], halos, [3])
    expect(d.tracker.list.length).toBe(0)
    const again: Blob = { first: 5, x: 0, y: 0, n: 22 }
    d.run([A], [again], halos, [3])
    const found = d.tracker.list[0]
    expect(found.uid).not.toBe(first.uid)
    expect(found.key).toBe(3)
    expect(found.name).toBe(name)
    expect(identityOf(SEED, found.anchorId).name).not.toBe(name)
  })

  test('the locked name survives a save and reload of the tracker state', () => {
    const d = new Drive()
    const halos = [hint(3, 1.5 * RT, 0)]
    d.run([A], [A], halos, [3])
    const name = d.tracker.list[0].name
    const reloaded = new GalaxyTracker(SEED)
    reloaded.importState(JSON.parse(JSON.stringify(d.tracker.exportState())))
    expect(reloaded.list[0].name).toBe(name)
    expect(reloaded.list[0].key).toBe(3)
    d.run([A], [], halos, [3], reloaded)
    d.run([A], [{ first: 5, x: 0, y: 0, n: 22 }], halos, [3], reloaded)
    expect(reloaded.list[0].name).toBe(name)
  })

  test('a state saved before links keeps its names and links on the next pass', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [])
    const names = d.tracker.list.map((g) => g.name)
    const old = JSON.parse(JSON.stringify(d.tracker.exportState()))
    expect(old.keyNames).toBeUndefined()
    const loaded = new GalaxyTracker(SEED)
    loaded.importState(old)
    expect(loaded.list.map((g) => g.key)).toEqual([undefined, undefined])
    d.run([A, B], [A, B], halos, [3, 4], loaded)
    expect(loaded.list.map((g) => g.name)).toEqual(names)
    expect(loaded.list.map((g) => g.key)).toEqual([3, 4])
    expect([...loaded.keyNames.values()].map((e) => e.name)).toEqual(names)
  })

  test('a merger keeps the surviving galaxy name, and the lost key resolves to the kept one', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [3, 4])
    const [nameA, nameB] = d.tracker.list.map((g) => g.name)
    const near: Blob = { first: 101, x: 30, y: 0, n: 20 }
    d.tracker.noteMerge(4, 3)
    d.run([A, near], [{ first: 1, x: 0, y: 0, n: 150 }], [hint(3, 0, 0)], [3])
    expect(d.tracker.list.length).toBe(1)
    expect(d.tracker.list[0].name).toBe(nameA)
    expect(d.tracker.list[0].key).toBe(3)
    expect(d.tracker.liveKeyOf(4)).toBe(3)
    expect(d.tracker.keyNames.get(4)?.name).toBe(nameB)
    expect(d.tracker.keyNames.get(3)?.name).toBe(nameA)
  })

  test('a name the player gave survives a merger even when the other galaxy is the larger outline', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [3, 4])
    const small = d.tracker.list.find((g) => g.key === 4)
    expect(small).toBeDefined()
    expect(d.tracker.rename(small?.uid ?? -1, 'Home')).toBe(true)
    expect(d.tracker.keyNames.get(4)?.name).toBe('Home')
    const autoSmall = d.tracker.autoNameOf(small?.uid ?? -1)
    d.tracker.noteMerge(3, 4)
    const merged: Blob = { first: 1, x: 0, y: 0, n: 150 }
    d.run([A, B], [merged], [hint(4, 0, 0)], [4])
    expect(d.tracker.list.length).toBe(1)
    const survivor = d.tracker.list[0]
    expect(survivor.name).toBe('Home')
    expect(survivor.key).toBe(4)
    expect(d.tracker.autoNameOf(survivor.uid)).toBe(autoSmall)
  })

  test('the key the sim keeps keeps its name, even when the other galaxy is the larger outline, and the join reads in that order', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [3, 4])
    const nameP = d.tracker.list.find((g) => g.key === 3)?.name
    const nameQ = d.tracker.list.find((g) => g.key === 4)?.name
    d.tracker.noteMerge(3, 4)
    const merged: Blob = { first: 1, x: 0, y: 0, n: 150 }
    d.run([A, B], [merged], [hint(4, 0, 0)], [4])
    expect(d.tracker.list.length).toBe(1)
    expect(d.tracker.list[0].name).toBe(nameQ ?? '')
    expect(d.tracker.list[0].key).toBe(4)
    expect(d.tracker.held.map((j) => [j.into, j.absorbed.name])).toEqual([[nameQ ?? '', nameP ?? '']])
    expect(d.tracker.keyNames.get(3)?.name).toBe(nameP ?? '')
  })

  test('a name the player gave the larger outline stays when the key it joins has only its own name', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [3, 4])
    const big = d.tracker.list.find((g) => g.key === 3)
    d.tracker.rename(big?.uid ?? -1, 'Home')
    d.tracker.noteMerge(3, 4)
    d.run([A, B], [{ first: 1, x: 0, y: 0, n: 150 }], [hint(4, 0, 0)], [4])
    expect(d.tracker.list.map((g) => [g.name, g.key])).toEqual([['Home', 4]])
    expect(d.tracker.keyNames.get(4)?.name).toBe('Home')
  })

  test('a name the player gave a galaxy the sim loses goes with it, and stays on its old key', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0), hint(4, 400, 0)]
    d.run([A, B], [A, B], halos, [3, 4])
    const lost = d.tracker.list.find((g) => g.key === 4)
    const kept = d.tracker.list.find((g) => g.key === 3)?.name
    d.tracker.rename(lost?.uid ?? -1, 'Home')
    d.tracker.noteMerge(4, 3)
    d.run([A, B], [{ first: 1, x: 0, y: 0, n: 150 }], [hint(3, 0, 0)], [3])
    expect(d.tracker.list.map((g) => [g.name, g.key])).toEqual([[kept ?? '', 3]])
    expect(d.tracker.keyNames.get(4)?.name).toBe('Home')
    expect(d.tracker.liveKeyOf(4)).toBe(3)
  })

  test('the lineage survives a reload of the tracker state', () => {
    const d = new Drive()
    d.run([A, B], [A, B], [hint(3, 0, 0), hint(4, 400, 0)], [3, 4])
    d.tracker.noteMerge(4, 3)
    d.run([A, B], [A, B], [hint(3, 0, 0)], [3])
    const reloaded = new GalaxyTracker(SEED)
    reloaded.importState(JSON.parse(JSON.stringify(d.tracker.exportState())))
    expect(reloaded.merged.get(4)).toBe(3)
    d.run([A, B], [A, B], [hint(3, 0, 0)], [3], reloaded)
    expect(reloaded.liveKeyOf(4)).toBe(3)
  })

  test('a rename follows the key to a galaxy found again, and clearing it restores the first name', () => {
    const d = new Drive()
    const halos = [hint(3, 1.5 * RT, 0)]
    d.run([A], [A], halos, [3])
    const first = d.tracker.list[0]
    const auto = first.name
    d.tracker.rename(first.uid, 'Hearth')
    d.run([A], [], halos, [3])
    d.run([A], [{ first: 5, x: 0, y: 0, n: 22 }], halos, [3])
    const found = d.tracker.list[0]
    expect(found.name).toBe('Hearth')
    expect(d.tracker.autoNameOf(found.uid)).toBe(auto)
    d.tracker.rename(found.uid, '')
    expect(d.tracker.list[0].name).toBe(auto)
    expect(d.tracker.keyNames.get(3)?.name).toBe(auto)
  })

  test('two galaxies never share a name through a key', () => {
    const d = new Drive()
    const halos = [hint(3, 0, 0)]
    d.run([A], [A], halos, [3])
    const name = d.tracker.list[0].name
    const second: Blob = { first: 201, x: 900, y: 0, n: 20 }
    d.run([A, second], [A, second], halos, [3])
    expect(new Set(d.tracker.list.map((g) => g.name)).size).toBe(2)
    expect(d.tracker.list.find((g) => g.key === 3)?.name).toBe(name)
  })
})

describe('lineage and big', () => {
  test('a key resolves through a chain of mergers to the live one', () => {
    const merged = new Map([[1, 2], [2, 5]])
    const live = new Set([5, 9])
    expect(resolveKey(merged, live, 1)).toBe(5)
    expect(resolveKey(merged, live, 9)).toBe(9)
    expect(resolveKey(merged, live, 7)).toBe(NO_KEY)
  })

  test('big is the record reaching 80 stars by 30 game-min', () => {
    expect(isBigRecord({ bigAt: 900 })).toBe(true)
    expect(isBigRecord({ bigAt: 1800 })).toBe(true)
    expect(isBigRecord({ bigAt: 1900 })).toBe(false)
    expect(isBigRecord({ bigAt: -1 })).toBe(false)
  })
})

describe('what the card and the list count', () => {
  const LIVE = { stars: 120, whiteDwarfs: 4, neutronStars: 1, blackHoles: 2, galaxySuns: 75, planets: 30, habitable: 2, age: 300 }
  const IDENTITY = { name: 'Vorlor', tag: 'LBG-0042' }

  test('the star, dead star and black hole counts follow the record once linked, the rest stays measured', () => {
    const plain = galaxyCardLines(IDENTITY, 'Disc', LIVE)
    expect(plain.members).toBe('120 stars · 5 dead stars · 2 black holes')
    const linked = galaxyCardLines(IDENTITY, 'Disc', LIVE, undefined, undefined, 9, undefined, { stars: 104, remnants: 3, holes: 1 })
    expect(linked.members).toBe('104 stars · 3 dead stars · 1 black hole')
    expect(linked.mass).toBe(plain.mass)
    expect(linked.planets).toBe(plain.planets)
    expect(linked.halo).toBe('9 members in the outer halo')
  })

  test('the finder list shows the record count and ranks by it', () => {
    const d = new Drive()
    d.run([A, B], [A, B], [hint(3, 0, 0), hint(4, 400, 0)], [3, 4])
    d.tracker.list.forEach((g) => {
      ;(g as { established?: boolean }).established = true
    })
    const [a, b] = d.tracker.list
    const rows = galaxyRows(d.tracker.list, null, false, (uid) => (uid === a.uid ? 10 : uid === b.uid ? 25 : undefined))
    expect(rows.map((r) => r.stars)).toEqual([25, 10])
    expect(galaxyRows(d.tracker.list, null).map((r) => r.stars)).toEqual([a.stars, b.stars])
  })
})
