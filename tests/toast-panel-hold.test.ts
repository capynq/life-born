import { describe, expect, test } from 'bun:test'
import { say } from '../src/ui/messages'
import { PANEL_HELD_LIMIT, observedToasts } from '../src/ui/toastPolicy'

function rig(): { sink: ReturnType<typeof observedToasts>; shown: string[]; logged: string[]; state: { panel: boolean; quiet: boolean } } {
  const shown: string[] = []
  const logged: string[] = []
  const state = { panel: false, quiet: false }
  let tick = 0
  const sink = observedToasts(
    { push: (m) => shown.push(...m) },
    (message) => void logged.push(message.text),
    () => state.quiet,
    undefined,
    { clock: () => (tick += 10000), later: () => () => undefined },
    undefined,
    () => state.panel,
  )
  return { sink, shown, logged, state }
}

describe('toasts while the Story log is open (LB-19)', () => {
  test('a first toast waits for the log to close, and every message still reaches the log', () => {
    const { sink, shown, logged, state } = rig()
    state.panel = true
    sink.push([say('firstNova')])
    sink.push([say('planetSwallowed', 'A planet')])
    sink.push([])
    expect(shown).toEqual([])
    expect(logged).toEqual([say('firstNova').text, say('planetSwallowed', 'A planet').text])
    state.panel = false
    sink.push([])
    expect(shown).toEqual([say('firstNova').text])
    sink.push([])
    expect(shown).toEqual([say('firstNova').text])
  })

  test('a saved-body toast waits too, and the oldest firsts are dropped before it when more than a few pile up', () => {
    const { sink, shown, state } = rig()
    state.panel = true
    sink.push([say('starAdopted', 'Thaya')])
    for (let i = 0; i < PANEL_HELD_LIMIT + 2; i++) {
      sink.push([{ ...say('firstNova'), text: `first ${i}` }])
    }
    state.panel = false
    sink.releaseHeld?.()
    expect(shown).toContain(say('starAdopted', 'Thaya').text)
    expect(shown).toHaveLength(PANEL_HELD_LIMIT)
    expect(shown).toContain(`first ${PANEL_HELD_LIMIT + 1}`)
    expect(shown).not.toContain('first 0')
  })

  test('quiet mode still drops, and what waited behind the log is not shown after quiet ends', () => {
    const { sink, shown, state } = rig()
    state.panel = true
    sink.push([say('firstNova')])
    state.quiet = true
    sink.push([say('firstTidal')])
    state.panel = false
    sink.push([])
    state.quiet = false
    sink.push([])
    expect(shown).toEqual([])
  })

  test('with the log closed a first shows at once, as before', () => {
    const { sink, shown } = rig()
    sink.push([say('firstNova')])
    expect(shown).toEqual([say('firstNova').text])
  })
})
