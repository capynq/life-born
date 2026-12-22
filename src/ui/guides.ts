import type { CardTab } from './cardTabs'
import type { CardIcon } from './cardIcons'

/* The [?] guides (LB-124 guides): one per window and per card or codex tab. Each step names a part of its window by a CSS selector, looked up inside the window. The page outlines that live part, and scripts/guideShots.ts measures it to place the highlight on the step's picture, so the selectors here are the one source for both. The words are in guideText.ts, the pictures and their highlight boxes in public/guide/manifest.json. */

export type GuideId = 'hud' | 'dock' | 'rail' | 'map' | 'world' | 'home' | 'civ' | 'star' | 'galaxy' | 'hole' | 'watch' | 'past' | 'saved' | 'story' | 'timeline' | 'settings' | 'ask' | 'finder'

export interface GuideStep {
  /* Text key in GUIDE_TEXT and step key in the manifest: `${guide}.${name}`. */
  key: string
  /* The live part: the first shown element that matches, inside the window (or anywhere on the page when `page` is set). Empty: the step is about the whole picture. */
  part: string
  page?: boolean
  /* Every shown match together (a run of plain card lines), not only the first. */
  all?: boolean
  /* The part may be missing from a universe (heirs come only after a break-up): its picture then has no highlight. */
  maybe?: boolean
}

export interface GuideSpec {
  title: string
  /* The window the guide sits next to and whose picture it shows. */
  host: string
  steps: readonly GuideStep[]
  /* A picture-heavy window: its [?] pulses once the first time it shows in a session. */
  pulse?: boolean
  /* A second guide for the same window, opened from a link in this one, so the window keeps one [?]. */
  next?: GuideId
}

type StepRow = readonly [string, string] | readonly [string, string, 'page' | 'all' | 'maybe']

function steps(id: GuideId, list: readonly StepRow[]): GuideStep[] {
  return list.map(([name, part, how]) => ({ key: `${id}.${name}`, part, ...(how === 'page' ? { page: true } : how === 'all' ? { all: true } : how === 'maybe' ? { maybe: true } : {}) }))
}

