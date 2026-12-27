import { describe, expect, test } from 'bun:test'
import { CORE } from '../src/story/land/edge/edge.constants'
import { placeOn, shiftOf, spotAt } from '../src/story/land/edge/spots'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { SCAR } from '../src/story/danger/danger.constants'
import { BURNS } from '../src/story/fire/fire.constants'
import { NO_ID } from '../src/story/hands/things/load'
import { quit } from '../src/story/hands/things/parting'
import { isLoose, isStrewn } from '../src/story/hands/things/strewn'
import { Seam } from '../src/story/hands/weld/seam'
import { nearestFirm } from '../src/story/land/footing'
import type { Cell } from '../src/story/land/here'
import type { LandScene } from '../src/story/land/landScene'
import { apart } from '../src/story/village/lay/lie'
import { FALL, farming, greenPrep, peopleWith, quietNews, withWorker, type SlowWorker } from './helpers/storyGround'
import { aboard } from './helpers/storyLow'
import { shove } from './helpers/storyRiver'

type Flying = ReturnType<typeof aboard>

/* She flies with a key held until another ground is under her. */
function over({ scene, go, press, free }: Flying, code: string): Ground {
  const { spot } = scene.here.ground!
  free()
  press(code)
  go(60, () => scene.here.ground!.spot !== spot)
  free()
  expect(scene.here.ground!.spot).not.toBe(spot)
  return scene.here.ground!
}

/* Up in the air on a ground with a village by it. */
function byVillage(worker: () => SlowWorker): Flying {
  const l = aboard(worker)
  const { scene, go, says } = l
  says.news = quietNews({ people: peopleWith([farming(scene.here.ground!.spot + 6)]), lived: true, peopled: true })
  go(12)
  expect(scene.here.ground!.hamlets.length).toBe(1)
  return l
}

/* The first landing with a lake whose river, set free, runs out beyond an edge, and the way over that edge and back. */
function freed(worker: () => SlowWorker) {
  for (let u = -0.6; u < 0.6; u += 0.05) {
    const l = aboard(worker, quietNews(), { ...FALL, u })
    const { scene: { rivers, here }, go } = l
    if (here.ground!.lake?.ice !== false) {
      continue
    }
    const mouth = { ...rivers.stone!.at }
    go(4)
    go(6, () => {
      rivers.stone?.hit(shove(mouth), 1 / 30)
      return false
    })
    go(60, () => !rivers.live.some((k) => k.s.runs))
    const way = rivers.live[0].s.way.map(({ col, row }) => ({ col, row }))
    const [{ much, ...ways }] = [
      { out: 'KeyW', back: 'KeyS', much: way.filter((k) => k.row < 256).length },
      { out: 'KeyS', back: 'KeyW', much: way.filter((k) => k.row > 464).length },
      { out: 'KeyA', back: 'KeyD', much: way.filter((k) => k.col < 388).length },
      { out: 'KeyD', back: 'KeyA', much: way.filter((k) => k.col > 972).length },
    ].sort((a, b) => b.much - a.much)
    if (much > 60) {
      return { l, home: here.ground!, way, ...ways }
    }
  }
  throw new Error('no river runs over an edge')
}

/* The house that stands at the same place of the world. */
const houseOn = (g: Ground, at: Cell) => g.hamlets.flatMap((k) => k.huts).find((k) => apart(k, at) < 1)
const moved = ({ col, row }: Cell, from: Ground, to: Ground): Cell => ({ col: col - shiftOf(from.spot, to.spot).col, row: row - shiftOf(from.spot, to.spot).row })
const waterOn = ({ here }: LandScene, way: readonly Cell[]): { seen: number; dry: number } => {
  const g = here.ground!
  const seen = way.filter((k) => k.col >= 0 && k.row >= 0 && k.col < g.w && k.row < g.h)
  return { seen: seen.length, dry: seen.filter((k) => g.wet[Math.round(k.row) * g.w + Math.round(k.col)] === 0).length }
}

