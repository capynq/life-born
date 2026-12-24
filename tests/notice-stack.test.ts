import { describe, expect, test } from 'bun:test'
import { STYLE_CSS } from './helpers/styleSheet'
import { type StubElement, withStubDom } from './helpers/stubDom'
import { HudPhase, type HudPhaseDeps } from '../src/app/phases/hudPhase'
import type { TickContext } from '../src/app/tickContext'
import { Naming } from '../src/app/naming'
import type { NamingPort } from '../src/app/ports'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import { CloseHints } from '../src/ui/closeHints'
import { Hints, TIPS_KEY } from '../src/ui/hints'
import { type FirstKind, Milestones, PROMPT_HOLD_MS } from '../src/ui/milestones'
import { type KeyValueStorage, Onboarding } from '../src/ui/onboarding'
import { PROMPT_TEXT, STEP_TEXT, TIPS_OFF_LABEL } from '../src/ui/tips.constants'

const MAIN = await Bun.file(new URL('../src/main.ts', import.meta.url)).text()

const rule = (selector: string): string => STYLE_CSS.split(`\n${selector} {`)[1]?.split('}')[0] ?? ''

function storage(): KeyValueStorage {
  const data = new Map<string, string>()
  return { get: (key) => data.get(key) ?? null, set: (key, value) => void data.set(key, value) }
}

function build(root: StubElement, store: KeyValueStorage, onOff: () => void = () => {}) {
  const hints = new Hints(root as unknown as HTMLElement, null, store, onOff)
  const all = (name: string): StubElement[] => root.find((n: StubElement) => n.className.split(' ').includes(name))
  const last = (name: string): StubElement => all(name).at(-1)!
  return { hints, tip: last('hint'), text: last('hint-text'), close: last('hint-close'), extra: last('hint-extra'), start: last('tour-line') }
}

const click = (el: StubElement): void => (el as unknown as { click(): void }).click()

