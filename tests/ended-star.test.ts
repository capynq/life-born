import { describe, expect, test } from 'bun:test'
import { END_BEAT_MS, EndedStar, type EndedMoves } from '../src/app/endedStar'
import { escapeStep } from '../src/ui/actions'
import { Selection } from '../src/ui/selection'
import type { FrameData } from '../src/worker/protocol'

interface Rig {
  selection: Selection
  ended: EndedStar
  log: string[]
  input: { at: number }
  hosts: Map<number, { uid: number; name: string }>
  galaxies: Set<number>
  by: Map<number, { id: number; name: string }>
  deep: { on: boolean }
}

function rig(): Rig {
  const selection = new Selection()
  const log: string[] = []
  const input = { at: 0 }
  const hosts = new Map<number, { uid: number; name: string }>()
  const galaxies = new Set<number>([7])
  const by = new Map<number, { id: number; name: string }>()
  const deep = { on: false }
  const moves: EndedMoves = {
    toGalaxy: (uid) => log.push(`galaxy ${uid}`),
    toSpot: () => log.push('spot'),
    deep: () => deep.on,
    stepOut: () => log.push('stepOut'),
    stop: () => log.push('stop'),
  }
  const ended = new EndedStar({
    selection,
    selector: {
      stopFollowing: (reason: string) => {
        log.push(`stopFollowing ${reason}`)
        selection.stopFollowing()
      },
      clear: (reason: string) => {
        log.push(`clear ${reason}`)
        selection.clear()
      },
    },
    names: { endedByOf: (id: number) => by.get(id) },
    hostOf: (id) => hosts.get(id),
    galaxyExists: (uid) => galaxies.has(uid),
    inputAt: () => input.at,
    moves,
    follow: (id) => log.push(`follow ${id}`),
  })
  return { selection, ended, log, input, hosts, galaxies, by, deep }
}

function followed(r: Rig, id: number, host: number | undefined): void {
  r.selection.select(id)
  r.selection.toggleFollow()
  if (host !== undefined) {
    r.hosts.set(id, { uid: host, name: `G${host}` })
  }
  r.ended.observe('tracking', 1000)
}

