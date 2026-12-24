import { describe, expect, test } from 'bun:test'
import { besideSwarm, chipOf, starFacts } from '../src/ui/cardFacts'
import { cometCardLines } from '../src/ui/cometText'
import type { CardLines } from '../src/ui/describeKind'

/* The short facts of the low card (LB-135): a quiet label, its value, and the whole line as the tip. */
describe('the facts of a star', () => {
  const lines = (more: Partial<CardLines>): CardLines => ({ title: 'Ada', kind: 'Star', mass: 'Mass 1 Sun', age: 'Age 1 billion years', ...more })

  test('a chip is a label and what follows it, up to the first aside', () => {
    expect(chipOf('Mass 0.54 Earth · rocky')).toEqual({ label: 'Mass', text: '0.54 Earth', tip: 'Mass 0.54 Earth · rocky' })
    expect(chipOf('Quiet · not feeding')).toEqual({ label: 'Quiet', text: 'not feeding', tip: 'Quiet · not feeding' })
  })

  test('the years left lose their "left", also where the star of a pair is named after them', () => {
    const left = (life: string): string | undefined => starFacts(lines({ life }), false, undefined).chips.find((chip) => chip.tip === life)?.text
    expect(left('About 5 billion years left')).toBe('5 billion years')
    expect(left('About 5 billion years left · star B')).toBe('5 billion years · star B')
  })

  test('a comet says its size under a label', () => {
    const facts = starFacts(cometCardLines({ targetName: 'Kel b', sizeKm: 1200, years: 3, shielded: false, tier: 3 }), false, undefined)
    expect(facts.chips[0]).toEqual({ label: 'Size', text: '1,200 km across', tip: 'Size 1,200 km across' })
  })

  test('beside a swarm there is no room for the story: it heads the panel, and nothing is lost', () => {
    const facts = starFacts(lines({ feed: 'Feeding from star B', remnant: 'Hot and bright', barren: 'No worlds' }), false, undefined)
    const beside = besideSwarm(facts)
    expect(facts.story.length).toBeGreaterThan(0)
    expect(beside.story).toEqual([])
    expect(beside.more.map(({ text }) => text)).toEqual([...facts.story, ...facts.more.map(({ text }) => text)])
  })
})
