import { describe, expect, spyOn, test } from 'bun:test'
import { DangerPace, SLOW_RATE, type DangerPaceDeps } from '../src/app/people/pace/dangerPace'
import { CAME_THROUGH_MS, CLIMB_STEP_MS, DANGER_OVER_MS, END_BACK_MS, STATE_DWELL_MS } from '../src/app/people/view/peopleState.constants'
import { CIV_FLAG } from '../src/features/civs/frame'
import { PATTERN } from '../src/systems/civ/patterns'
import { PeopleKey } from '../src/ui/people/peopleKey'
import type { PeopleKeyView } from '../src/ui/people/peopleCard.types'
import { ENDURED_WHY } from '../src/ui/people/peopleText'
import { ask, noTips, people, type PeopleRig, StubSpeed, withPeople } from './helpers/peopleRig'
import { type StubElement, withStubDom } from './helpers/stubDom'

const FAST = SLOW_RATE * 8
const eye = (r: PeopleRig): StubElement => r.part('people-card').find((node) => node.attributes['aria-pressed'] !== undefined && (node.dataset.tip ?? '').startsWith('Watch'))[0]

describe('which people the card shows', () => {
  test('the selected one, with three keys, and nothing once the selection goes', () => {
    withPeople((r) => {
      r.tick()
      expect(r.shown()).toBe(false)
      r.select('p3', 3)
      r.tick()
      expect([r.who(), r.title(), r.labels().length]).toEqual(['People 3', 'Steady', 3])
      r.select('', -1)
      r.tick()
      expect(r.shown()).toBe(false)
    })
  })

  test('the eye watches them and stops watching; the card stays both times', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      eye(r).click()
      expect([r.at.watched, r.who()]).toEqual([3, 'People 3'])
      r.select('', -1)
      r.tick()
      expect([r.who(), r.desk.endedStands]).toEqual(['People 3', false])
      eye(r).click()
      r.tick()
      expect([r.at.watched, r.who()]).toEqual([-1, 'People 3'])
    })
  })

  test('the switch turns at once, also while the clock stands and the sim cannot answer yet', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      const key = r.named('Let them ask me')
      expect(key.attributes['aria-pressed']).toBe('false')
      key.click()
      expect([key.attributes['aria-pressed'], r.did.at(-1)]).toEqual(['true', 'ask 3 true'])
    })
  })

  test('the title keeps its few seconds however fast the clock runs', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      const info = people({ pattern: PATTERN.golden })
      r.book.civs.set(3, info)
      r.at.now += 50
      r.tick()
      expect(r.title()).toBe('Steady')
      r.at.now += STATE_DWELL_MS
      r.tick()
      expect(r.title()).toBe('A golden age')
    })
  })
})

describe('the end on the card', () => {
  test('a selected people that ends stays, with its ruins, the look-back and the next people', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      spyOn(r.sights, 'targetOf').mockReturnValue({ subject: { kind: 'system', id: 10, sysId: 10 }, x: 0, y: 0, time: 0 })
      r.end(3)
      Object.assign(r.side, { place: '', civ: -1, open: false })
      for (let k = 0; k < 5; k++) {
        r.at.now += 60_000
        r.tick()
      }
      expect([r.who(), r.title(), r.labels(), r.desk.endedStands]).toEqual(['People 3', 'They faded', ['See their ruins', 'Look back', 'Next people'], true])
      r.named('Look back').click()
      expect(r.did.at(-1)).toBe('back 3')
      r.named('Next people').click()
      r.tick()
      expect([r.did, r.who()]).toEqual([['back 3', 'pick 9', 'back closed'], 'People 9'])
    }, { civs: [people(), people({ id: 9 })] })
  })

  test('its largest heir is the first key, and a press goes on with that people', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      r.book.civs.set(11, people({ id: 11, parent: 3, born: r.at.year, lights: 4 }))
      r.book.civs.set(12, people({ id: 12, parent: 3, born: r.at.year, lights: 7 }))
      r.end(3)
      r.tick()
      expect([r.title(), r.labels()[0]]).toEqual(['They broke apart', 'Watch the P12'])
      r.keys()[0].click()
      r.tick()
      expect([r.at.watched, r.who()]).toEqual([12, 'People 12'])
    })
  })

  test('the ✕ closes it for good, and so does another selection of the player', () => {
    for (const leave of ['close', 'select'] as const) {
      withPeople((r) => {
        r.select('p3', 3)
        r.tick()
        r.end(3)
        r.tick()
        expect(r.shown()).toBe(true)
        if (leave === 'close') {
          r.desk.close()
        } else {
          r.select('a star', -1)
        }
        r.tick()
        r.tick()
        expect(r.shown()).toBe(false)
      })
    }
  })
})

