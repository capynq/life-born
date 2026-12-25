import { describe, expect, test } from 'bun:test'
import { TP } from '../src/systems/civ/config'
import { ASK_SENT_MS } from '../src/ui/askCard.constants'
import { aloneTip, ASK_TEXT } from '../src/ui/askText'
import { ask, askKeyOf, withPeople, type PeopleRig } from './helpers/peopleRig'
import { StubElement } from './helpers/stubDom'

const pressed = (r: PeopleRig): string => r.keys().map((node) => (node.attributes['aria-pressed'] === 'true' ? 'on' : node.attributes['aria-disabled'] === 'true' ? 'off' : 'open')).join(' ')
const withAsks = (asks: Parameters<typeof ask>[], run: (r: PeopleRig) => void): void => withPeople(run, { asks: asks.map((one) => ask(...one)) })

describe('which question the card asks', () => {
  test('the oldest comes first, with the others beside it; turning to another people brings theirs up', () => {
    withAsks([[3, 0], [7, 2]], (r) => {
      r.tick()
      expect([r.who(), r.part('ask-left').textContent, r.part('ask-others').children.map((node) => node.dataset.ask)]).toEqual(['People 3', '38 years left', ['7:2']])
      r.select('p7', 7)
      r.tick()
      r.tick()
      expect(r.who()).toBe('People 7')
      r.part('ask-others').children[0].click()
      expect(r.who()).toBe('People 3')
    })
  })

  test('its answers take the same three places as the keys, and one at the brink turns the card red', () => {
    withAsks([[3, 0], [7, TP.brink]], (r) => {
      r.tick()
      expect(r.labels()).toEqual(['Answer 0', 'Answer 1', 'Let them decide'])
      expect([r.part('people-card').classList.contains('is-asked'), r.part('people-card').classList.contains('is-danger')]).toEqual([true, false])
      r.part('ask-others').children[0].click()
      expect(r.part('people-card').classList.contains('is-danger')).toBe(true)
    })
  })

  test('an answered one stays a moment with its answer though the sim closes it at once, takes no second one, then the next comes and at last none', () => {
    withAsks([[3, 0], [7, 2]], (r) => {
      r.tick()
      r.key('2')
      r.tick()
      expect(r.asks.map(askKeyOf)).toEqual(['7:2'])
      expect([r.who(), pressed(r), r.part('people-why').textContent]).toEqual(['People 3', 'off on off', 'Sent · Answer 1'])
      r.key('1')
      r.keys()[0].click()
      expect(r.chosen).toEqual([['3:0', 1]])
      r.at.now = ASK_SENT_MS
      r.tick()
      expect([r.who(), pressed(r), r.part('ask-others').hidden]).toEqual(['People 7', 'open open open', true])
      r.at.now += 1000
      r.keys()[2].click()
      r.tick()
      expect([r.who(), pressed(r)]).toEqual(['People 7', 'off off on'])
      r.at.now += ASK_SENT_MS
      r.tick()
      expect(r.who()).toBe('')
      expect(r.chosen).toEqual([['3:0', 1], ['7:2', -1]])
    })
  })

  test('while the clock stands the answer stays the same moment, and the shield of the next brings it up at once', () => {
    withAsks([[3, 0], [7, 2]], (r) => {
      r.at.paused = true
      r.tick()
      r.key('1')
      r.tick()
      expect([r.asks.length, r.who(), pressed(r)]).toEqual([2, 'People 3', 'on off off'])
      r.part('ask-others').children[0].click()
      expect([r.who(), pressed(r)]).toEqual(['People 7', 'open open open'])
    })
  })

  test('one whose time runs out says that they chose for themselves, with what they took, for the same moment', () => {
    withAsks([[3, 0], [7, 2]], (r) => {
      r.tick()
      r.at.year = 142
      r.close('3:0', 0)
      r.tick()
      expect([r.who(), pressed(r), r.part('people-why').textContent]).toEqual(['People 3', 'on off off', ASK_TEXT.decided])
      r.key('2')
      expect(r.chosen).toEqual([])
      r.at.now = ASK_SENT_MS
      r.tick()
      expect(r.who()).toBe('People 7')
    })
  })

  test('a people that ends while it asks takes its question along; the others wait on the card of its end', () => {
    withAsks([[3, 0]], (r) => {
      r.tick()
      expect(r.desk.asked).toBe(true)
      r.asks.length = 0
      r.end(3)
      r.asks.push(ask(7, 2))
      r.tick()
      expect([r.who(), r.desk.asked, r.title()]).toEqual(['People 3', false, 'They faded'])
      expect(r.part('ask-others').children.map((node) => node.dataset.ask)).toEqual(['7:2'])
      r.part('ask-others').children[0].click()
      expect([r.who(), r.desk.asked]).toEqual(['People 7', true])
    })
  })

  test('a question waits while a name is typed, and one already shown stays', () => {
    withAsks([[3, 0]], (r) => {
      r.at.renaming = true
      r.tick()
      expect(r.who()).toBe('')
      r.at.renaming = false
      r.tick()
      r.at.renaming = true
      r.tick()
      expect(r.who()).toBe('People 3')
    })
  })
})

