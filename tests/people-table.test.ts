import { describe, expect, spyOn, test } from 'bun:test'
import type { CivInfo } from '../src/app/civBook'
import { CIV_FLAG } from '../src/features/civs/frame'
import { STAGE } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import { iconUrl, type CivIcon } from '../src/ui/civIcons'
import { ENDURED_WHY, PEOPLE_STATE, type PeopleStateId } from '../src/ui/people/peopleText'
import { people, withPeople } from './helpers/peopleRig'

/* What a people is, set by hand, and all the card says of it: the sign, the word, the reason and the first key. No two of them may contradict each other. */
interface Row {
  is: Partial<CivInfo>
  countriesFight?: boolean
  /* Their stars went from five to this many just now. */
  stars?: number
  icon: CivIcon
  mood: string
  title: string
  why: string
  key: string
}

const HOME = 'home'
const SEAT = 'seat'

const TABLE: Record<PeopleStateId, Row> = {
  rising: { is: { stage: STAGE.rising }, icon: 'rising', mood: 'calm', title: 'Minds are rising', why: 'They learn to speak, to hunt and to make fire', key: SEAT },
  farms: { is: { stage: STAGE.settled }, icon: 'farms', mood: 'calm', title: 'Farms and villages', why: 'They live off the land and spread over it', key: SEAT },
  cities: { is: { stage: STAGE.worldwide }, icon: 'cities', mood: 'calm', title: 'Cities cover their world', why: 'A great fall would put them back on their farms', key: SEAT },
  space: { is: { stage: STAGE.spacefaring }, icon: 'space', mood: 'calm', title: 'Reaching for space', why: 'They look for a way to other stars', key: SEAT },
  stars: { is: {}, icon: 'stars', mood: 'calm', title: 'Steady', why: 'They hold their stars together', key: HOME },
  home: { is: { stage: STAGE.inward }, icon: 'home', mood: 'calm', title: 'Stayed home', why: 'They chose their own world over the stars', key: SEAT },
  homeBoom: { is: { stage: STAGE.worldwide, pattern: PATTERN.homeBoom }, icon: 'boom', mood: 'thrive', title: 'Growing fast', why: 'More people and bigger towns every age', key: SEAT },
  boom: { is: { pattern: PATTERN.boom }, stars: 7, icon: 'boom', mood: 'thrive', title: 'Growing fast', why: 'They settle star after star', key: HOME },
  losing: { is: { pattern: PATTERN.boom }, stars: 3, icon: 'falling', mood: 'calm', title: 'Losing stars', why: 'They hold fewer now than a moment ago', key: 'lost' },
  trade: { is: { pattern: PATTERN.tradeBoom }, icon: 'trade', mood: 'thrive', title: 'Growing rich', why: 'Trade with their neighbours fills their stores', key: 'trade' },
  golden: { is: { pattern: PATTERN.golden }, icon: 'golden', mood: 'thrive', title: 'A golden age', why: 'Rich, and of one mind', key: HOME },
  still: { is: { pattern: PATTERN.stagnation }, icon: 'stagnation', mood: 'calm', title: 'Standing still', why: 'Little changes from age to age', key: HOME },
  overreach: { is: { pattern: PATTERN.overreach }, icon: 'apart', mood: 'warn', title: 'Stretched thin', why: 'More stars than they can hold together', key: HOME },
  pullback: { is: { pattern: PATTERN.overreach, flags: CIV_FLAG.after }, stars: 4, icon: 'pullback', mood: 'warn', title: 'Pulling back', why: 'They give up stars to hold the rest', key: 'lost' },
  bust: { is: { stage: STAGE.worldwide, pattern: PATTERN.homeBoom, flags: CIV_FLAG.after }, icon: 'bust', mood: 'warn', title: 'The boom has broken', why: 'They grew too fast, and towns stand empty', key: SEAT },
  shortage: { is: { pattern: PATTERN.tradeBoom, flags: CIV_FLAG.after }, icon: 'shortage', mood: 'warn', title: 'Shortages spread', why: 'The trade boom used up what they had', key: HOME },
  breakaway: { is: { pattern: PATTERN.breakaway }, stars: 2, icon: 'uprising', mood: 'warn', title: 'Losing their own', why: 'Some of their stars became a new people', key: 'lost' },
  war: { is: { pattern: PATTERN.golden, foe: 9 }, stars: 4, icon: 'war', mood: 'warn', title: 'At war', why: 'They fight the P9 for their stars', key: 'war' },
  homeWar: { is: { stage: STAGE.worldwide, pattern: PATTERN.homeGolden }, countriesFight: true, icon: 'war', mood: 'warn', title: 'At war', why: 'Their countries fight each other', key: SEAT },
  civilWar: { is: { pattern: PATTERN.civilWar }, icon: 'war', mood: 'warn', title: 'War among themselves', why: 'Their own stars fight each other', key: HOME },
  famine: { is: { stage: STAGE.settled, pattern: PATTERN.famine }, icon: 'famine', mood: 'warn', title: 'Hungry', why: 'There is not enough food for all', key: SEAT },
  plague: { is: { stage: STAGE.settled, pattern: PATTERN.plague }, icon: 'plague', mood: 'warn', title: 'Sick', why: 'A plague spreads from town to town', key: SEAT },
  uprising: { is: { stage: STAGE.worldwide, pattern: PATTERN.uprising }, icon: 'uprising', mood: 'warn', title: 'Uprising', why: 'They rise against their rulers', key: SEAT },
  dark: { is: { pattern: PATTERN.darkAge }, icon: 'dark', mood: 'warn', title: 'A dark age', why: 'Poor, and fewer with every age', key: HOME },
  recover: { is: { pattern: PATTERN.darkAge, flags: CIV_FLAG.endured | CIV_FLAG.after }, icon: 'recover', mood: 'calm', title: 'They recover', why: 'The dark age is behind them', key: HOME },
  last: { is: { flags: CIV_FLAG.endured }, icon: 'dusk', mood: 'warn', title: 'On their last chance', why: ENDURED_WHY, key: HOME },
  dusk: { is: { flags: CIV_FLAG.twilight }, icon: 'dusk', mood: 'warn', title: 'In their twilight', why: 'The last of their ages draws to its end', key: HOME },
  near: { is: { endIn: 8e6 }, icon: 'dusk', mood: 'danger', title: 'Close to their end', why: 'They are gone within 10 million years', key: HOME },
  sun: { is: { stage: STAGE.inward, flags: CIV_FLAG.sunEnds }, icon: 'crisis', mood: 'warn', title: 'Losing their world', why: 'Their sun soon ends all life there', key: SEAT },
}

