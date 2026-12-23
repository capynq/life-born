import { describe, expect, test } from 'bun:test'
import { LifeCard, type LifeCardHandlers, type LifeHost } from '../src/ui/lifeCard'
import { LifeKeys } from '../src/ui/lifeKeys'
import { LIFE_TEXT } from '../src/ui/lifeText'
import type { TipLayer } from '../src/ui/tooltip'
import { StubElement, withStubDom } from './helpers/stubDom'

const tips = { owns: () => false, hide: () => {}, clear: () => {} } as unknown as TipLayer
const el = (node: HTMLElement): StubElement => node as unknown as StubElement
const html = (node: StubElement): HTMLElement => node as unknown as HTMLElement
const other = { url: 'data:star', tip: 'The card of Orin' }
const named = (root: StubElement, name: string): StubElement => root.find((node) => node.className.split(' ').includes(name))[0]

describe('the keys that switch the sides while a people is watched', () => {
  test('two keys stand while something is selected, the open side pressed; alone the life line has none, and Watching always stops', () => {
    withStubDom(() => {
      const said: string[] = []
      const keys = new LifeKeys(tips, (side) => said.push(side), () => said.push('stop'))
      const root = el(keys.root)
      const [card, life, stop] = ['life-other', 'life-line', 'watch-stop'].map((name) => named(root, name))
      keys.show('life', null)
      expect([card.hidden, life.hidden]).toEqual([true, true])
      keys.show('card', other)
      expect([card.hidden, card.attributes['aria-pressed'], life.attributes['aria-pressed'], card.attributes['aria-label'], life.attributes['aria-label']]).toEqual([false, 'true', 'false', other.tip, LIFE_TEXT.life])
      keys.show('life', other)
      expect([card.attributes['aria-pressed'], life.attributes['aria-pressed']]).toEqual(['false', 'true'])
      card.click()
      life.click()
      stop.click()
      expect(said).toEqual(['card', 'life', 'stop'])
    })
  })
})

interface Stage {
  life: LifeCard
  ui: StubElement
  host: { isOpen: boolean; ends: HTMLElement; acts: HTMLElement; peopleShown: number }
  log: string[]
  head: StubElement
  key(name: string): StubElement
}

function withLife(run: (s: Stage) => void): void {
  withStubDom((ui) => {
    const log: string[] = []
    const [ends, acts] = [new StubElement('div'), new StubElement('span')]
    ends.append(acts)
    ui.append(ends)
    const host = { isOpen: false, ends: html(ends), acts: html(acts), peopleShown: -1, sideKey: () => other }
    const h = { stop: () => log.push('stop'), frame: () => log.push('frame'), heir: () => {}, jump: () => {}, shown: () => {}, turned: () => log.push('turned') } as unknown as LifeCardHandlers
    const life = new LifeCard(html(ui), tips, host as LifeHost, h)
    run({ life, ui, host, log, head: named(el(life.root), 'life-head'), key: (name) => named(ui, name) })
  })
}

describe('the card of a watched people', () => {
  test('stands alone while nothing is selected, and its shield frames them again', () => {
    withLife(({ life, ui, log, head, key }) => {
      life.open(5)
      expect([el(life.root).isConnected, ui.classList.contains('is-life'), ui.classList.contains('is-lone')]).toEqual([true, true, true])
      expect(head.contains(key('watch-stop'))).toBe(true)
      key('life-emblem').click()
      key('watch-stop').click()
      expect(log).toEqual(['turned', 'frame', 'stop'])
    })
  })

  test('its keys turn to the card of what is selected and back; the side picked stays, and the keys stand in the head that shows', () => {
    withLife(({ life, ui, host, log, head, key }) => {
      life.open(5)
      host.isOpen = true
      host.peopleShown = 5
      life.sync(5)
      expect([ui.classList.contains('is-lone'), head.contains(el(host.acts))]).toEqual([false, true])
      key('life-other').click()
      expect(ui.classList.contains('is-life')).toBe(false)
      expect([el(host.ends).contains(key('watch-stop')), el(host.ends).contains(el(host.acts))]).toEqual([true, true])
      life.sync(5)
      expect(ui.classList.contains('is-life')).toBe(false)
      key('life-line').click()
      expect([ui.classList.contains('is-life'), head.contains(key('watch-stop'))]).toEqual([true, true])
      expect(log).toEqual(['turned', 'turned', 'turned'])
    })
  })

  test("another body's own keys stay on its card; a deselection shows the life line whatever side was picked", () => {
    withLife(({ life, ui, host, head, key }) => {
      life.open(5)
      host.isOpen = true
      host.peopleShown = 8
      life.sync(5)
      expect([ui.classList.contains('is-lone'), head.contains(el(host.acts))]).toEqual([true, false])
      key('life-other').click()
      host.isOpen = false
      life.sync(5)
      expect(ui.classList.contains('is-life')).toBe(true)
    })
  })

  test('the focus stays on a key that moves with the side, and hiding gives the card its keys back', () => {
    withLife(({ life, ui, host, key }) => {
      life.open(5)
      host.isOpen = true
      host.peopleShown = 5
      life.sync(5)
      key('life-other').focus()
      key('life-other').click()
      expect((document as unknown as { activeElement: unknown }).activeElement).toBe(key('life-other'))
      life.hide()
      expect([el(life.root).isConnected, ui.classList.contains('is-life'), el(host.ends).contains(el(host.acts)), key('watch-stop')]).toEqual([false, false, true, undefined as unknown as StubElement])
    })
  })
})
