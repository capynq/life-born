export const RESUME_FAILED_NOTICE = 'Your saved universe could not continue, so a new one began. The saved one has not been changed.'
export const UNREADABLE_SAVE_LINE = 'This saved universe could not be read.'
export const OTHER_VERSION_LINES: readonly string[] = ['This saved universe was made by another version of Life-Born, so it cannot continue in this one.', 'It has not been changed. A New Big Bang starts a new universe.']
export const OTHER_VERSION_FILE = 'this universe was saved by another version of Life-Born and cannot be opened in this one'

/* A save that goes on failing is told again after this long. */
export const SAVE_RETELL_MS = 4 * 60_000