describe('the keys of a question', () => {
  test('a held key, a modifier, a panel over the view and a text field give no answer; the clock slider does not count as typing', () => {
    withAsks([[3, 0]], (r) => {
      r.tick()
      r.key('1', { repeat: true })
      r.key('1', { metaKey: true })
      r.key('1', { target: { tagName: 'INPUT', type: 'text' } })
      r.key('9')
      r.at.covered = true
      r.key('1')
      expect(r.chosen).toEqual([])
      r.at.covered = false
      r.key('1', { target: { tagName: 'INPUT', type: 'range' } })
      expect(r.chosen).toEqual([['3:0', 0]])
    })
  })

  test('with the UI hidden a question takes no answer and shows as a small sign, which brings the UI back', () => {
    withAsks([[3, 0]], (r) => {
      r.tick()
      const sign = r.part('ask-sign')
      expect(sign.hidden).toBe(true)
      r.ui.classList.add('ui-hidden')
      r.tick()
      r.key('1')
      expect([sign.hidden, r.chosen]).toEqual([false, []])
      expect(sign.attributes['aria-label']).toContain('People 3')
      sign.click()
      r.tick()
      expect([sign.hidden, r.who()]).toEqual([true, 'People 3'])
      r.key('1')
      expect(r.chosen).toEqual([['3:0', 0]])
    })
  })
})

describe('the voice and the focus of a question', () => {
  test('one live region outside the card tells of each question and of what became of it, once', () => {
    withAsks([[3, 0], [7, 2]], (r) => {
      const voice = r.part('ask-voice')
      expect([voice.parentElement === r.ui, voice.attributes['aria-live'], voice.textContent]).toEqual([true, 'polite', ''])
      const heard: string[] = []
      const tick = (): void => {
        r.tick()
        if (heard[heard.length - 1] !== voice.textContent) {
          heard.push(voice.textContent)
        }
      }
      tick()
      r.at.year = 110
      tick()
      r.key('1')
      tick()
      r.at.now = ASK_SENT_MS
      tick()
      expect(heard.map((text) => text.split(' · ').filter((_, k) => k !== 1).slice(0, 2).join('/').slice(0, 13))).toHaveLength(3)
      expect([heard[1].includes('Sent'), heard[2].startsWith('People 7')]).toEqual([true, true])
      expect(r.ui.find((node) => node.attributes['aria-live'] !== undefined)).toEqual([voice])
    })
  })

  test('the focus goes back to where it was when the card goes, unless something else took it', () => {
    withAsks([[3, 0]], (r) => {
      const page = document as unknown as { activeElement: unknown }
      const before = new StubElement('button')
      const other = new StubElement('button')
      r.ui.append(before, other)
      before.focus()
      r.tick()
      r.keys()[0].focus()
      r.asks.length = 0
      r.tick()
      expect(page.activeElement).toBe(before)
      r.asks.push(ask(4, 1))
      r.tick()
      other.focus()
      r.asks.length = 0
      r.tick()
      expect(page.activeElement).toBe(other)
    })
  })

  test("the focus stays on a waiting people's shield when the row is built again", () => {
    withAsks([[3, 0], [7, 2]], (r) => {
      const page = document as unknown as { activeElement: StubElement }
      r.tick()
      r.part('ask-others').children[0].focus()
      r.asks.push(ask(9, 4))
      r.tick()
      expect(r.part('ask-others').children.length).toBe(2)
      expect([page.activeElement.dataset.ask, page.activeElement.isConnected]).toEqual(['7:2', true])
    })
  })
})

test('how often they take an answer by themselves is a whole sentence in its tip', () => {
  expect(aloneTip('2 in 5')).toBe('If you leave it to them, they choose this 2 times in 5')
  expect(aloneTip('even odds')).toBe('If you leave it to them, they choose this 1 time in 2')
  expect(aloneTip('almost surely')).toBe('If you leave it to them, they almost surely choose this')
  expect(aloneTip('never')).toBe('If you leave it to them, they never choose this')
})
