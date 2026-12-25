import { YEARS_PER_GAME_SECOND } from '../systems/star'

/* The ship's clock while one flies, lands and walks: a world-year a wall second, in game-s per second. */
export const REST_RATE = 1 / YEARS_PER_GAME_SECOND
export const REST_FRAME_HZ = 4
/* A run to a year sends enough for a scene and gives the rest of the worker to the sim, in longer slices that still hear the page. */
export const RUN_FRAME_HZ = 10
export const RUN_SLICE_MS = 40
/* A resting clock saves for a step, a command, or this many years; a year alone is not worth a save. */
export const REST_SAVE_YEARS = 1000
