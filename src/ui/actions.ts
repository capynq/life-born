
export type Action =
  | 'pause'
  | 'slower'
  | 'faster'
  | 'slowerBand'
  | 'fasterBand'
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
  | 'civView'
  | 'nextCiv'
  | 'watchCiv'
  | 'guide'

export const CLOSE_TIP = 'Close (Esc)'

export interface ActionLabel {
  label: string
  hotkey: string
}

export interface EscapeState {
  /* A [?] guide is open (LB-124 guides): Esc closes it first. */
  guideOpen?: boolean
  /* A power's preview (LB-8) is shown on the card: Esc closes it after a guide and any window opened over the card (settings, help, the codex, the log, the finder), before the camera ladder, and nothing else moves (LB-130). */
  previewOpen?: boolean
  helpOpen: boolean
  logOpen: boolean
  galaxiesOpen?: boolean
  following: boolean
  settingsOpen?: boolean
  uiHidden?: boolean
  calendarOpen?: boolean
  closeUp?: boolean
  systemStop?: boolean
  ended?: boolean
  /* The look-back of a people is open over its card (LB-147). */
  storyOpen?: boolean
  /* A people's question covers the card (LB-135): Esc still shuts the windows over it, and leaves what lies under it alone. */
  asking?: boolean
  /* A people that ended stands on its card (LB-147): Esc closes it. */
  peopleEnded?: boolean
  /* Watching a civilisation (LB-124): Esc stops watching before it steps out. */
  watching?: boolean
}

export type EscapeStep =
  | 'closeGuide'
  | 'closePreview'
  | 'closeSettings'
  | 'showUi'
  | 'closeHelp'
  | 'closeCalendar'
  | 'closeLog'
  | 'closeGalaxies'
  | 'closeStory'
  | 'stay'
  | 'dismissEnded'
  | 'closePeople'
  | 'stopWatching'
  | 'leaveCloseUp'
  | 'stepOut'
  | 'stopFollowing'
  | 'deselect'

export function escapeStep(state: EscapeState): EscapeStep {
  if (state.guideOpen) {
    return 'closeGuide'
  }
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
  if (state.storyOpen) {
    return 'closeStory'
  }
  if (state.asking) {
    return 'stay'
  }
  if (state.previewOpen) {
    return 'closePreview'
  }
  if (state.ended) {
    return 'dismissEnded'
  }
  if (state.peopleEnded) {
    return 'closePeople'
  }
  if (state.watching) {
    return 'stopWatching'
  }
  if (state.closeUp) {
    return 'leaveCloseUp'
  }
  if (state.systemStop) {
    return 'stepOut'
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
  ['{', 'slowerBand'],
  ['}', 'fasterBand'],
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
  ['v', 'civView'],
  ['V', 'civView'],
  ['j', 'nextCiv'],
  ['J', 'nextCiv'],
  ['w', 'watchCiv'],
  ['W', 'watchCiv'],
  ['/', 'guide'],
])

/* The one tooltip shape for a control with a key: "Label (Key)", then the reason when the control is off. */
export function hotkeyTip(label: string, hotkey: string, reason?: string): string {
  return reason === undefined ? `${label} (${hotkey})` : `${label} (${hotkey}) · ${reason}`
}

export function keyTip(action: Action, reason?: string): string {
  return hotkeyTip(ACTION_LABELS[action].label, ACTION_LABELS[action].hotkey, reason)
}

export function actionForKey(key: string): Action | null {
  return KEY_ACTIONS.get(key) ?? null
}

export const ACTION_LABELS: Record<Action, ActionLabel> = {
  pause: { label: 'Pause', hotkey: 'Space' },
  slower: { label: 'Slower', hotkey: '[' },
  faster: { label: 'Faster', hotkey: ']' },
  slowerBand: { label: 'A band slower', hotkey: '{' },
  fasterBand: { label: 'A band faster', hotkey: '}' },
  toggleDarkMatter: { label: 'Dark matter view', hotkey: 'D' },
  zoomIn: { label: 'Zoom in', hotkey: '+' },
  zoomOut: { label: 'Zoom out', hotkey: '-' },
  resetView: { label: 'Reset view', hotkey: '0' },
  help: { label: 'Help', hotkey: 'H' },
  follow: { label: 'Follow', hotkey: 'F' },
  deselect: { label: 'Step out', hotkey: 'Esc' },
  diveIn: { label: 'Frame selection', hotkey: 'Enter' },
  diveOut: { label: 'Step out', hotkey: 'Backspace' },
  clouds: { label: 'Clouds', hotkey: 'C' },
  planetOverlay: { label: 'Highlight habitable', hotkey: 'P' },
  nextWorld: { label: 'Next habitable world', hotkey: 'N' },
  eventLog: { label: 'Story', hotkey: 'L' },
  stats: { label: 'Stats', hotkey: 'I' },
  resetSpeed: { label: 'Reset speed', hotkey: '\\' },
  settings: { label: 'Settings', hotkey: ',' },
  hideUi: { label: 'Hide UI', hotkey: 'U' },
  toParent: { label: 'Up to parent planet', hotkey: 'K' },
  quiet: { label: 'Quiet mode', hotkey: 'Q' },
  yourStars: { label: 'Saved', hotkey: 'Y' },
  calendar: { label: 'Timeline', hotkey: 'T' },
  codex: { label: 'Codex', hotkey: 'X' },
  devLog: { label: 'Dev log', hotkey: 'debug' },
  bookmark: { label: 'Save', hotkey: 'B' },
  galaxies: { label: 'Galaxy finder', hotkey: 'G' },
  civView: { label: 'Civilisations view', hotkey: 'V' },
  nextCiv: { label: 'Next civilisation', hotkey: 'J' },
  watchCiv: { label: 'Watch a civilisation', hotkey: 'W' },
  guide: { label: 'Guide to the panel under the pointer', hotkey: '/' },
}