describe('the danger on the card', () => {
  test('one that comes through a brink is amber for ten seconds; then it is the line of a calm people', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      const line = (): string => r.part('people-why').textContent
      const amber = (): boolean => r.part('people-card').classList.contains('is-warn')
      r.book.rev++
      r.book.civs.set(3, people({ flags: CIV_FLAG.endured }))
      r.at.now += STATE_DWELL_MS
      r.tick()
      expect([r.title(), amber(), line()]).toEqual(['On their last chance', true, ENDURED_WHY])
      r.at.now += CAME_THROUGH_MS
      r.tick()
      expect([r.title(), amber(), line()]).toEqual(['Steady', false, ENDURED_WHY])
    })
  })

  test('an end in sight is amber and leaves the clock; a near end is red, slows it once and offers to run on', () => {
    withPeople((r) => {
      r.speed.effective = FAST
      r.book.civs.set(3, people({ flags: CIV_FLAG.endured, endIn: 90e6 }))
      r.select('p3', 3)
      r.tick()
      r.tick()
      const card = r.part('people-card')
      expect([r.title(), card.classList.contains('is-warn'), r.speed.effective]).toEqual(['In their twilight', true, FAST])
      r.book.civs.set(3, people({ flags: CIV_FLAG.endured, endIn: 12e6 }))
      r.tick()
      expect([r.title(), card.classList.contains('is-danger'), r.speed.effective, r.labels()[2]]).toEqual(['Close to their end', true, SLOW_RATE, 'Slowed for you'])
      r.keys()[2].click()
      r.at.now += STATE_DWELL_MS
      r.tick()
      expect([r.speed.effective, r.labels()[2]]).toEqual([FAST, 'Slow down'])
    })
  })
})

