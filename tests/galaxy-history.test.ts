import { describe, expect, test } from 'bun:test'
import { GalaxyChronicle, TYPE_HOLD_S, type ChronicleRow } from '../src/galaxies/chronicle'
import { HOLE_STATE } from '../src/features/smbh'
import { HISTORY_ROWS, galaxyCardLines, galaxyHistory, sparkColumns, SPARK_H, SPARK_W } from '../src/ui/describe'
import { say } from '../src/ui/messages'
import { formatYearsShort, yearsOf, type CosmicClock } from '../src/ui/timeScale'

const RUN_S = 16
const CLOCK: CosmicClock = { time: 5000, epochTime: 3000 }

function row(uid: number, over: Partial<ChronicleRow> = {}): ChronicleRow {
  return { uid, name: `G${uid}`, stars: 50, born: 0, mass: 1000, type: 'IRREGULAR', hole: -1, holeState: HOLE_STATE.none, ...over }
}

const LIVE = { stars: 60, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, galaxySuns: 83333.33333333333, planets: 0, habitable: 0, age: 100 }

function discGalaxy(): GalaxyChronicle {
  const chronicle = new GalaxyChronicle()
  chronicle.observe(2000, [row(1, { stars: 50 })])
  chronicle.observe(2000 + RUN_S, [row(1, { stars: 52, type: 'DISC' })])
  chronicle.observe(2000 + RUN_S + TYPE_HOLD_S, [row(1, { stars: 60, type: 'DISC' })])
  chronicle.observe(2000 + RUN_S + TYPE_HOLD_S + RUN_S, [row(1, { stars: 90, type: 'DISC' })])
  return chronicle
}

describe('galaxy card history', () => {
  test('the since age is the settled type start on the HUD clock, and no shown age passes the HUD age', () => {
    const view = discGalaxy().view(1)!
    const history = galaxyHistory(view, CLOCK)
    expect(history.sinceAge).toBe(view.typeSince - (CLOCK.time - CLOCK.epochTime))
    expect(history.since).toBe(formatYearsShort(yearsOf(history.sinceAge!)))
    expect(history.rows.length).toBeLessThanOrEqual(HISTORY_ROWS)
    for (const r of history.rows) {
      expect(r.age).toBeLessThanOrEqual(CLOCK.epochTime)
    }
    expect(history.sinceAge!).toBeLessThanOrEqual(CLOCK.epochTime)
    expect(history.rows[0].text).toBe(say('galaxyBecomes', 'G1', 'DISC').text)
    expect(history.rows.at(-1)?.text).toBe(say('galaxyForms', 'G1').text)
  })

  test('the newest becomes row and the since clause name the same settled type', () => {
    const view = discGalaxy().view(1)!
    const history = galaxyHistory(view, CLOCK)
    const newest = view.timeline.filter((e) => e.kind === 'type').at(-1)
    expect(newest?.kind === 'type' && newest.to).toBe(view.type)
    expect(history.sinceAge).toBe(newest!.time - (CLOCK.time - CLOCK.epochTime))
  })

  test('a starburst row and an awake core read in the feed wording, newest first', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { stars: 50, hole: 5, holeState: HOLE_STATE.none })])
    chronicle.observe(RUN_S, [row(1, { stars: 120, born: 70, hole: 5, holeState: HOLE_STATE.none })], [], [{ hole: 5, time: RUN_S }])
    const history = galaxyHistory(chronicle.view(1)!, { time: RUN_S, epochTime: RUN_S })
    expect(history.rows.map((r) => r.text)).toEqual([say('coreAwakens', 'G1').text, say('galaxyBursts', 'G1').text, say('galaxyForms', 'G1').text])
    expect(history.rows[0].time).toBe(formatYearsShort(yearsOf(RUN_S)))
  })

  test('the card type line carries the since clause only when history is given', () => {
    const plain = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'STANDARD DISC', LIVE)
    expect(plain.type).toBe('TYPE STANDARD DISC')
    expect(plain.typeTip).toBe('A flat disc, most of its stars turning the same way')
    expect(plain.type.includes('SINCE')).toBe(false)
    expect(plain.history).toBeUndefined()
    const history = galaxyHistory(discGalaxy().view(1)!, CLOCK)
    const card = galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'STANDARD DISC', LIVE, undefined, undefined, undefined, history)
    expect(card.type).toBe(`${plain.type} · SINCE ${history.since}`)
    expect(card.history).toBe(history)
  })

  test('the sparkline has one column per pixel, scaled to its own range, and flat when constant', () => {
    const rising = sparkColumns([
      { t: 0, v: 10 },
      { t: 100, v: 20 },
    ])
    expect(rising.length).toBe(SPARK_W)
    expect(rising[0].h).toBe(1)
    expect(rising[SPARK_W - 1].h).toBe(SPARK_H)
    expect(rising.every((c) => c.y + c.h === SPARK_H)).toBe(true)
    const flat = sparkColumns([
      { t: 0, v: 5 },
      { t: 100, v: 5 },
    ])
    expect(new Set(flat.map((c) => c.h)).size).toBe(1)
    expect(sparkColumns([])).toEqual([])
  })
})
