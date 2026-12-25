import { describe, expect, test } from 'bun:test'
import type { Command } from '../src/engine/commands'
import { buildActions, type ActionDeps } from '../src/app/actionTable'
import { HandControl, LANDED_MS } from '../src/app/handControl'
import type { HandPreview } from '../src/features/hand/preview'
import { escapeStep, type EscapeState } from '../src/ui/actions'
import type { ToWorker } from '../src/worker/protocol'

/* LB-130: Esc closes the topmost transient thing only, one per press: a guide, then a window opened over the card (settings, help, the codex, the log, the finder), then a power's preview, then the camera ladder as before. With a preview open the first Esc closes it and nothing else: selection, follow and camera stay. */

type Query = Omit<Extract<ToWorker, { type: 'handPreview' }>, 'type'>

const BASE: EscapeState = { helpOpen: false, logOpen: false, following: true, closeUp: true, systemStop: true }

describe('the Esc ladder with a power preview', () => {
  test('a guide first, then a window opened over the preview, then the preview, then everything else', () => {
    expect(escapeStep({ ...BASE, previewOpen: true, guideOpen: true })).toBe('closeGuide')
    expect(escapeStep({ ...BASE, previewOpen: true })).toBe('closePreview')
    const over = { settingsOpen: 'closeSettings', helpOpen: 'closeHelp', calendarOpen: 'closeCalendar', logOpen: 'closeLog', galaxiesOpen: 'closeGalaxies' } as const
    for (const [open, step] of Object.entries(over)) {
      expect(escapeStep({ ...BASE, [open]: true, previewOpen: true })).toBe(step)
      expect(escapeStep({ ...BASE, [open]: true, previewOpen: true, guideOpen: true })).toBe('closeGuide')
    }
    for (const open of ['ended', 'watching', 'closeUp', 'systemStop', 'following'] as const) {
      expect(escapeStep({ ...BASE, [open]: true, previewOpen: true })).toBe('closePreview')
    }
    expect(escapeStep({ helpOpen: false, logOpen: false, following: false, previewOpen: true })).toBe('closePreview')
  })

  test('the next press goes on down the ladder as before', () => {
    expect(escapeStep({ ...BASE, previewOpen: false })).toBe('leaveCloseUp')
    expect(escapeStep({ ...BASE, closeUp: false })).toBe('stepOut')
    expect(escapeStep({ ...BASE, closeUp: false, systemStop: false })).toBe('stopFollowing')
  })

  test('a preview hidden with the UI waits: Esc brings the UI back first', () => {
    expect(escapeStep({ ...BASE, previewOpen: true, uiHidden: true })).toBe('showUi')
  })
})

/* Every call on the ports Esc may touch, by name; reads come from `state`. */
function recorder(calls: string[], name: string, state: Record<string, unknown> = {}): unknown {
  return new Proxy(state, {
    get(target, key) {
      if (typeof key === 'string' && key in target) {
        const v = target[key]
        return typeof v === 'function' ? (...args: unknown[]) => (v as (...a: unknown[]) => unknown)(...args) : v
      }
      return (..._args: unknown[]) => {
        calls.push(`${name}.${String(key)}`)
        return undefined
      }
    },
  })
}

function escRig(previewOpen: () => boolean, asking: () => boolean = () => false) {
  const calls: string[] = []
  const closed = { preview: 0 }
  const hand = {
    get previewOpen() {
      return previewOpen()
    },
    closePreview: () => {
      closed.preview++
    },
  }
  const deps = {
    guides: recorder(calls, 'guides', { isOpen: false }),
    help: { isOpen: false },
    codex: recorder(calls, 'codex', { isOpen: false }),
    feed: { isOpen: false },
    galaxyList: { isOpen: false },
    selector: recorder(calls, 'selector', { snapshot: () => ({ star: 5, planet: 'b', following: true, galaxy: null }) }),
    ended: recorder(calls, 'ended', { active: false }),
    settingsPanel: recorder(calls, 'settingsPanel', { isOpen: false, uiHidden: false }),
    civs: recorder(calls, 'civs', { storyOpen: false, watchActive: false, get endedStands() { return asking() }, get questionUp() { return asking() } }),
    closeUp: recorder(calls, 'closeUp', { stop: () => 'close', atSystemStop: () => false }),
    camera: recorder(calls, 'camera', { inSystemRange: () => true, viewW: 427, viewH: 267 }),
    cam: recorder(calls, 'cam', { returning: () => false }),
    floating: recorder(calls, 'floating'),
    hand,
  }
  const actions = buildActions(deps as unknown as ActionDeps)
  return { actions, calls, closed }
}

