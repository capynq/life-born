import { describe, expect, test } from 'bun:test'
import { backToStar } from '../src/app/backToStar'
import { crumbAct } from '../src/app/hudWiring'
import type { CrumbPort } from '../src/app/ports'

function port(stop: 'close' | 'system', planet: { index: number; name: string; moon: number | null } | null) {
  const calls: string[] = []
  const p = {
    starId: () => 7,
    planet: () => planet,
    stop: () => stop,
    toStar: () => calls.push('toStar'),
    selectStar: (id: number) => calls.push(`selectStar:${id}`),
    selectPlanet: () => calls.push('selectPlanet'),
    dive: () => calls.push('dive'),
    frame: () => calls.push('frame'),
  }
  return { calls, port: p as unknown as CrumbPort }
}

describe('the star crumb and the card back link land the same way', () => {
  test('from a planet in close view the star crumb goes back to the star, like the back link', () => {
    const r = port('close', { index: 2, name: 'b', moon: null })
    crumbAct(r.port, 'star')
    expect(r.calls).toEqual(['toStar'])
  })

  test('from the system view the star crumb still selects the star and dives', () => {
    const r = port('system', { index: 2, name: 'b', moon: null })
    crumbAct(r.port, 'star')
    expect(r.calls).toEqual(['selectStar:7', 'dive'])
  })

  test('the shared step selects the star, follows it, and drops a flight in progress', () => {
    const calls: string[] = []
    const selection = { id: 7, following: false, toggleFollow: () => (calls.push('follow'), true) }
    const selector = { selectStar: (id: number) => calls.push(`select:${id}`) }
    const cam = { job: {} as never, cancelMotion: () => calls.push('cancel') }
    backToStar(selection, selector, cam)
    expect(calls).toEqual(['cancel', 'select:7', 'follow'])
  })

  test('with nothing selected it does nothing', () => {
    const calls: string[] = []
    backToStar({ id: null, following: false, toggleFollow: () => (calls.push('follow'), true) }, { selectStar: () => calls.push('select') }, { job: null, cancelMotion: () => calls.push('cancel') })
    expect(calls).toEqual([])
  })
})
