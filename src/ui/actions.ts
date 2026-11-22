import type { Stop } from '../render/closeup'

export type Action =
  | 'pause'
  | 'slower'
  | 'faster'
  | 'toggleDarkMatter'
  | 'zoomIn'
  | 'zoomOut'
  | 'resetView'
  | 'help'
  | 'follow'
  | 'deselect'
  | 'diveIn'
  | 'diveOut'
  | 'clouds'
  | 'planetOverlay'
  | 'nextWorld'
  | 'eventLog'
  | 'stats'
  | 'resetSpeed'
  | 'settings'
  | 'hideUi'
  | 'toParent'
  | 'quiet'
  | 'yourStars'
  | 'calendar'
  | 'codex'
  | 'devLog'
  | 'bookmark'
  | 'galaxies'

export interface ActionLabel {
  label: string
  hotkey: string
}

export interface CloseButton {
  label: string
  chip: string
}

export function closeButtonFor(stop: Stop, toMap = false): CloseButton {
  return stop === 'close' ? { label: toMap ? 'Back to map' : 'Back to system', chip: 'Esc' } : { label: 'Close-up', chip: 'Enter' }
}

export interface EscapeState {
  helpOpen: boolean
  logOpen: boolean
  galaxiesOpen?: boolean
  following: boolean
  settingsOpen?: boolean
  uiHidden?: boolean
  calendarOpen?: boolean
  closeUp?: boolean
}

export type EscapeStep =
  | 'closeSettings'
  | 'showUi'
  | 'closeHelp'
  | 'closeCalendar'
  | 'closeLog'
  | 'closeGalaxies'
  | 'leaveCloseUp'
  | 'stopFollowing'
  | 'deselect'

export function escapeStep(state: EscapeState): EscapeStep {
  if (state.settingsOpen) {
    return 'closeSettings'
  }
  if (state.uiHidden) {
    return 'showUi'
  }
  if (state.helpOpen) {
    return 'closeHelp'
  }
  if (state.calendarOpen) {
    return 'closeCalendar'
  }
  if (state.logOpen) {
    return 'closeLog'
  }
  if (state.galaxiesOpen) {
    return 'closeGalaxies'
  }
  if (state.closeUp) {
    return 'leaveCloseUp'
  }
  if (state.following) {
    return 'stopFollowing'
  }
  return 'deselect'
}

export function allowedWhileHelp(action: Action): boolean {
  return action === 'help' || action === 'deselect'
}

const KEY_ACTIONS: ReadonlyMap<string, Action> = new Map<string, Action>([
  [' ', 'pause'],
  ['[', 'slower'],
  [']', 'faster'],
  ['d', 'toggleDarkMatter'],
  ['D', 'toggleDarkMatter'],
  ['+', 'zoomIn'],
  ['=', 'zoomIn'],
  ['-', 'zoomOut'],
  ['_', 'zoomOut'],
  ['0', 'resetView'],
  ['h', 'help'],
  ['H', 'help'],
  ['?', 'help'],
  ['f', 'follow'],
  ['F', 'follow'],
  ['Escape', 'deselect'],
  ['Enter', 'diveIn'],
  ['Backspace', 'diveOut'],
  ['c', 'clouds'],
  ['C', 'clouds'],
  ['p', 'planetOverlay'],
  ['P', 'planetOverlay'],
  ['n', 'nextWorld'],
  ['N', 'nextWorld'],
  ['l', 'eventLog'],
  ['L', 'eventLog'],
  ['i', 'stats'],
  ['I', 'stats'],
  ['\\', 'resetSpeed'],
  [',', 'settings'],
  ['u', 'hideUi'],
  ['U', 'hideUi'],
  ['k', 'toParent'],
  ['K', 'toParent'],
  ['q', 'quiet'],
  ['Q', 'quiet'],
  ['y', 'yourStars'],
  ['Y', 'yourStars'],
  ['t', 'calendar'],
  ['T', 'calendar'],
  ['x', 'codex'],
  ['X', 'codex'],
  ['b', 'bookmark'],
  ['B', 'bookmark'],
  ['g', 'galaxies'],
  ['G', 'galaxies'],
])

export function actionForKey(key: string): Action | null {
  return KEY_ACTIONS.get(key) ?? null
}

export const ACTION_LABELS: Record<Action, ActionLabel> = {
  pause: { label: 'Pause', hotkey: 'Space' },
  slower: { label: 'Slower', hotkey: '[' },
  faster: { label: 'Faster', hotkey: ']' },
  toggleDarkMatter: { label: 'Dark matter view', hotkey: 'D' },
  zoomIn: { label: 'Zoom in', hotkey: '+' },
  zoomOut: { label: 'Zoom out', hotkey: '-' },
  resetView: { label: 'Reset view', hotkey: '0' },
  help: { label: 'Help', hotkey: 'H' },
  follow: { label: 'Follow', hotkey: 'F' },
  deselect: { label: 'Deselect', hotkey: 'Esc' },
  diveIn: { label: 'Dive in', hotkey: 'Enter' },
  diveOut: { label: 'Zoom back out', hotkey: 'Backspace' },
  clouds: { label: 'Clouds', hotkey: 'C' },
  planetOverlay: { label: 'Highlight habitable', hotkey: 'P' },
  nextWorld: { label: 'Next habitable world', hotkey: 'N' },
  eventLog: { label: 'Story', hotkey: 'L' },
  stats: { label: 'Stats', hotkey: 'I' },
  resetSpeed: { label: 'Reset speed', hotkey: '\\' },
  settings: { label: 'Settings', hotkey: ',' },
  hideUi: { label: 'Hide UI', hotkey: 'U' },
  toParent: { label: 'Up to parent planet', hotkey: 'K' },
  quiet: { label: 'Quiet · no pop-ups', hotkey: 'Q' },
  yourStars: { label: 'Saved', hotkey: 'Y' },
  calendar: { label: 'Timeline', hotkey: 'T' },
  codex: { label: 'Codex', hotkey: 'X' },
  devLog: { label: 'Dev log', hotkey: 'debug' },
  bookmark: { label: 'Bookmark', hotkey: 'B' },
  galaxies: { label: 'Galaxy finder', hotkey: 'G' },
}