describe('an ended star', () => {
  test('the card stays with no timeout and nothing happens unless the camera followed', () => {
    const r = rig()
    r.selection.select(5)
    r.ended.observe('tracking', 0)
    r.ended.observe('absorbed', 100)
    r.ended.observe('absorbed', 100 + 10 * END_BEAT_MS)
    expect(r.ended.active).toBe(true)
    expect(r.selection.id).toBe(5)
    expect(r.log).toEqual([])
  })

  test('a followed star: a beat, then the camera glides out to its galaxy and the follow lets go', () => {
    const r = rig()
    followed(r, 5, 7)
    r.ended.observe('absorbed', 2000)
    r.ended.observe('absorbed', 2000 + END_BEAT_MS - 1)
    expect(r.log).toEqual([])
    r.ended.observe('absorbed', 2000 + END_BEAT_MS)
    expect(r.log).toEqual(['stopFollowing star-ended', 'galaxy 7'])
    r.ended.observe('absorbed', 9000)
    expect(r.log.length).toBe(2)
    expect(r.selection.id).toBe(5)
    expect(r.ended.active).toBe(true)
  })

  test('the host is remembered from before the loss', () => {
    const r = rig()
    followed(r, 5, 7)
    r.hosts.delete(5)
    r.ended.observe('absorbed', 2000)
    r.ended.observe('absorbed', 2000 + END_BEAT_MS)
    expect(r.log).toContain('galaxy 7')
    expect(r.ended.hostOfEnded(5)).toEqual({ uid: 7, name: 'G7' })
    expect(r.ended.hostOfEnded(6)).toBeUndefined()
  })

  test('no host galaxy, or one that is gone, steps out to the spot', () => {
    const none = rig()
    followed(none, 5, undefined)
    none.ended.observe('absorbed', 2000)
    none.ended.observe('absorbed', 2000 + END_BEAT_MS)
    expect(none.log).toEqual(['stopFollowing star-ended', 'spot'])
    const gone = rig()
    followed(gone, 5, 9)
    gone.ended.observe('absorbed', 2000)
    gone.ended.observe('absorbed', 2000 + END_BEAT_MS)
    expect(gone.log).toEqual(['stopFollowing star-ended', 'spot'])
  })

  test('a camera input in the beat cancels the glide and lets go of the follow', () => {
    const r = rig()
    followed(r, 5, 7)
    r.ended.observe('absorbed', 2000)
    r.input.at = 2500
    r.ended.observe('absorbed', 2600)
    r.ended.observe('absorbed', 2000 + 5 * END_BEAT_MS)
    expect(r.log).toEqual(['stopFollowing star-ended-input'])
  })

  test('input before the loss does not count', () => {
    const r = rig()
    followed(r, 5, 7)
    r.input.at = 1500
    r.ended.observe('absorbed', 2000)
    r.ended.observe('absorbed', 2000 + END_BEAT_MS)
    expect(r.log).toContain('galaxy 7')
  })

  test('selecting something else starts over', () => {
    const r = rig()
    followed(r, 5, 7)
    r.ended.observe('absorbed', 2000)
    r.selection.select(6)
    r.ended.observe('tracking', 2100)
    expect(r.ended.active).toBe(false)
    r.ended.observe('absorbed', 2200)
    r.ended.observe('absorbed', 2200 + END_BEAT_MS)
    expect(r.log).toEqual([])
  })

  test('a star that is back in the frame disarms the glide', () => {
    const r = rig()
    followed(r, 5, 7)
    r.ended.observe('absorbed', 2000)
    r.ended.observe('tracking', 2100)
    r.ended.observe('absorbed', 2200)
    r.ended.observe('absorbed', 2200 + END_BEAT_MS)
    expect(r.log).toContain('galaxy 7')
    const again = rig()
    again.selection.select(5)
    again.ended.observe('tracking', 0)
    expect(again.ended.active).toBe(false)
  })

  test('Esc closes the ended card and steps out of a deep view', () => {
    const shallow = rig()
    shallow.selection.select(5)
    shallow.ended.observe('absorbed', 0)
    shallow.ended.dismiss()
    expect(shallow.log).toEqual(['stop', 'clear key-dismiss-ended'])
    expect(shallow.selection.id).toBeNull()
    expect(shallow.ended.active).toBe(false)
    const deep = rig()
    deep.deep.on = true
    deep.selection.select(5)
    deep.ended.observe('absorbed', 0)
    deep.ended.dismiss()
    expect(deep.log).toEqual(['stop', 'clear key-dismiss-ended', 'stepOut'])
  })

  test('the ladder: panels first, then the ended card, before the close-up, the system stop and the follow', () => {
    const base = { helpOpen: false, logOpen: false, following: true, ended: true, closeUp: true, systemStop: true }
    expect(escapeStep({ ...base, galaxiesOpen: true })).toBe('closeGalaxies')
    expect(escapeStep({ ...base, settingsOpen: true })).toBe('closeSettings')
    expect(escapeStep(base)).toBe('dismissEnded')
    expect(escapeStep({ ...base, ended: false })).toBe('leaveCloseUp')
    expect(escapeStep({ ...base, ended: false, closeUp: false, systemStop: false })).toBe('stopFollowing')
  })

  test('the Follow offer needs the ending to name a body that is still in the frame', () => {
    const r = rig()
    r.selection.select(5)
    r.by.set(5, { id: 60, name: 'Maw' })
    const frame = (ids: number[]): FrameData => ({ id: Float64Array.from(ids), count: ids.length }) as unknown as FrameData
    expect(r.ended.offer(frame([1, 2, 60]))).toEqual({ id: 60, name: 'Maw' })
    expect(r.ended.offer(frame([1, 2]))).toBeNull()
    r.ended.followOffered()
    expect(r.log).toEqual(['follow 60'])
    r.selection.select(6)
    expect(r.ended.offer(frame([60]))).toBeNull()
  })
})
