import { describe, expect, test } from 'bun:test'
import { AskDesk } from '../src/app/askDesk'
import type { OpenAsk } from '../src/app/civWatch'
import { ASK_SENT_MS } from '../src/ui/askCard.constants'
import { aloneText, aloneTip, ASK_TEXT } from '../src/ui/askText'
import type { CivTabView } from '../src/ui/civTab'
import type { TipLayer } from '../src/ui/tooltip'
import type { FrameData } from '../src/worker/protocol'
import { StubElement, withStubDom } from './helpers/stubDom'

interface Desk {
  desk: AskDesk
  ui: StubElement
  asks: OpenAsk[]
  chosen: [string, number][]
  at: { now: number; year: number; renaming: boolean; covered: boolean; paused: boolean; ups: boolean[]; opened: number }
  /* One tick of the page: the frame's year, then the desk. */
  tick(): void
  /* The sim closes an ask with the option it took. */
  close(key: string, option: number): void
  press(key: string, more?: Record<string, unknown>): void
  /* What a player sees: whose question is up, '' for none. */
  who(): string
  part(name: string): StubElement
  answers(): StubElement[]
}

const ask = (civ: number, tp: number): OpenAsk => ({ civ, tp, cause: -1, opened: 100, deadline: 142 })
const keyOf = (one: OpenAsk): string => `${one.civ}:${one.tp}`

function withDesk(open: readonly OpenAsk[], run: (d: Desk) => void): void {
  const g = globalThis as { window?: unknown }
  const held = g.window
  let onKey: (event: unknown) => void = () => {}
  g.window = { addEventListener: (type: string, act: (event: unknown) => void) => void (type === 'keydown' && (onKey = act)) }
  try {
    withStubDom((ui) => {
      const asks = [...open]
      const sent = new Map<string, number>()
      const taken = new Map<string, number>()
      const chosen: [string, number][] = []
      const at = { now: 0, year: 104, renaming: false, covered: false, paused: false, ups: [] as boolean[], opened: 0 }
      const close = (key: string, option: number): void => {
        taken.set(key, option)
        sent.delete(key)
        asks.splice(asks.findIndex((one) => keyOf(one) === key), 1)
      }
      const options = [0, 1].map((option) => ({ option, label: `Answer ${option}`, effect: '', did: '', alone: '2 in 5' }))
      const desk = new AskDesk({
        seed: 1,
        ui: ui as unknown as HTMLElement,
        tips: { owns: () => false, hide: () => {}, clear: () => {} } as unknown as TipLayer,
        watch: {
          asks,
          sentOf: (one) => sent.get(keyOf(one)) ?? null,
          decidedOf: (one) => taken.get(keyOf(one)) ?? null,
          optionsOf: () => options,
          choose: (one, option) => {
            chosen.push([keyOf(one), option])
            sent.set(keyOf(one), option)
          },
          whereOf: () => null,
          firstAsk: false,
        },
        latest: () => null,
        focus: () => {},
        peopleOf: (civ) => ({ civ, name: `People ${civ}`, hue: '', crest: '', ended: false, paused: false, stage: { icon: '', text: 'Cities', tip: '' } }) as unknown as CivTabView,
        hueOf: () => '',
        emblemOf: () => '',
        covered: () => at.covered,
        hidden: () => ui.classList.contains('ui-hidden'),
        showUi: () => {
          at.opened++
          ui.classList.remove('ui-hidden')
        },
        renaming: () => at.renaming,
        moved: (on) => void at.ups.push(on),
        now: () => at.now,
      })
      const root = desk.card.root as unknown as StubElement
      const part = (name: string): StubElement => ui.find((node) => node.className.split(' ').includes(name))[0]
      run({
        desk,
        ui,
        asks,
        chosen,
        at,
        close,
        part,
        tick: () => {
          /* As the sim does: an answer that was sent closes its ask on the next frame while the clock runs. */
          for (const [key, option] of [...sent]) {
            if (!at.paused && option >= 0) {
              close(key, option)
            }
          }
          desk.tick({ worldYear: at.year } as FrameData)
        },
        press: (key, more = {}) => onKey({ key, target: null, preventDefault: () => {}, ...more }),
        who: () => (root.isConnected ? part('card-civ-name').textContent : ''),
        answers: () => part('ask-answers').children,
      })
    })
  } finally {
    g.window = held
  }
}

