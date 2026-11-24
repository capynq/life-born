import { describe, expect, test } from 'bun:test'
import { HELD_LIMIT, TourToastGate, type GateCamera } from '../src/app/tourToasts'
import { say, type Message } from '../src/ui/messages'
import { observedToasts, type ToastDisplay } from '../src/ui/toastPolicy'
import { noSubject } from '../src/ui/feedTypes'

const camera: GateCamera = { x: 0, y: 0, viewW: 400, viewH: 200, worldToScreenX: (x) => 200 + x, worldToScreenY: (y) => 100 + y }
const client = { latest: null }

function at(message: Message, x: number, y: number): Message {
  return { ...message, where: { subject: noSubject(), x, y, time: 0 } }
}

function rig() {
  let tick = 0
  const gate = new TourToastGate(camera, client)
  const shown: string[] = []
  const logged: string[] = []
  const display: ToastDisplay = { push: (texts) => void shown.push(...texts) }
  const sink = observedToasts(display, (m) => void logged.push(m.text), () => false, undefined, { clock: () => (tick += 10000), later: () => () => undefined }, gate)
  return { gate, sink, shown, logged }
}

describe('toasts while the idle tour runs', () => {
  test('nothing changes while the tour is off', () => {
    const r = rig()
    r.sink.push([at(say('supernova'), 9000, 0)])
    expect(r.shown).toEqual([say('supernova').text])
  })

  test('a toast about a place out of view does not show, and one in view or with no place does', () => {
    const r = rig()
    r.gate.active = true
    r.sink.push([at(say('whiteDwarf'), 9000, 0)])
    expect(r.shown).toEqual([])
    r.sink.push([at(say('whiteDwarf'), 10, 10)])
    expect(r.shown).toEqual([say('whiteDwarf').text])
    r.sink.push([say('pulsar')])
    expect(r.shown.length).toBe(2)
  })

  test('the log still sees every toast, held or not, and a release adds no log row', () => {
    const r = rig()
    r.gate.active = true
    r.sink.push([at(say('supernova'), 9000, 0), at(say('whiteDwarf'), 9000, 0)])
    expect(r.logged.length).toBe(2)
    r.gate.active = false
    r.sink.releaseHeld?.()
    expect(r.logged.length).toBe(2)
  })

  test('a first out of view waits for the player and shows on release; a hint toast is never held', () => {
    const r = rig()
    r.gate.active = true
    r.sink.push([at(say('supernova'), 9000, 0)])
    expect(r.shown).toEqual([])
    r.gate.active = false
    r.sink.releaseHeld?.()
    expect(r.shown).toEqual([say('supernova').text])
    r.gate.active = true
    r.sink.hint('A hint')
    expect(r.shown.length).toBe(2)
  })

  test('only a few firsts are kept, the newest', () => {
    const r = rig()
    r.gate.active = true
    for (let k = 0; k < HELD_LIMIT + 2; k++) {
      r.sink.push([at(say('starCollision'), 9000 + k, 0)])
    }
    expect(r.gate.take().length).toBe(HELD_LIMIT)
  })

  test('a saved-body toast out of view waits for the player and shows on release', () => {
    const r = rig()
    r.gate.active = true
    r.sink.push([at(say('yourStarGiant', 'Your star swells'), 9000, 0), at(say('savedEvent', 'A saved event'), 9000, 0), at(say('savedWorldBack', 'Mira'), 9000, 0), at(say('starAdopted', 'Sol'), 9000, 0)])
    expect(r.shown).toEqual([])
    r.gate.active = false
    r.sink.releaseHeld?.()
    expect(r.shown).toEqual(['Your star swells', 'A saved event', 'Mira is back in the habitable zone', say('starAdopted', 'Sol').text])
  })

  test('a saved-body toast in view shows at once, and one out of view is held', () => {
    const r = rig()
    r.gate.active = true
    r.sink.push([at(say('savedEvent', 'Near'), 10, 10)])
    expect(r.shown).toEqual(['Near'])
    r.sink.push([at(say('savedEvent', 'Far'), 9000, 0)])
    expect(r.gate.take().length).toBe(1)
  })

  test('firsts do not push a saved-body toast out of a full list', () => {
    const r = rig()
    r.gate.active = true
    r.sink.push([at(say('savedEvent', 'Mine'), 9000, 0)])
    for (let k = 0; k < HELD_LIMIT + 3; k++) {
      r.sink.push([at(say('starCollision'), 9000 + k, 0)])
    }
    const held = r.gate.take()
    expect(held.length).toBe(HELD_LIMIT)
    expect(held.some((h) => h.message.text === 'Mine')).toBe(true)
    expect(held.filter((h) => h.message.key === 'starCollision').length).toBe(HELD_LIMIT - 1)
  })

  test('when the list is all saved, the oldest goes', () => {
    const r = rig()
    r.gate.active = true
    for (let k = 0; k <= HELD_LIMIT; k++) {
      r.sink.push([at(say('savedEvent', `s${k}`), 9000 + k, 0)])
    }
    expect(r.gate.take().map((h) => h.message.text)).toEqual(Array.from({ length: HELD_LIMIT }, (_, k) => `s${k + 1}`))
  })

  test('the box wraps: a place across the period edge counts as in view', () => {
    const wrapped = new TourToastGate(camera, { latest: { period: 1000 } as never })
    wrapped.active = true
    expect(wrapped.holds(at(say('supernova'), 990, 0))).toBe(false)
    expect(wrapped.holds(at(say('supernova'), 500, 0))).toBe(true)
  })
})
