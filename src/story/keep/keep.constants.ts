import type { PagePieces } from '../../save/persist'

/* Where the page itself notes her place, as leaving a page gives a save no time. */
export const PLACE_KEY = 'lifeborn.story.place'

/* The stars she knows, apart from it: they may be many, and change seldom. */
export const CHART_KEY = 'lifeborn.story.chart'

/* How often, in seconds. */
export const PLACE_S = 5

/* A jump of so many years is a sleep: the universe after it is worth a save. */
export const SLEEP_YEARS = 1e5

/* What Explore keeps of its page and Story has none of: the parts as they are before anything has happened. */
export const EXPLORE_PARTS: Omit<PagePieces, 'view' | 'story'> = {
  names: { v: 1, records: [], retired: [], recent: [], everGiven: [], bornCount: 0, shortUsed: 0, moved: [], endings: [], used: [] },
  feed: { items: [], nextId: 1, seenKeys: [], tidalNotableAt: [], unreadCount: 0, opened: false },
  galaxies: { galaxies: [], held: [], born: [], births: [], run: 0, loud: [], settled: [], initial: [], started: false, lastTime: null, rewindCount: 0, nextUid: 1, haloNames: [], covering: [], morphs: [] },
  chronicle: { live: [], archive: [], lastTime: null },
  milestones: { bangAt: null, now: 0, sawStar: false, fired: [], firsts: [], queue: [], satisfied: [], active: null, pendingPulse: null },
  toasts: { announced: [], onces: [] },
  rogueCauses: { entries: [] },
  lateStory: {
    beats: { lastBirthAt: null, longestGap: 0, peakWorlds: 0, stableSince: null, stableLow: 0, halfSince: null, zeroSince: null, said: [], nextGalaxyPass: 0, galaxies: [] },
    eras: { rank: 0, peak: 0, peakTime: 0, reference: 0, riseTime: 0, halfSince: null, tenthSince: null },
    births: 0,
    worldSeen: false,
    light: 0,
    lightAtWaning: null,
    lastTime: null,
  },
  heartTitles: [],
  haloPairs: [],
  outsideZone: [],
}
