import { expect, test } from 'bun:test'
import { Berth } from '../src/story/station/berth'
import { PLANS } from '../src/story/station/plans/plans'
import { yardPlan } from '../src/story/station/plans/yard'
import { Eyes } from '../src/story/station/view/eyes'
import { StationZoom } from '../src/story/station/zoom/stationZoom'
import type { World } from '../src/story/system/storySystem'
import { asFirst } from './helpers/yardRig'

const world = { x: 100, y: 50, vx: 0, vy: 0, r: 40 } as World
const PLAN = { ...PLANS, yard: yardPlan(asFirst, () => ({ ship: 0, grown: 0, bays: 0, on: new Set<number>() })) }

/* The cell the station's middle stands on, seen from the ship and by him out there. */
test.each(['watch', 'relay', 'yard'] as const)('%s: he steps out and comes back without a jump, in a picture of any size', (kind) => {
  const plan = PLAN[kind]
  for (const [w, h] of [[720, 450], [721, 450], [720, 451], [853, 480], [640, 401], [801, 533], [963, 601]]) {
    const berth = new Berth(world, plan)
    for (let k = 0; k < 2000; k++) {
      berth.hold({ x: berth.x, y: berth.y, vx: 0, vy: 0, heading: 0, turn: 0 }, 1 / 60)
    }
    const seen = (): [number, number] => {
      const view = { x: 0, y: 0, zoom: 3, out: 1 }
      berth.bend(view, w, h)
      const g = berth.size(view.zoom)
      return [Math.round((berth.x - view.x) * view.zoom + w / 2 - plan.dock.x * g), Math.round((berth.y - view.y) * view.zoom + h / 2 - plan.dock.y * g)]
    }
    const eyes = new Eyes(plan, false, berth.zoom)
    const who = { x: plan.dock.out, y: plan.dock.sole - 8, inside: false, lost: false }
    eyes.begin(who, w, h)
    expect([w, h, ...seen()]).toEqual([w, h, -eyes.left(w), -eyes.top(h)])
    for (const x of [who.x + 37.3, who.x + 211.8]) {
      for (let k = 0; k < 400; k++) {
        eyes.step(1 / 60, { ...who, x }, w, h)
      }
      berth.comes(eyes, w, h)
      expect([w, h, ...seen()]).toEqual([w, h, -eyes.left(w), -eyes.top(h)])
    }
  }
})

test.each(['watch', 'relay', 'yard'] as const)('%s: so he does from the rung where all of it is seen, and from nearer than its own cells', (kind) => {
  const plan = PLAN[kind]
  const who = { x: plan.dock.out, y: plan.dock.sole - 8, inside: false, lost: false }
  for (const [w, h] of [[720, 450], [721, 451]]) {
    for (const notches of [9, -9]) {
      const zoom = new StationZoom(plan)
      const berth = new Berth(world, plan, zoom)
      const eyes = new Eyes(plan, false, zoom)
      const lies = (): void => {
        for (let k = 0; k < 1200; k++) {
          berth.hold({ x: berth.x, y: berth.y, vx: 0, vy: 0, heading: 0, turn: 0 }, 1 / 60)
        }
      }
      lies()
      zoom.turn(notches, false)
      lies()
      expect([zoom.rests, zoom.z]).toEqual([true, notches > 0 ? zoom.least : 3])
      eyes.begin(who, w, h)
      const [x, y] = [-Math.round(eyes.x * berth.scale - w / 2), -Math.round(eyes.y * berth.scale - h / 2)]
      if (notches < 0) {
        const [dx, dy] = [(who.x - eyes.x) * 3, (who.y - eyes.y) * 3]
        expect([Math.abs(dx) < w / 2, Math.abs(dy) < h / 2]).toEqual([true, true])
        continue
      }
      const view = { x: 0, y: 0, zoom: 3, out: 1 }
      berth.bend(view, w, h)
      const g = berth.size(view.zoom)
      expect(g).toBe(zoom.least)
      const at = [(berth.x - view.x) * view.zoom + w / 2 - plan.dock.x * g, (berth.y - view.y) * view.zoom + h / 2 - plan.dock.y * g]
      expect([Math.abs(at[0] - x) <= 0.51, Math.abs(at[1] - y) <= 0.51]).toEqual([true, true])
    }
  }
})