describe('the one slowing of the clock', () => {
  const rig = (over: Partial<DangerPaceDeps> = {}) => {
    const speed = new StubSpeed()
    speed.effective = FAST
    const at = { now: 0, held: false, theirs: false }
    const near = new Set([3])
    const pace = new DangerPace({ speed, syncSpeed: () => {}, theirs: () => at.theirs, held: () => at.held, near: (civ) => near.has(civ), now: () => at.now, dropAtOnce: () => {}, ...over })
    /* One tick at a time of the page, with the people on the card. */
    const step = (civ: number, now: number, ended = false): number => {
      at.now = now
      pace.step(civ, ended)
      return speed.effective
    }
    const run = (civ: number, from: number, to: number, ended = false): number => {
      for (let now = from; now <= to; now += CLIMB_STEP_MS) {
        step(civ, now, ended)
      }
      return speed.effective
    }
    return { speed, pace, at, near, step, run }
  }
  type Rig = ReturnType<typeof rig>

  test('once for each danger, and the old speed comes back when it has passed', () => {
    const { near, step, pace } = rig()
    expect([step(3, 0), pace.slowed(3), pace.resting]).toEqual([SLOW_RATE, true, FAST])
    near.clear()
    expect(step(3, 10)).toBe(SLOW_RATE)
    const seen = [0, 1, 2].map((k) => step(3, DANGER_OVER_MS + k * CLIMB_STEP_MS))
    expect([seen, pace.resting]).toEqual([[SLOW_RATE * 2, SLOW_RATE * 4, FAST], null])
    near.add(3)
    expect(step(3, 2 * DANGER_OVER_MS)).toBe(SLOW_RATE)
  })

  test('a speed the player picks holds for that danger, and so does "run on"', () => {
    const own: ((one: Rig) => void)[] = [({ speed }) => speed.setRate(SLOW_RATE * 4), ({ speed }) => speed.setRate(SLOW_RATE), ({ pace }) => pace.runOn()]
    for (const act of own) {
      const one = rig()
      one.step(3, 0)
      act(one)
      const chosen = one.speed.effective
      expect([one.run(3, 1000, 3 * DANGER_OVER_MS), one.pace.slowed(3), one.pace.resting]).toEqual([chosen, false, null])
    }
  })

  test('a danger that finds the clock kept by something else is still to come, and slows it once that lets go', () => {
    const waits: [(one: Rig) => void, (one: Rig) => void][] = [
      [({ at }) => (at.held = true), ({ at }) => (at.held = false)],
      [({ speed }) => (speed.isLocked = true), ({ speed }) => (speed.isLocked = false)],
      [({ speed }) => (speed.paused = true), ({ speed }) => (speed.paused = false)],
      [({ step }) => step(-1, 0), () => {}],
    ]
    for (const [keep, letGo] of waits) {
      const one = rig()
      keep(one)
      const before = one.speed.isLocked || one.speed.paused || one.at.held ? one.run(3, 0, 5000) : one.run(-1, 0, 5000)
      letGo(one)
      expect([before, one.step(3, 6000)]).toEqual([FAST, SLOW_RATE])
    }
    const slow = rig()
    slow.speed.effective = SLOW_RATE / 2
    expect(slow.step(3, 0)).toBe(SLOW_RATE / 2)
  })

  test('the card that leaves for a while gives the pace back, and the same danger does not slow it twice', () => {
    const { step, run } = rig()
    expect([step(3, 0), step(-1, 100), run(-1, 200, 5000), run(3, 5100, 9000)]).toEqual([SLOW_RATE, FAST, FAST, FAST])
  })

  test('a player who refuses while the clock is still kept is not slowed for that danger', () => {
    const { at, pace, step, run } = rig()
    at.held = true
    step(3, 0)
    pace.refuse(3)
    at.held = false
    expect(run(3, 100, 4000)).toBe(FAST)
  })

  const afterEnd = (theirs: boolean, meanwhile: (one: Rig) => void): number => {
    const one = rig()
    one.at.theirs = theirs
    one.step(3, 0)
    if (theirs) {
      one.speed.setRate(SLOW_RATE)
    }
    one.near.clear()
    one.step(3, 100, true)
    expect(one.step(3, 99 + END_BACK_MS, true)).toBe(SLOW_RATE)
    meanwhile(one)
    return one.run(-1, 100 + END_BACK_MS, 3 * END_BACK_MS)
  }

  test('some seconds after the end it goes back by itself, also when the card is closed or their own pace was slowed', () => {
    expect([afterEnd(false, () => {}), afterEnd(true, () => {})]).toEqual([FAST, FAST])
  })

  test('not once the player touched the clock, paused it, or went on to something else', () => {
    const still = ({ speed, step }: Rig): void => {
      speed.paused = true
      step(3, 100 + END_BACK_MS, true)
      speed.paused = false
    }
    expect([({ speed }: Rig) => speed.setRate(SLOW_RATE), still, ({ pace }: Rig) => pace.chosen()].map((act) => afterEnd(false, act))).toEqual([SLOW_RATE, SLOW_RATE, SLOW_RATE])
    expect(afterEnd(false, ({ speed }) => speed.setRate(SLOW_RATE * 2))).toBe(SLOW_RATE * 2)
  })

  test('watching them or their heir gives the old speed back first', () => {
    for (const civ of [3, 12]) {
      const { step, near, pace, speed } = rig()
      step(3, 0)
      if (civ === 12) {
        near.clear()
        step(3, 100, true)
      }
      pace.handOver(civ)
      expect([speed.effective, pace.slowed(3)]).toEqual([FAST, civ === 3])
    }
  })

  test('a watched people that ends: the pick from before watching comes back, and at once when the player goes on', () => {
    const wait = rig()
    wait.near.clear()
    wait.speed.effective = SLOW_RATE
    wait.pace.watchedEnded(FAST)
    expect([wait.step(3, 0, true), wait.pace.resting, wait.run(3, END_BACK_MS, 2 * END_BACK_MS, true)]).toEqual([SLOW_RATE, FAST, FAST])
    const go = rig()
    go.speed.effective = SLOW_RATE
    go.pace.watchedEnded(FAST)
    go.pace.chosen()
    expect(go.speed.effective).toBe(FAST)
    const down = rig()
    down.pace.watchedEnded(SLOW_RATE * 2)
    expect(down.speed.effective).toBe(SLOW_RATE * 2)
  })
})

