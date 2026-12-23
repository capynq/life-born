import { describe, expect, test } from 'bun:test'
import { FEED_TYPES, type FeedRecord } from '../src/worker/feed'
import { FeedLog } from '../src/ui/feedLog'
import { recordDraft } from '../src/ui/feedDraft'
import type { FeedDraft, FeedWorld } from '../src/ui/feedTypes'
import { SCENE_ART } from '../src/ui/scenes/brush'
import { checkedLook, huesOf, keyOfScene, sceneOf, type SceneSubject } from '../src/ui/scenes/look'
import { paintScene, ScenePictures } from '../src/ui/scenes/paint'
import { BOOK_SCENE, BURST_SCENE, MESSAGE_SCENE, PIN_SCENE, STORY_SCENES, SUBJECT_SCENE } from '../src/ui/scenes/scene.constants'

const world: FeedWorld = {
  now: () => 0,
  bodyAt: () => undefined,
  hostStarOf: () => undefined,
  systemHabitable: () => false,
  galaxyAt: () => undefined,
  galaxyUid: () => undefined,
  designation: () => 'A',
  planetName: () => 'A b',
  haloName: () => undefined,
  galaxyNameOfBody: () => undefined,
  lookOf: (subject) => (subject.kind === 'star' ? { tempK: 4321 } : undefined),
}

const record = (type: FeedRecord['type'], extra: Partial<FeedRecord> = {}): FeedRecord => ({ type, time: 1, subjectId: 7, otherId: -1, x: 0, y: 0, value: 12, ...extra })

