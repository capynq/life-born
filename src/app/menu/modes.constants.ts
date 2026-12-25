import type { GameMode } from '../../save/boot'

/* The modes that can be played; the page gets the chosen one, or the one a kept universe was saved with, in StartEnv.mode. */
export const OPEN_MODES: readonly GameMode[] = ['story', 'explore']
