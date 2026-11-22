import { describe, expect, test } from 'bun:test'
import { ToastPacer } from '../src/ui/toastPolicy'
import { FIRST_STAR, TITLE_GAP_MS, TITLE_TOTAL_MS, TitleScheduler, type TitleBeat } from '../src/ui/titleCard'
import { galaxyHistory } from '../src/ui/describe'
import type { CosmicClock } from '../src/ui/timeScale'
import type { ChronicleView } from '../src/galaxies/chronicle'
import { say } from '../src/ui/messages'

describe('toast pacing', () => {
  test('only first-of-kind and saved-star toasts show; routine ones never do', () => {
    const pacer = new ToastPacer()
    const routine = say('typeIa')
    const first = say('firstNova')
    const adopted = say('starAdopted', 'Lighthouse')
    expect(pacer.admit([routine, first, adopted])).toEqual([first, adopted])
    expect(pacer.admit([routine])).toEqual([])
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
    expect(rows.filter((t) => t.startsWith('Core awakened 4 times · last '))).toHaveLength(1)
    expect(rows).toContain('The 4th burst, 3× the last')
    expect(rows.filter((t) => t.includes('bursting with new stars'))).toHaveLength(0)
  })
})