const pressed = (d: Desk): string => d.answers().map((node) => `${node.attributes['aria-pressed'] === 'true' ? 'on' : node.disabled ? 'off' : 'open'}`).join(' ')

describe('which question the card asks', () => {
  test('the oldest comes first, with the others beside it; turning to another people brings theirs up', () => {
    withDesk([ask(3, 0), ask(7, 2)], (d) => {
      d.tick()
      expect([d.who(), d.part('ask-left').textContent, d.part('ask-others').children.map((node) => node.dataset.ask)]).toEqual(['People 3', '38 years left', ['7:2']])
      d.desk.turnTo(7)
      d.tick()
      expect(d.who()).toBe('People 7')
      d.desk.turnTo(99)
      d.tick()
      expect(d.who()).toBe('People 7')
      d.part('ask-others').children[0].click()
      d.tick()
      expect(d.who()).toBe('People 3')
    })
  })

  test('an answered one stays a moment with its answer though the sim closes it at once, takes no second one, then the next comes and at last none', () => {
    withDesk([ask(3, 0), ask(7, 2)], (d) => {
      d.tick()
      d.press('2')
      d.tick()
      expect(d.asks.map(keyOf)).toEqual(['7:2'])
      expect([d.who(), pressed(d), d.part('ask-hint').textContent]).toEqual(['People 3', 'off on off', 'Sent · Answer 1'])
      d.press('1')
      d.answers()[0].click()
      expect(d.chosen).toEqual([['3:0', 1]])
      d.at.now = ASK_SENT_MS
      d.tick()
      expect([d.who(), pressed(d), d.part('ask-others').hidden]).toEqual(['People 7', 'open open open', true])
      d.answers()[2].click()
      d.tick()
      expect([d.who(), pressed(d)]).toEqual(['People 7', 'off off on'])
      d.at.now = ASK_SENT_MS * 2
      d.tick()
      expect(d.who()).toBe('')
      expect(d.chosen).toEqual([['3:0', 1], ['7:2', -1]])
      expect(d.at.ups).toEqual([true, false])
    })
  })

  test('while the clock stands the answer stays the same moment, and the shield of the next brings it up at once', () => {
    withDesk([ask(3, 0), ask(7, 2)], (d) => {
      d.at.paused = true
      d.tick()
      d.press('1')
      d.tick()
      expect([d.asks.length, d.who(), pressed(d)]).toEqual([2, 'People 3', 'on off off'])
      d.part('ask-others').children[0].click()
      d.tick()
      expect([d.who(), pressed(d)]).toEqual(['People 7', 'open open open'])
    })
  })

  test('one whose time runs out says that they chose for themselves, with what they took, for the same moment', () => {
    withDesk([ask(3, 0), ask(7, 2)], (d) => {
      d.tick()
      d.at.year = 142
      d.close('3:0', 0)
      d.tick()
      expect([d.who(), pressed(d), d.part('ask-hint').textContent]).toEqual(['People 3', 'on off off', ASK_TEXT.decided])
      d.press('2')
      expect(d.chosen).toEqual([])
      d.at.now = ASK_SENT_MS
      d.tick()
      expect(d.who()).toBe('People 7')
    })
  })

  test('a people that ends while it asks takes its question along', () => {
    withDesk([ask(3, 0)], (d) => {
      d.tick()
      expect(d.who()).toBe('People 3')
      d.asks.length = 0
      d.tick()
      expect(d.who()).toBe('')
    })
  })

  test('a question waits while a name is typed, and one already shown stays', () => {
    withDesk([ask(3, 0)], (d) => {
      d.at.renaming = true
      d.tick()
      expect(d.who()).toBe('')
      d.at.renaming = false
      d.tick()
      d.at.renaming = true
      d.tick()
      expect(d.who()).toBe('People 3')
    })
  })
})