const place = { subject: { kind: 'system', id: 40, sysId: 40 }, x: 0, y: 0, time: 0 } as const
const MOODS = ['calm', 'thrive', 'warn', 'danger']

describe('all the card says of a people is one story', () => {
  test.each(Object.entries(TABLE))('%s', (_, row) => {
    withPeople((r) => {
      spyOn(r.sights, 'targetOf').mockReturnValue(place)
      spyOn(r.sights, 'lastLost').mockReturnValue(40)
      spyOn(r.sights, 'busiestLane').mockReturnValue(41)
      spyOn(r.sights, 'frontOf').mockReturnValue(42)
      r.world.war = row.countriesFight === true
      r.timeline.observe(r.book)
      r.select('p3', 3)
      if (row.stars !== undefined || row.title === 'On their last chance') {
        r.tick()
      }
      r.book.rev++
      r.book.civs.set(3, people({ ...row.is, lights: row.stars ?? 5 }))
      r.timeline.observe(r.book)
      r.at.now += 5000
      r.tick()
      const card = r.part('people-card')
      const arrow = r.part('life-tally').attributes['aria-label']
      expect({ mood: MOODS.filter((mood) => card.classList.contains(`is-${mood}`)), icon: r.part('people-plate').children[0].style.backgroundImage, title: r.title(), why: r.part('people-why').textContent, key: r.keys()[0].dataset.key }).toEqual({ mood: [row.mood], icon: `url(${iconUrl(row.icon)})`, title: row.title, why: row.why, key: row.key })
      expect(arrow.includes('lost just now')).toBe((row.stars ?? 5) < 5)
    })
  })

  test('the words of the table are the words of the card, and only one of its states holds for good without a reason of its own', () => {
    expect(Object.keys(TABLE).sort()).toEqual(Object.keys(PEOPLE_STATE).sort())
    const lines = Object.values(TABLE).map((row) => row.why)
    expect(new Set(lines).size).toBe(lines.length)
  })
})
