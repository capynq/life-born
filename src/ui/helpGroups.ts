import { CONTROL_GROUPS } from './helpData'

export const HELP_GROUPS_KEY = 'lifeborn.helpGroups'

export const HELP_GROUP_TITLES = {
  move: 'MOVING AROUND',
  select: 'SELECTING & FOLLOWING',
  time: 'TIME',
  planets: 'CLOSE-UP & PLANETS',
  view: 'VIEW & INTERFACE',
  cosmos: 'COSMOS',
  legend: 'LEGEND',
} as const

export type HelpGroupId = keyof typeof HELP_GROUP_TITLES

export type HelpGroupState = Record<string, boolean>

export function helpGroupIds(cosmos: boolean): readonly HelpGroupId[] {
  const controls = CONTROL_GROUPS.map((group) => group.id)
  return cosmos ? [...controls, 'cosmos', 'legend'] : [...controls, 'legend']
}

export function defaultHelpGroupState(ids: readonly string[]): HelpGroupState {
  const allOpen = ids.length <= 3
  return Object.fromEntries(ids.map((id, index) => [id, allOpen || index === 0]))
}

export function viewerStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function readHelpGroupState(storage: Storage | null, ids: readonly string[]): HelpGroupState {
  const state = defaultHelpGroupState(ids)
  try {
    const raw = storage?.getItem(HELP_GROUPS_KEY) ?? null
    const saved: unknown = raw === null ? null : JSON.parse(raw)
    if (typeof saved === 'object' && saved !== null) {
      for (const id of ids) {
        const value = (saved as Record<string, unknown>)[id]
        if (typeof value === 'boolean') {
          state[id] = value
        }
      }
    }
  } catch {
    return state
  }
  return state
}

export function writeHelpGroupState(storage: Storage | null, state: HelpGroupState): void {
  try {
    storage?.setItem(HELP_GROUPS_KEY, JSON.stringify(state))
  } catch {
    return
  }
}

export function toggleHelpGroup(state: HelpGroupState, id: string): HelpGroupState {
  return { ...state, [id]: !state[id] }
}

export function helpGroupView(open: boolean): { expanded: 'true' | 'false'; chevron: string; hidden: boolean } {
  return { expanded: open ? 'true' : 'false', chevron: open ? '▾' : '▸', hidden: !open }
}