describe('the story scenes (LB-134)', () => {
  test('every scene paints a full picture of its own, the same each time', () => {
    const seen = new Map<string, string>()
    for (const scene of STORY_SCENES) {
      const art = paintScene({ scene, seed: 11, hue: 2, hue2: 5 })
      expect(art.length).toBe(SCENE_ART * SCENE_ART)
      expect(new Set(art).size).toBeGreaterThanOrEqual(4)
      const text = art.join(',')
      expect(seen.get(text)).toBeUndefined()
      seen.set(text, scene)
      expect(paintScene({ scene, seed: 11, hue: 2, hue2: 5 }).join(',')).toBe(text)
    }
  })

  test('every scene belongs to some event', () => {
    const used = new Set<string>([...Object.values(PIN_SCENE), ...Object.values(BURST_SCENE), ...Object.values(BOOK_SCENE), ...Object.values(SUBJECT_SCENE), ...Object.values(MESSAGE_SCENE)])
    for (const type of FEED_TYPES) {
      used.add(recordDraft(record(type), world).look?.scene ?? '')
    }
    for (const scene of ['impact', 'lifeEnds', 'choice', 'war', 'minds', 'last', 'lastWorld']) {
      used.add(scene)
    }
    expect(STORY_SCENES.filter((scene) => !used.has(scene))).toEqual([])
  })

  test('a picture is painted from its subject: a star by its heat, a contact by both hues, a world by its kind', () => {
    const differs = (a: Parameters<typeof paintScene>[0], b: Parameters<typeof paintScene>[0]): void => expect(paintScene(a).join()).not.toBe(paintScene(b).join())
    differs({ scene: 'ignite', seed: 3, tempK: 3200 }, { scene: 'ignite', seed: 3, tempK: 9800 })
    differs({ scene: 'contact', seed: 3, hue: 0, hue2: 7 }, { scene: 'contact', seed: 3, hue: 0, hue2: 4 })
    differs({ scene: 'world', seed: 3, cls: 'ocean' }, { scene: 'world', seed: 3, cls: 'desert' })
    expect(huesOf([-1, 4])).toEqual({ hue2: 4 })
  })

  test('a row names its scene by its event, then its pin, its burst and its subject', () => {
    const row = { id: 9, subject: { kind: 'galaxy' as const, id: 4 } }
    expect(sceneOf(row)).toEqual({ scene: 'forms', seed: 4 })
    expect(sceneOf({ ...row, burst: 'nova' }).scene).toBe('flare')
    expect(sceneOf({ ...row, burst: 'nova', pin: 'firstMerger' }).scene).toBe('merge')
    expect(sceneOf({ ...row, pin: 'firstMerger', look: { scene: 'war', seed: 2 } })).toEqual({ scene: 'war', seed: 2 })
    expect(sceneOf({ id: 9, subject: { kind: 'none', id: -1 } }).seed).toBe(9)
  })

  test('the log reads the subject once, for a row the story may keep, and the event has the last word', () => {
    let reads = 0
    const log = new FeedLog(50, { lookOf: () => { reads++; return { tempK: 4321, seed: 5 } } })
    const draft: FeedDraft = { tier: 'notable', text: 'a', time: 0, subject: { kind: 'star', id: 1 }, source: 'sim', look: { scene: 'hole', tempK: 9000 } }
    expect(log.push(draft).look).toEqual({ scene: 'hole', tempK: 9000, seed: 5 })
    log.push({ ...draft, text: 'b', tier: 'routine' })
    log.push({ ...draft, text: 'c', subject: { kind: 'none', id: -1 } })
    expect(reads).toBe(1)
    const again = new FeedLog(50)
    again.importState(JSON.parse(JSON.stringify(log.exportState())))
    expect(again.visible('all').map((e) => e.look)).toEqual(log.visible('all').map((e) => e.look))
  })

  test('a birth keeps the heat the star was born with', () => {
    const look = recordDraft(record('starBorn', { value: 6 }), world).look
    expect(look?.scene).toBe('ignite')
    expect(look?.tempK).toBeLessThan(5000)
  })

  test('each picture is painted once, one step a turn, and handed over at once after that', () => {
    const turns: (() => void)[] = []
    const pictures = new ScenePictures((run) => void turns.push(run))
    const got: string[] = []
    const subject = sceneOf({ id: 1, subject: { kind: 'planet', id: 3 } })
    pictures.want(subject, () => got.push('a'))
    pictures.want({ ...subject }, () => got.push('b'))
    expect(got).toEqual([])
    let count = 0
    while (turns.length > 0) {
      expect(turns.length).toBe(1)
      turns.shift()?.()
      count++
    }
    expect(count).toBe(3)
    expect(got).toEqual(['a', 'b'])
    pictures.want(subject, () => got.push('c'))
    expect(turns.length).toBe(0)
    expect(got).toEqual(['a', 'b', 'c'])
    expect(keyOfScene(subject)).toBe(keyOfScene({ ...subject }))
  })

  test('a picture that cannot be painted shows a plain one, is not kept and stops no other', () => {
    const turns: (() => void)[] = []
    const pictures = new ScenePictures((run) => void turns.push(run))
    const run = (): void => {
      while (turns.length > 0) {
        turns.shift()?.()
      }
    }
    const got: string[] = []
    const bogus = { scene: 'fromTomorrow', seed: 3 } as unknown as SceneSubject
    pictures.want(bogus, () => got.push('bogus'))
    pictures.want({ scene: 'world', seed: 3, cls: 'nonsense' } as unknown as SceneSubject, () => got.push('odd world'))
    pictures.want({ scene: 'bang', seed: 1 }, () => { got.push('bang'); throw new Error('a row that went away') })
    pictures.want({ scene: 'nova', seed: 1 }, () => got.push('nova'))
    for (let k = 0; k < 20 && turns.length > 0; k++) {
      try {
        run()
      } catch {
        got.push('thrown')
      }
    }
    expect(got).toEqual(['bogus', 'odd world', 'bang', 'thrown', 'nova'])
    pictures.want(bogus, () => got.push('again'))
    expect(turns.length).toBe(1)
    run()
    expect(got.at(-1)).toBe('again')
  })

  test('an imported look keeps only what this game can paint', () => {
    expect(checkedLook({ scene: 'fromTomorrow', seed: 'x', tempK: Number.NaN, cls: 'toString', wet: 1, hue: 40, hue2: -1 })).toEqual({})
    const good = { scene: 'world', seed: 5, tempK: 290, cls: 'super-earth', wet: false, hue: 0, hue2: 7 } as const
    expect(checkedLook({ ...good, extra: 1 })).toEqual(good)
    expect(checkedLook('nova')).toBeUndefined()
    const log = new FeedLog(5)
    log.push({ tier: 'notable', text: 'a', time: 0, subject: { kind: 'star', id: 1 }, source: 'sim', look: { scene: 'nova' } })
    const saved = JSON.parse(JSON.stringify(log.exportState()))
    saved.items[0].look.scene = 'fromTomorrow'
    log.importState(saved)
    expect(sceneOf(log.visible('all')[0]).scene).toBe('star')
  })

  test('a dry super-earth is drawn without the seas of a wet one, under its own key', () => {
    const wet = { scene: 'world', seed: 3, cls: 'super-earth', wet: true } as const
    const dry = { ...wet, wet: false }
    expect(paintScene(dry).join()).not.toBe(paintScene(wet).join())
    expect(keyOfScene(dry)).not.toBe(keyOfScene(wet))
  })
})