describe('tips and toasts stand in one column', () => {
  test('one place for both, the tip lowest, and it keeps the room of a card whether one is open or not, under every window', () => {
    expect(rule('.notices')).toContain('right: var(--gutter);')
    expect(rule('.notices')).toContain('pointer-events: none;')
    expect(rule('.notices')).not.toMatch(/--(low|card-lift)\b/)
    expect(rule('.notices')).toContain('z-index: var(--z-veil);')
    expect(rule('.toasts')).toContain('order: -1;')
    expect(rule('.toasts')).not.toMatch(/left|bottom|position/)
    for (const gone of ['--tip-low', '--toast-low', '--hint-h', '--hint-lift', 'hint-pulse', 'hint-prompt', 'hint-skip']) {
      expect(STYLE_CSS).not.toContain(gone)
    }
  })

  test('the page puts the toasts and the way out of the dark ages in it', () => {
    expect(MAIN).toContain('new Toasts(hints.column)')
    expect(MAIN).toContain('skipParent: hints.extra,')
  })

  test('the tip stands aside for a question, the settings and the finder, and for the Codex where it has no room beside it', () => {
    expect(STYLE_CSS).toMatch(/\n#ui\.is-asking \.hint,\n#ui:has\(> :is\(\.settings, \.galaxy-list:not\(\.is-folded\)\):not\(\[hidden\]\)\) \.hint \{\n {2}visibility: hidden;/)
    expect(STYLE_CSS).toMatch(/@media \(max-width: 620px\) \{\n {2}#ui:has\(\.codex:not\(\[hidden\]\)\) \.hint \{\n {4}visibility: hidden;/)
  })

  test('the close button says what it does', () => {
    withStubDom((root) => {
      expect(build(root, storage()).close.dataset.tip).toBe(TIPS_OFF_LABEL)
    })
  })
})

describe('one click turns the tips off', () => {
  test('the tips of the first steps', () => {
    withStubDom((root) => {
      const { hints, tip, text, close } = build(root, storage())
      const onboarding = new Onboarding(storage())
      hints.show(onboarding.lineAt(0), false)
      expect(tip.hidden).toBe(false)
      expect(text.textContent).toBe(STEP_TEXT.look)
      click(close)
      expect(tip.hidden).toBe(true)
      hints.show(onboarding.lineAt(1), false)
      expect(tip.hidden).toBe(true)
    })
  })

  test('the milestones and their queue, while the firsts and the pulse go on', () => {
    withStubDom((root) => {
      const { hints, tip, text, close } = build(root, storage())
      const firsts: FirstKind[] = []
      const milestones = new Milestones((kind) => firsts.push(kind))
      milestones.notify('galaxy', 0)
      milestones.notify('logBadge', 0)
      hints.show(milestones.line, false)
      expect(text.textContent).toBe(PROMPT_TEXT.galaxy)
      click(close)
      milestones.notify('tick', PROMPT_HOLD_MS)
      expect(milestones.line?.text).toBe(PROMPT_TEXT.log)
      hints.show(milestones.line, false)
      expect(tip.hidden).toBe(true)
      milestones.notify('habitable', PROMPT_HOLD_MS + 1)
      hints.show(milestones.line, false)
      expect(tip.hidden).toBe(true)
      expect(firsts).toEqual(['galaxy', 'habitable'])
      expect(milestones.takePulse()).toBe('nextWorld')
    })
  })

  test('the first close-up hints, one on show included, but not the answer to a blocked wheel', () => {
    withStubDom((root) => {
      const store = storage()
      const said: string[] = []
      let taken = 0
      const { hints, close } = build(root, store, () => closeHints.leftCloseUp())
      const closeHints = new CloseHints(
        store,
        (text) => {
          said.push(text)
          return () => taken++
        },
        () => hints.on,
      )
      expect(closeHints.fire('firstClose')).toBe(true)
      click(close)
      expect(taken).toBe(1)
      expect(closeHints.fire('firstCloseMap')).toBe(false)
      expect(closeHints.fire('firstCloseStill')).toBe(false)
      expect(said).toHaveLength(1)
      expect(closeHints.fire('wheelBlocked')).toBe(true)
      hints.turnOn()
      closeHints.again()
      expect(closeHints.fire('firstClose')).toBe(true)
      expect(closeHints.fire('firstCloseMap')).toBe(true)
    })
  })

  test('the naming tip, which is not marked as shown meanwhile and comes back with the others', () => {
    const STAR = 41
    const store = storage()
    let on = false
    let shown = 0
    let taken = 0
    const port = {
      latest: () => ({ count: 1, id: [STAR], kind: [Kind.Star], flags: [0], mass: [1], time: 9 }) as unknown as FrameData,
      selected: () => STAR,
      quiet: () => false,
      tipsOn: () => on,
      systemOf: (id: number) => id,
      galaxyNameOfBody: () => undefined,
      heartTitleOf: () => null,
      massOf: () => undefined,
      pushStory: () => {},
      toast: () => {},
      galaxies: { find: () => undefined, autoNameOf: () => undefined, otherNames: () => [], rename: () => {} },
      hint: () => {
        shown++
        return () => taken++
      },
    } as unknown as NamingPort
    const naming = new Naming(5, store, 'lifeborn.names.test', undefined, port)
    naming.noteFeed([{ type: 'starBorn', time: 1, subjectId: STAR, otherId: -1, x: 0, y: 0, value: 0 }])
    naming.noteStar(0)
    naming.noteStar(6000)
    expect(shown).toBe(0)
    expect(store.get('lifeborn.nameHint')).toBeNull()
    on = true
    naming.noteStar(6001)
    naming.noteStar(6002)
    expect(shown).toBe(1)
    naming.hintAway()
    expect(taken).toBe(1)
    naming.hintAgain()
    naming.noteStar(6003)
    expect(shown).toBe(2)
  })

  test('it holds after a reload and in a new universe, until the tips are asked for again', () => {
    withStubDom((root) => {
      const store = storage()
      click(build(root, store).close)
      expect(store.get(TIPS_KEY)).toBe('off')
      const { hints, tip, text } = build(root, store)
      const onboarding = new Onboarding(store)
      const milestones = new Milestones(() => {})
      milestones.notify('civ', 0)
      const show = (): void => hints.show(milestones.line ?? onboarding.lineAt(0), false)
      show()
      expect(hints.on).toBe(false)
      expect(tip.hidden).toBe(true)
      hints.turnOn()
      onboarding.reset()
      milestones.again()
      show()
      expect(tip.hidden).toBe(false)
      expect(text.textContent).toBe(STEP_TEXT.look)
      milestones.notify('civ', 1)
      show()
      expect(text.textContent).toBe(PROMPT_TEXT.civ)
      expect(build(root, store).hints.on).toBe(true)
    })
  })

  test('a resumed universe knows the basics and still has tips', () => {
    withStubDom((root) => {
      const store = storage()
      new Onboarding(store).skip()
      const { hints, tip } = build(root, store)
      const milestones = new Milestones(() => {})
      milestones.notify('habitable', 0)
      hints.show(milestones.line, false)
      expect(hints.on).toBe(true)
      expect(tip.hidden).toBe(false)
    })
  })

  test('nothing answers the click: the page only takes away the tips that show as a toast', () => {
    expect(MAIN).toContain('new Hints(ui, tips, storage, () => { closeHints.leftCloseUp(); naming.hintAway() })')
    expect(MAIN).not.toContain('Tips off')
  })

  test('the page asks the one switch for every tip, and brings every source back', () => {
    const again = MAIN.split('onShowTips: () => {')[1]?.split('},')[0] ?? ''
    for (const call of ['hints.turnOn()', 'onboarding.reset()', 'milestones.again()', 'closeHints.again()', 'naming.hintAgain()', 'civPage.watch.hintAgain()']) {
      expect(again).toContain(call)
    }
    expect(MAIN).toMatch(/new CloseHints\(.*, \(\) => hints\.on\)/)
    expect(MAIN).toMatch(/new CivPage\(.*tipsOn: \(\) => hints\.on,/)
    expect(MAIN.split('new Naming(')[1]?.split('\n  })')[0]).toContain('tipsOn: () => hints.on,')
  })
})

describe('what is not a tip', () => {
  test('the way out of the dark ages stays with the tips off, and goes in quiet mode and while the tour holds', () => {
    withStubDom((root) => {
      const { hints, extra, close, tip } = build(root, storage())
      hints.show({ text: 'dark', prompt: false }, false)
      click(close)
      hints.show({ text: 'dark', prompt: false }, false)
      expect(extra.hidden).toBe(false)
      hints.hold(true)
      expect(extra.hidden).toBe(true)
      hints.hold(false)
      hints.turnOn()
      expect([extra.hidden, tip.hidden]).toEqual([false, false])
      hints.hold(true)
      expect([extra.hidden, tip.hidden]).toEqual([true, true])
      hints.hold(false)
      hints.show({ text: 'dark', prompt: false }, true)
      expect([extra.hidden, tip.hidden]).toEqual([true, true])
    })
  })

  test('the line that says how to begin comes with the tips off too', () => {
    withStubDom((root) => {
      const { hints, start, close } = build(root, storage())
      expect(start.hidden).toBe(true)
      click(close)
      hints.begin(true)
      expect(start.hidden).toBe(false)
      hints.begin(false)
      expect(start.hidden).toBe(true)
    })
  })
})

describe('what the page hands the column each frame', () => {
  const tick = (on: { epoch: string; quiet?: boolean; pressed?: boolean; milestone?: string | null; dark?: string | null; frame?: boolean }) => {
    const said: { line: string | null; quiet: boolean; begin: boolean | null; steps: number } = { line: null, quiet: false, begin: null, steps: 0 }
    const none = (): void => {}
    const line = (text: string | null | undefined) => (text ? { text, prompt: true } : null)
    const deps = {
      hints: {
        show: (l: { text: string } | null, quiet: boolean) => {
          said.line = l?.text ?? null
          said.quiet = quiet
        },
        begin: (v: boolean) => (said.begin = v),
      },
      feed: { isOpen: false },
      codex: { isOpen: false },
      fatePicker: null,
      milestones: { line: line(on.milestone), notify: none, markDone: none },
      onboarding: { notify: () => said.steps++, lineAt: () => line('step') },
      titleCard: { setCompact: none, update: none },
      breadcrumb: { update: none },
      closeHints: { fire: none, leftCloseUp: none },
      crumbPort: { starId: () => null, galaxyNameOfSelection: () => null, stop: () => 'map' },
      flags: { quiet: on.quiet === true, darkMatter: false },
      closeUp: { closeShown: () => false, traveling: false, glide: { active: false }, stop: () => 'map' },
      opening: { bang: { pressed: on.pressed === true }, darkAgesStep: none },
    } as unknown as HudPhaseDeps
    new HudPhase(deps).after({ at: 1, epoch: on.epoch, darkLine: line(on.dark), frame: on.frame === false ? null : { epochTime: 0 } } as unknown as TickContext)
    return said
  }

  test('before the Bang only the line that says how to begin, until it is pressed', () => {
    expect(tick({ epoch: 'singularity', milestone: 'm', dark: 'd' })).toEqual({ line: null, quiet: false, begin: true, steps: 0 })
    expect(tick({ epoch: 'singularity', quiet: true }).begin).toBe(true)
    expect(tick({ epoch: 'singularity', pressed: true }).begin).toBe(false)
    expect(tick({ epoch: 'singularity', frame: false }).begin).toBe(false)
  })

  test('after it the milestone, then the dark ages, then the first steps, with the word of quiet mode', () => {
    expect(tick({ epoch: 'stars', milestone: 'm', dark: 'd' })).toEqual({ line: 'm', quiet: false, begin: false, steps: 1 })
    expect(tick({ epoch: 'stars', dark: 'd' }).line).toBe('d')
    expect(tick({ epoch: 'stars', quiet: true })).toEqual({ line: 'step', quiet: true, begin: false, steps: 1 })
  })
})