export const GUIDES: Readonly<Record<GuideId, GuideSpec>> = {
  hud: {
    title: 'The top panel',
    host: '.hud',
    steps: steps('hud', [
      ['age', '.hud-age'],
      ['era', '.hud-era'],
      ['focus', '.hud-focus'],
      ['civs', '.hud-civs'],
    ]),
  },
  dock: {
    title: 'Time and view controls',
    host: '.controls',
    steps: steps('dock', [
      ['pause', '[data-action="pause"]'],
      ['clock', '.speed'],
      ['slider', '.speed-track'],
      ['theirs', '.speed-theirs'],
      ['view', '[data-group="view"]'],
      ['panels', '[data-group="panels"]'],
    ]),
  },
  rail: {
    title: 'The civilisations list',
    host: '.civ-rail',
    pulse: true,
    next: 'map',
    steps: steps('rail', [
      ['row', '.civ-row-wrap:first-of-type .civ-row'],
      ['world', '.civ-row .civ-world'],
      ['stars', '.civ-row-wrap:first-of-type .civ-row-top'],
      ['badge', '.civ-row .civ-badge'],
      ['eye', '.civ-row-wrap:first-of-type .civ-watch'],
      ['news', '.civ-news'],
    ]),
  },
  map: {
    title: 'The civilisations view',
    host: '.civ-rail',
    pulse: true,
    steps: steps('map', [
      ['view', '.civ-view-btn'],
      ['land', ''],
      ['traffic', ''],
      ['banner', '.civ-banner:not(.is-edge)', 'page'],
      ['edge', '.civ-banner.is-edge', 'page'],
      ['pick', ''],
    ]),
  },
  world: {
    title: 'A world',
    host: '.card',
    pulse: true,
    next: 'home',
    steps: steps('world', [
      ['globe', '.card-portrait'],
      ['pictures', '.card-orbit, .card-elems', 'all'],
      ['ladder', '.card-ladder'],
      ['hand', '.hand-row'],
      ['preview', '.hand-preview'],
      ['strip', '.card-moons, .strip', 'all'],
    ]),
  },
  home: {
    title: 'A home world',
    host: '.card',
    steps: steps('home', [
      ['views', '.world-views'],
      ['countries', '.card-portrait'],
      ['cities', '.world-view[data-view="cities"]'],
      ['counts', '.world-counts, .world-note', 'all'],
    ]),
  },
  civ: {
    title: 'A civilisation',
    host: '.card',
    pulse: true,
    steps: steps('civ', [
      ['head', '.card-civ-head'],
      ['ladder', '.card-civ-ladder'],
      ['holds', '.card-civ-holds'],
      ['meters', '.card-civ-meters'],
      ['turns', '.card-civ-turns'],
      ['rel', '.card-civ-rel'],
    ]),
  },
  star: {
    title: 'A star',
    host: '.card',
    steps: steps('star', [
      ['head', '.card-head .title'],
      ['picture', '.star-portrait'],
      ['lines', '.card-pane > .line:not(:empty)', 'all'],
      ['strip', '.strip'],
      ['save', '.card-bookmark'],
    ]),
  },
  galaxy: {
    title: 'A galaxy',
    host: '.card',
    steps: steps('galaxy', [
      ['head', '.card-head .title'],
      ['picture', '.galaxy-portrait'],
      ['share', '.share-card'],
      ['lines', '.card-pane > .line:not(:empty)', 'all'],
      ['history', '.card-history'],
      ['actions', '.card-actions'],
    ]),
  },
  hole: {
    title: 'A black hole',
    host: '.card',
    steps: steps('hole', [
      ['picture', '.star-portrait'],
      ['lines', '.card-pane > .line:not(:empty)', 'all'],
      ['actions', '.card-actions'],
    ]),
  },
  watch: {
    title: 'Watching a civilisation',
    host: '.watch-strip',
    pulse: true,
    next: 'past',
    steps: steps('watch', [
      ['head', '.watch-head'],
      ['segs', '.watch-segs'],
      ['area', '.watch-seg:last-child'],
      ['marks', '.watch-mark', 'all'],
      ['heirs', '.watch-heirs', 'maybe'],
      ['stop', '.watch-stop'],
    ]),
  },
  past: {
    title: 'Their world’s story',
    host: '.watch-strip',
    steps: steps('past', [
      ['icons', '.watch-world-icon', 'all'],
      ['look', '.watch-seg.is-look'],
      ['window', '.look-back', 'page'],
      ['chips', '.look-back-chips', 'page'],
    ]),
  },
  saved: {
    title: 'Saved',
    host: '.codex',
    steps: steps('saved', [
      ['tabs', '.codex-tabs'],
      ['rows', '.saved-item:first-child .saved-row'],
      ['state', '.saved-item:first-child .saved-state'],
      ['unsave', '.saved-item:first-child .saved-unsave'],
    ]),
  },
  story: {
    title: 'Story',
    host: '.codex',
    steps: steps('story', [
      ['tabs', '.codex-tabs'],
      ['rows', '.story-row'],
      ['kinds', '.story-kind'],
    ]),
  },
  timeline: {
    title: 'Timeline',
    host: '.codex',
    steps: steps('timeline', [
      ['tabs', '.codex-tabs'],
      ['strip', '.calendar-track'],
      ['late', '.calendar-late'],
      ['list', '.calendar-list'],
    ]),
  },
  settings: {
    title: 'Settings',
    host: '.settings',
    steps: steps('settings', [
      ['look', '[data-guide-part="look"]'],
      ['comfort', '[data-guide-part="comfort"]'],
      ['saves', '[data-guide-part="saves"]'],
    ]),
  },
  ask: {
    title: 'A question from a civilisation',
    host: '.ask-panel',
    steps: steps('ask', [
      ['head', '.ask-top'],
      ['question', '.ask-question'],
      ['answers', '.ask-answers'],
      ['left', '.ask-left'],
    ]),
  },
  finder: {
    title: 'The galaxy finder',
    host: '.galaxy-list',
    steps: steps('finder', [
      ['rows', '.galaxy-rows'],
      ['here', '.galaxy-row-here'],
      ['keys', '.galaxy-list-note'],
    ]),
  },
}

export const GUIDE_IDS = Object.keys(GUIDES) as GuideId[]

export function isGuideId(text: string | undefined): text is GuideId {
  return text !== undefined && Object.hasOwn(GUIDES, text)
}

type CardKind = Extract<CardIcon, 'world' | 'moon' | 'rogue' | 'star' | 'binary' | 'dwarf' | 'neutron' | 'cloud' | 'hole' | 'galaxy'>

const CARD_GUIDE: Readonly<Record<CardKind, GuideId>> = {
  world: 'world',
  moon: 'world',
  rogue: 'world',
  star: 'star',
  binary: 'star',
  dwarf: 'star',
  neutron: 'star',
  cloud: 'star',
  hole: 'hole',
  galaxy: 'galaxy',
}

/* The card's [?] follows the open tab and the kind of body shown. */
export function cardGuideOf(tab: CardTab, kind: CardIcon | null): GuideId {
  if (tab === 'civ') {
    return 'civ'
  }
  return kind !== null && Object.hasOwn(CARD_GUIDE, kind) ? CARD_GUIDE[kind as CardKind] : 'star'
}

export function guideTip(id: GuideId): string {
  return `Guide: ${GUIDES[id].title.charAt(0).toLowerCase()}${GUIDES[id].title.slice(1)} (/)`
}