describe('a key under the pointer', () => {
  const view = (id: string, run: () => void = () => {}): PeopleKeyView => ({ id, picture: { ui: 'play' }, label: id, does: '', tip: '', look: 'plain', off: false, run })

  test('it never turns into another one there; it does when the pointer leaves, or at once by its own press', () => {
    const clock = spyOn(performance, 'now').mockReturnValue(10_000)
    try {
      withStubDom((ui) => {
        const pressed: string[] = []
        const key = new PeopleKey(noTips)
        const node = key.root as unknown as StubElement
        ui.append(node)
        key.show(view('trade', () => pressed.push('trade')))
        node.fire('pointerenter')
        key.show(view('home', () => pressed.push('home')))
        node.click()
        expect([key.id, pressed]).toEqual(['trade', ['trade']])
        key.show(view('home', () => pressed.push('home')))
        expect(key.id).toBe('home')
        clock.mockReturnValue(20_000)
        key.show(view('lost'))
        expect(key.id).toBe('home')
        node.fire('pointerleave')
        expect(key.id).toBe('lost')
      })
    } finally {
      clock.mockRestore()
    }
  })

  test('nor under the focus of the keyboard; the node stays, so the focus is never lost', () => {
    withStubDom((ui) => {
      const key = new PeopleKey(noTips)
      const node = key.root as unknown as StubElement
      ui.append(node)
      node.matches = () => true
      key.show(view('slow'))
      key.show(view('run'))
      expect(key.id).toBe('slow')
      node.matches = () => false
      node.fire('blur')
      expect(key.id).toBe('run')
    })
  })

  test('another question or its end takes no press meant for the old keys, by the pointer or the keyboard', () => {
    withPeople((r) => {
      r.asks.push(ask(3, 0), { ...ask(9, 0), deadline: 160 })
      r.tick()
      const [key] = r.keys()
      const root = r.part('people-card')
      const active = (): unknown => (globalThis.document as { activeElement: unknown }).activeElement
      key.fire('pointerenter')
      key.click()
      expect(r.chosen).toEqual([])
      r.at.now += 1000
      key.focus()
      key.click()
      expect(r.chosen).toEqual([['3:0', 0]])
      for (let k = 0; k < 30 && r.who() !== 'People 9'; k++) {
        r.at.now += 100
        r.tick()
      }
      expect([r.who(), active() === root]).toEqual(['People 9', true])
      key.click()
      expect(r.chosen.length).toBe(1)
      key.fire('pointerleave')
      key.fire('pointerenter')
      key.click()
      expect(r.chosen.at(-1)).toEqual(['9:0', 0])
    }, { civs: [people(), people({ id: 9 })] })
  })

  test('a late answer does not turn the switch that takes its place', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.asks.push(ask(3, 0))
      r.tick()
      const key = r.keys()[1]
      key.fire('pointerenter')
      r.close('3:0', -1)
      for (let k = 0; k < 60 && key.dataset.key !== 'ask'; k++) {
        r.at.now += 100
        r.tick()
      }
      key.click()
      expect([key.dataset.key, r.did.filter((one) => one.startsWith('ask'))]).toEqual(['ask', []])
      r.at.now += 1000
      key.click()
      expect(r.did.at(-1)).toBe('ask 3 true')
    })
  })

  test('a key kept under the pointer does nothing for the next people until it is left', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      const key = r.keys()[1]
      key.fire('pointerenter')
      r.select('p9', 9)
      r.tick()
      r.at.now += 60_000
      key.click()
      expect([r.who(), r.did]).toEqual(['People 9', []])
      key.fire('pointerleave')
      key.click()
      expect(r.did).toEqual(['ask 9 true'])
    }, { civs: [people(), people({ id: 9 })] })
  })

  test('a card that closed and came back takes the first press', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      r.keys()[1].fire('pointerenter')
      r.select('', -1)
      r.tick()
      r.select('p3', 3)
      r.tick()
      r.keys()[1].click()
      expect(r.did).toEqual(['ask 3 true'])
    })
  })
})