describe('Esc with a preview open, through the action table', () => {
  test('the first Esc closes the preview and touches nothing else', () => {
    let open = true
    const r = escRig(() => open)
    r.actions.deselect()
    expect(r.closed.preview).toBe(1)
    expect(r.calls).toEqual([])
    open = false
    r.actions.deselect()
    expect(r.closed.preview).toBe(1)
    expect(r.calls).toEqual(['closeUp.leave'])
  })

  test('while a question covers the card, Esc and the card keys leave alone what lies under it', () => {
    let up = true
    const r = escRig(() => true, () => up)
    for (const act of [r.actions.deselect, r.actions.follow, r.actions.bookmark, r.actions.watchCiv]) {
      act()
    }
    expect([r.closed.preview, r.calls]).toEqual([0, []])
    r.actions.civView()
    expect(r.calls).toEqual(['civs.toggleView'])
    up = false
    r.actions.follow()
    r.actions.watchCiv()
    r.actions.deselect()
    expect([r.closed.preview, r.calls.slice(1)]).toEqual([1, ['selector.toggleFollow', 'civs.toggleWatch']])
  })
})

function preview(seq: number, power: HandPreview['power']): HandPreview {
  return { seq, power, refusal: 0, key: [1, 1, -1, 0], cost: 2, before: { cls: 'desert', mode: 0 }, after: { cls: 'ocean', mode: 1 }, comet: power === 'comet' ? { kind: 'water', fallFrom: 0, fallTo: 0 } : null, shield: null, forecast: [0, 0], civ: null, waits: -1 }
}

function handRig() {
  const queries: Query[] = []
  const commands: Command[] = []
  const c = new HandControl({ client: { command: (cmd) => commands.push(cmd), handPreview: (q) => queries.push(q) }, earned: () => 10 })
  c.setTarget({ hostId: 7, sysId: 7, slot: 1 })
  c.observe({ hand: Float64Array.from([0, 0, 0, 0]) }, 0)
  const answer = (power: string): void => {
    const q = queries.filter((x) => x.power === power).at(-1)
    if (q !== undefined) {
      c.receive(preview(q.seq, q.power))
    }
  }
  return { c, commands, answer }
}

describe('the hand preview under Esc', () => {
  test('an open preview is shown; Esc closes it as Cancel does', () => {
    const r = handRig()
    expect(r.c.previewShown).toBe(false)
    r.c.press('shield')
    expect(r.c.previewShown).toBe(true)
    r.answer('shield')
    expect(r.c.stage).toBe('open')
    r.c.dismiss()
    expect(r.c.previewShown).toBe(false)
    expect(r.c.stage).toBe('closed')
  })

  test('while Do it asks its last check, Esc withdraws: nothing is sent', () => {
    const r = handRig()
    r.c.press('comet')
    r.answer('comet')
    expect(r.c.confirm()).toBe(true)
    r.c.dismiss()
    r.answer('comet')
    expect(r.commands).toHaveLength(0)
    expect(r.c.previewShown).toBe(false)
  })

  test('once sent, Esc closes the box; the command stays in flight and its landing still shows', () => {
    const r = handRig()
    r.c.press('comet')
    r.answer('comet')
    r.c.confirm()
    r.answer('comet')
    expect(r.commands).toHaveLength(1)
    expect(r.c.stage).toBe('sending')
    expect(r.c.previewShown).toBe(true)
    r.c.dismiss()
    expect(r.c.previewShown).toBe(false)
    expect(r.c.stage).toBe('sending')
    expect(r.c.budget).toBe(8)
    const seq = (r.commands[0] as { seq: number }).seq
    r.c.observe({ hand: Float64Array.from([2, seq, 1, 0]) }, 100)
    expect(r.c.stage).toBe('landed')
    expect(r.c.previewShown).toBe(true)
    r.c.dismiss()
    expect(r.c.previewShown).toBe(false)
    r.c.observe({ hand: Float64Array.from([2, seq, 1, 0]) }, 100 + LANDED_MS)
    expect(r.c.stage).toBe('closed')
  })
})