describe('the keys of a question', () => {
  test('a held key, a modifier, a panel over the view and a text field give no answer; the clock slider does not count as typing', () => {
    withDesk([ask(3, 0)], (d) => {
      d.tick()
      d.press('1', { repeat: true })
      d.press('1', { metaKey: true })
      d.press('1', { target: { tagName: 'INPUT', type: 'text' } })
      d.press('9')
      d.at.covered = true
      d.press('1')
      expect(d.chosen).toEqual([])
      d.at.covered = false
      d.press('1', { target: { tagName: 'INPUT', type: 'range' } })
      expect(d.chosen).toEqual([['3:0', 0]])
    })
  })

  test('with the UI hidden a question takes no answer and shows as a small sign, which brings the UI back', () => {
    withDesk([ask(3, 0)], (d) => {
      d.tick()
      const sign = d.part('ask-sign')
      expect(sign.hidden).toBe(true)
      d.ui.classList.add('ui-hidden')
      d.tick()
      d.press('1')
      expect([sign.hidden, d.chosen]).toEqual([false, []])
      expect(sign.attributes['aria-label']).toContain('People 3')
      sign.click()
      d.tick()
      expect([sign.hidden, d.at.opened, d.who()]).toEqual([true, 1, 'People 3'])
      d.press('1')
      expect(d.chosen).toEqual([['3:0', 0]])
    })
  })
})

describe('the voice and the focus of a question', () => {
  test('one live region outside the card tells of each question and of what became of it, once', () => {
    withDesk([ask(3, 0), ask(7, 2)], (d) => {
      const voice = d.part('ask-voice')
      expect([voice.parentElement === d.ui, voice.attributes['aria-live'], voice.textContent]).toEqual([true, 'polite', ''])
      const heard: string[] = []
      const tick = (): void => {
        d.tick()
        if (heard[heard.length - 1] !== voice.textContent) {
          heard.push(voice.textContent)
        }
      }
      tick()
      d.at.year = 110
      tick()
      d.press('1')
      tick()
      d.at.now = ASK_SENT_MS
      tick()
      expect(heard.map((text) => text.split(' · ')[0])).toEqual(['People 3', 'Sent', 'People 7'])
      expect(d.ui.find((node) => node.attributes['aria-live'] !== undefined)).toEqual([voice])
    })
  })

  test('the focus goes back to where it was when the card goes, unless something else took it', () => {
    withDesk([ask(3, 0)], (d) => {
      const page = document as unknown as { activeElement: unknown }
      const before = new StubElement('button')
      const other = new StubElement('button')
      d.ui.append(before, other)
      before.focus()
      d.tick()
      d.answers()[0].focus()
      d.asks.length = 0
      d.tick()
      expect(page.activeElement).toBe(before)
      d.asks.push(ask(4, 1))
      d.tick()
      other.focus()
      d.asks.length = 0
      d.tick()
      expect(page.activeElement).toBe(other)
    })
  })

  test("the focus stays on a waiting people's shield when the row is built again", () => {
    withDesk([ask(3, 0), ask(7, 2)], (d) => {
      const page = document as unknown as { activeElement: StubElement }
      d.tick()
      d.part('ask-others').children[0].focus()
      d.asks.push(ask(9, 4))
      d.tick()
      expect(d.part('ask-others').children.length).toBe(2)
      expect([page.activeElement.dataset.ask, page.activeElement.isConnected]).toEqual(['7:2', true])
    })
  })
})

describe('how often they take an answer by themselves', () => {
  test('is short on the key and a whole sentence in its tip', () => {
    expect([aloneText('2 in 5'), aloneText('even odds'), aloneText('never')]).toEqual(['their pick: 2 in 5', 'their pick: 1 in 2', 'their pick: never'])
    expect(aloneTip('2 in 5')).toBe('If you leave it to them, they choose this 2 times in 5')
    expect(aloneTip('even odds')).toBe('If you leave it to them, they choose this 1 time in 2')
    expect(aloneTip('almost surely')).toBe('If you leave it to them, they almost surely choose this')
    expect(aloneTip('never')).toBe('If you leave it to them, they never choose this')
  })
})