describe('what was done on one piece of a world', () => {
  test('a place is the same one from every ground, past the edge of the map and over a pole too', () => {
    const at = { col: 700, row: 300 }
    for (const [a, b] of [[spotAt(60, 30), spotAt(63, 28)], [spotAt(1, 30), spotAt(-3, 30)], [spotAt(20, 62), spotAt(20, 66)]]) {
      const there = placeOn(a, at, b)
      const { over: _, ...back } = placeOn(b, there, a)
      expect(back.col).toBeCloseTo(at.col, 6)
      expect(back.row).toBeCloseTo(at.row, 6)
    }
    expect(placeOn(spotAt(20, 30), at, spotAt(24, 30)).over).toBe(false)
  })

  test('a river he set free runs on over the next piece, and is there when she is back, its stone gone for good', () => {
    withWorker((worker) => {
      const { l, home, way, out, back } = freed(worker)
      const { scene, go } = l
      const { rivers } = scene
      const next = over(l, out)
      const there = way.map((k) => moved(k, home, next))
      const { seen, dry } = waterOn(scene, there)
      expect(seen).toBeGreaterThan(40)
      expect(dry).toBeLessThan(seen * 0.03)

      const again = over(l, back)
      expect(again.spot).toBe(home.spot)
      expect(waterOn(scene, way).dry).toBeLessThan(way.length * 0.03)
      expect([rivers.stone, again.lake]).toEqual([null, undefined])
      go(2)
      expect([rivers.stone, rivers.live.length]).toEqual([null, 0])
    })
  }, 170_000)

  test('a house that burnt down is lost from both pieces, and one that burns goes on burning', () => {
    withWorker((worker) => {
      const l = byVillage(worker)
      const { scene, go } = l
      const { danger: { fire }, deeds } = scene
      const home = scene.here.ground!
      const [hamlet] = home.hamlets
      const [burnt, burns] = hamlet.huts
      deeds.add({ ground: scene.works.bench.yard.key!, col: burnt.col, row: burnt.row, what: 'burnt', by: 'pilot', year: l.says.news.year, size: 3 })
      deeds.add({ ground: scene.works.bench.yard.key!, col: hamlet.hearth.col + 90, row: hamlet.hearth.row, what: 'scar', by: 'pilot', year: l.says.news.year, size: 2 })
      scene.danger.arrive()
      const iron = scene.works.bench.yard.things.find((k) => k.kind === 'iron' && k.col === Math.round(hamlet.hearth.col + 90))!
      expect(fire.lost.has(burnt)).toBe(true)

      l.press('KeyD')
      go(2)
      expect(fire.light(burns, hamlet, 'pilot')).toBe(true)
      go(1)
      const { age } = fire.burning[0]
      const next = over(l, 'KeyD')
      expect(fire.lost.has(houseOn(next, moved(burnt, home, next))!)).toBe(true)
      expect(fire.burning.map((k) => k.hut)).toEqual([houseOn(next, moved(burns, home, next))!])
      expect(fire.burning[0].age).toBeGreaterThan(age)
      const same = scene.works.bench.yard.things.find((k) => k.id === iron.id)!
      expect([same.col, same.row]).toEqual([moved(iron, home, next).col, moved(iron, home, next).row])
      scene.works.bench.finds.take(scene.works.bench.yard.key!, iron.id)

      const back = over(l, 'KeyA')
      expect(back.spot).toBe(home.spot)
      expect(fire.lost.has(houseOn(back, burnt)!)).toBe(true)
      expect(fire.lost.has(houseOn(back, burns)!) || fire.burns(houseOn(back, burns)!) !== undefined).toBe(true)
      expect(scene.works.bench.yard.things.some((k) => k.id === iron.id)).toBe(false)
    })
  }, 60_000)

  test('a house that burns beyond the ground burns on by its time: he comes back and saves it, or it is lost where it stood', () => {
    withWorker((worker) => {
      const l = byVillage(worker)
      const { scene, go } = l
      const { danger: { fire }, deeds } = scene
      const home = scene.here.ground!
      const [hamlet] = home.hamlets
      const [saved, lost] = hamlet.huts
      const { key } = scene.works.bench.yard
      l.press('KeyA')
      go(1)
      expect(fire.light(saved, hamlet, 'pilot')).toBe(true)
      const [blaze] = fire.burning
      go(1)
      const { age } = blaze
      const next = over(l, 'KeyA')
      expect(houseOn(next, moved(saved, home, next))).toBeUndefined()
      expect([fire.burning, deeds.on(key!)]).toEqual([[], []])
      expect(blaze.age).toBeGreaterThan(age)
      blaze.age = 4
      const back = over(l, 'KeyD')
      expect(back.spot).toBe(home.spot)
      expect(fire.burning.map((k) => k.hut)).toEqual([houseOn(back, saved)!])
      expect(fire.burning[0].age).toBeGreaterThan(4)
      expect(fire.burning[0].age).toBeLessThan(BURNS.s)
      fire.around('water', saved, 1)[0].hit({ force: 'water', at: saved, dir: { x: 0, y: 0 }, reach: 1, strength: 2, by: 'pilot' }, 0)
      expect(fire.burning).toEqual([])

      const again = houseOn(back, lost)!
      fire.lost.clear()
      l.press('KeyA')
      expect(fire.light(again, back.hamlets[0], 'pilot')).toBe(true)
      over(l, 'KeyA')
      const before = deeds.on(key!).filter((k) => k.what === 'burnt').length
      go(BURNS.s + 1)
      expect(deeds.on(key!).filter((k) => k.what === 'burnt')).toHaveLength(before + 1)
      const last = over(l, 'KeyD')
      expect(fire.burning).toEqual([])
      expect(fire.lost.has(houseOn(last, lost)!)).toBe(true)
    })
  }, 90_000)

  test('a house that burns far off lives through a ground made anew under her, and only a sleep ends it', () => {
    withWorker((worker) => {
      for (const sleeps of [false, true]) {
        const l = byVillage(worker)
        const { scene, go } = l
        const { danger, danger: { fire }, deeds } = scene
        const home = scene.here.ground!
        const [hamlet] = home.hamlets
        const { key } = scene.works.bench.yard
        l.press('KeyA')
        go(1)
        expect(fire.light(hamlet.huts[0], hamlet, 'pilot')).toBe(true)
        over(l, 'KeyA')
        if (sleeps) {
          fire.away.sleeps()
        }
        danger.rebuilt()
        const burnt = deeds.on(key!).filter((k) => k.what === 'burnt').length
        expect(burnt).toBe(sleeps ? 1 : 0)
        const back = over(l, 'KeyD')
        expect(back.spot).toBe(home.spot)
        expect(fire.burning.map((k) => k.hut)).toEqual(sleeps ? [] : [houseOn(back, hamlet.huts[0])!])
      }
    })
  }, 60_000)

  test('iron by a village and the stone of a scar have one place on the world: taken they are gone, and laid elsewhere they lie there alone', () => {
    withWorker((worker) => {
      for (const off of [5, 6, 7]) {
        const l = aboard(worker)
        const { scene, go, says } = l
        const first = scene.here.ground!
        says.news = quietNews({ people: peopleWith([farming(first.spot + off)]), lived: true, peopled: true })
        go(12)
        const { bench, hands } = scene.works
        const { hearth } = scene.here.ground!.hamlets[0]
        scene.deeds.add({ ground: bench.yard.key!, col: Math.round(hearth.col) - 60, row: Math.round(hearth.row) + 50, what: 'scar', by: 'pilot', year: says.news.year, size: 2 })
        scene.danger.arrive()
        const strewn = () => bench.yard.things.filter((k) => isStrewn(k.id))
        /* Where each of them lies, called as on the first ground. */
        const seen = new Map<number, Cell>()
        const look = (): void => {
          const g = scene.here.ground!
          const ids = strewn().map((k) => k.id)
          expect(new Set(ids).size).toBe(ids.length)
          for (const k of strewn()) {
            const at = moved(k, g, first)
            seen.set(k.id, seen.get(k.id) ?? at)
            expect(apart(seen.get(k.id)!, at)).toBeLessThan(1)
          }
        }
        look()
        const stone = strewn().find((k) => k.id >= SCAR.id)!
        hands.loose.drop(stone)
        const laid = hands.loose.toss({ kind: 'iron', shape: stone.shape, id: stone.id }, nearestFirm(scene.here, { col: hearth.col - 90, row: hearth.row + 60 }), { z: 1, vz: 0, vc: 0, vr: 0 }, { laid: true })!
        go(1)
        expect(laid.air).toBeNull()
        seen.set(laid.id, moved(laid, first, first))
        for (const code of ['KeyD', 'KeyA', 'KeyD', 'KeyA']) {
          over(l, code)
          look()
        }
        expect(strewn().filter((k) => k.id === stone.id)).toHaveLength(1)
        expect(strewn().some((k) => k.id < SCAR.id) || seen.size > 1).toBe(true)
        const taken = new Set<number>()
        for (const code of ['KeyD', 'KeyA', 'KeyD', 'KeyA']) {
          for (const k of strewn()) {
            expect(taken.has(k.id)).toBe(false)
            taken.add(k.id)
            hands.loose.drop(k)
          }
          over(l, code)
        }
        expect(strewn()).toEqual([])
        expect([...taken].filter((k) => !isLoose(k)).length).toBeLessThanOrEqual(4)
      }
    })
  }, 170_000)

  test('to fly off and back holds up no rock: one that falls goes on, and the wait for one is not begun again', () => {
    withWorker((worker) => {
      const l = byVillage(worker)
      const { scene, go } = l
      const { danger } = scene
      const home = scene.here.ground!
      const dues = danger.dues as unknown as { due: number | null; known: Map<number, number | null> }
      dues.due = 17
      l.press('KeyD')
      go(2)
      const [hamlet] = home.hamlets
      danger.call(hamlet)
      const { to } = danger.rock!
      const { age } = danger.rock!
      danger.parts({ col: 0, row: 0 })
      danger.carry({ col: 0, row: 0 })
      expect(danger.rock!.to).toEqual(to)
      expect(danger.rock!.age).toBe(age)
      expect(dues.due).toBe(17)
      const next = over(l, 'KeyD')
      expect(next.hamlets.some((k) => k.id === hamlet.id)).toBe(true)
      expect(dues.known.get(hamlet.id)).toBe(17)
      over(l, 'KeyA')
      expect(dues.due).toBe(17)
      /* What comes down beyond the end of the next ground does so before she is over. */
      danger.call(scene.here.ground!.hamlets[0])
      danger.parts({ col: 1300, row: 0 })
      expect(danger.rock).toBeNull()
    })
  }, 60_000)

  test('an open seam comes with her over the edge, and what he set down lies there still', () => {
    withWorker((worker) => {
      const l = aboard(worker)
      const { scene } = l
      const { hands, bench } = scene.works
      const home = scene.here.ground!
      const seam = new Seam('engine', { kind: 'iron', shape: 1, id: NO_ID })
      hands.spots.seams.push(seam)
      const jar = { kind: 'green', shape: 0, id: NO_ID, air: null, laid: true, col: 690, row: 330 } as const
      bench.yard.things.push({ ...jar })
      const found = bench.yard.things.find((k) => k.kind === 'iron' && k.id >= 0 && k.id < SCAR.id)!
      Object.assign(found, { col: found.col + 7, row: found.row + 3, laid: true })
      const { pieces, plates } = hands
      const held = bench.needs.hold.length

      const next = over(l, 'KeyW')
      expect(hands.spots.seams).toEqual([seam])
      expect(bench.needs.hold).toHaveLength(held)
      expect([hands.pieces, hands.plates]).toEqual([pieces, plates])
      expect(bench.yard.things.filter((k) => k.kind === 'green').map(({ col, row }) => ({ col, row }))).toEqual([moved(jar, home, next)].filter((k) => k.row < 712))

      over(l, 'KeyS')
      expect(bench.yard.things.filter((k) => k.kind === 'green')).toEqual([jar])
      const again = bench.yard.things.filter((k) => k.id === found.id)
      expect(again.map(({ col, row }) => ({ col, row }))).toEqual([{ col: found.col, row: found.row }])

      quit(hands)
      expect(hands.spots.seams).toEqual([])
      expect(bench.needs.hold).toHaveLength(held + 1)
    })
  }, 60_000)

  test('a trunk he drew off lies where he left it, and all that lies by lot is out of the picture as she goes over', () => {
    withWorker((worker) => {
      const l = aboard(worker)
      const { scene } = l
      const { drifts } = scene.works.line
      expect(drifts.all.length).toBeGreaterThan(0)
      for (const { col, row } of drifts.all) {
        expect(col >= CORE.left && col <= CORE.right && row >= CORE.top && row <= CORE.bottom).toBe(true)
      }
      const [log] = drifts.all
      log.col += 20
      const was = [...drifts.all]
      over(l, 'KeyD')
      expect(drifts.all.some((k) => was.includes(k))).toBe(false)
      over(l, 'KeyA')
      expect(drifts.all).toEqual(was)
      drifts.forget()
      expect(drifts.all).toEqual([])
    })
  }, 60_000)

  test('nobody is put into the water, nor out of it, within the picture', () => {
    withWorker((worker) => {
      const l = byVillage(worker)
      const { scene } = l
      const { folk } = scene.villages
      const { souls } = scene.works.line
      folk.all.forEach((k) => { k.swims = false })
      souls.arrive(folk.all, () => false)
      expect(folk.all.some((k) => k.swims)).toBe(false)
      const who = folk.all.find((k) => !k.looks.child)!
      who.swims = true
      folk.minds = (_, k) => k.swims
      const at = { col: who.col, row: who.row }
      const home = scene.here.ground!
      l.press('KeyD')
      l.go(40, () => scene.here.ground!.spot !== home.spot)
      l.free()
      const [there] = folk.all.filter((k) => k.swims)
      expect(folk.all.filter((k) => k.swims)).toHaveLength(1)
      expect(there).toBe(who)
      expect(apart(who, moved(at, home, scene.here.ground!))).toBeLessThan(120)
    })
  }, 60_000)

  test('the mark of those who live beyond the ground leads her to them, and goes out when their houses stand in the picture', () => {
    withWorker((worker) => {
      const l = aboard(worker)
      const { scene, go, says } = l
      const { afar } = scene.villages
      const { spot } = scene.here.ground!
      /* People live on land. */
      const cell = [18, 20, 22, 24, 26, 28, 32, 34, 36].map((k) => spot + k).find((k) => {
        const people = peopleWith([farming(k)])
        return bakeGround({ prep: greenPrep, cell: k, find: true, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 }).hamlets.length > 0
      })!
      says.news = quietNews({ people: peopleWith([farming(cell)]), lived: true, peopled: true })
      l.press('KeyD')
      go(3)
      expect([afar.share, afar.whose?.hamlet]).toEqual([1, null])
      expect(afar.to.x).toBeGreaterThan(0.8)
      go(60, () => {
        const { x, y } = afar.to
        l.free()
        l.press(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'KeyD' : 'KeyA') : y > 0 ? 'KeyS' : 'KeyW')
        return afar.sees(scene.near)
      })
      expect(afar.sees(scene.near)).toBe(true)
      expect(scene.here.ground!.spot).not.toBe(spot)
      expect(scene.phase).toBe('low')
      l.free()
      go(2)
      expect(afar.share).toBe(0)
    })
  }, 60_000)
})
