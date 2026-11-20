import { describe, expect, test } from 'bun:test'
import { ToastPacer, ROUTINE_TOAST_GAP_MS } from '../src/ui/toastPolicy'
import { FIRST_STAR, TITLE_GAP_MS, TITLE_TOTAL_MS, TitleScheduler, type TitleBeat } from '../src/ui/titleCard'
import { galaxyHistory } from '../src/ui/describe'
import type { CosmicClock } from '../src/ui/timeScale'
import type { ChronicleView } from '../src/galaxies/chronicle'
import { say } from '../src/ui/messages'

describe('toast pacing', () => {
  test('routine toasts arrive at most once per gap, while first-of-kind toasts always show', () => {
    const pacer = new ToastPacer()
    const routine = say('typeIa')
    const first = say('firstNova')
    expect(pacer.admit([routine], 0, 4)).toEqual([routine])
    expect(pacer.admit([routine], ROUTINE_TOAST_GAP_MS - 1, 4)).toEqual([])
    expect(pacer.admit([first], ROUTINE_TOAST_GAP_MS - 1, 4)).toEqual([first])
    expect(pacer.admit([routine], ROUTINE_TOAST_GAP_MS, 4)).toEqual([routine])
  })

  test('above 8x only first-of-kind and player-star toasts show', () => {
    const pacer = new ToastPacer()
    const adopted = say('starAdopted', 'Lighthouse')
    expect(pacer.admit([say('typeIa'), say('firstTidal'), adopted], 0, 16)).toEqual([say('firstTidal'), adopted])
    expect(pacer.admit([say('typeIa')], 0, 8)).toEqual([say('typeIa')])
  })
})

describe('title queue', () => {
  test('a first-of-kind beat is never dropped when the queue is full of routine beats', () => {
    const scheduler = new TitleScheduler()
    const routine: TitleBeat = { title: 'ROUTINE', sub: 'routine', first: false }
    scheduler.request(routine, 0)
    for (let i = 0; i < 4; i++) {
      scheduler.request(routine, 0)
    }
    scheduler.request(FIRST_STAR, 0)
    const titles: string[] = []
    for (let at = 0; at < 10 * (TITLE_TOTAL_MS + TITLE_GAP_MS); at += 500) {
      const frame = scheduler.update(at)
      if (frame !== null && frame.beat.title !== titles[titles.length - 1]) {
        titles.push(frame.beat.title)
      }
    }
    expect(titles).toContain(FIRST_STAR.title)
  })
})

describe('galaxy history roll-up', () => {
  const clock: CosmicClock = { time: 1000, epochTime: 0 }
  const core = (time: number) => ({ kind: 'core' as const, time, uid: 1, name: 'G1', awake: true })
  const burst = (time: number, births: number) => ({ kind: 'burst' as const, time, uid: 1, name: 'G1', births })
  const view: ChronicleView = {
    uid: 1,
    name: 'G1',
    type: 'SPIRAL',
    typeSince: 0,
    archived: false,
    samples: [],
    timeline: [core(100), burst(200, 10), core(300), burst(400, 30), core(500), burst(600, 30), core(700), burst(800, 90)],
  }

  test('repeated core awakenings and starbursts collapse into one row each', () => {
    const rows = galaxyHistory(view, clock).rows.map((r) => r.text)
    expect(rows.filter((t) => t.startsWith('core awakened 4 times · last '))).toHaveLength(1)
    expect(rows).toContain('the 4th burst, 3× the last')
    expect(rows.filter((t) => t.includes('bursting with new stars'))).toHaveLength(0)
  })
})
