/* Seconds for a card to wake and to fall asleep, and for a kept universe's picture to come out of the dark. */
export const WAKE_S = 0.45
export const COME_S = 0.7
/* A new universe: the card opens over the whole view while its web falls back into the one point. `opened` and `point` are shares of that time. */
export const BEGIN = { lastsS: 1.9, opened: 0.55, point: 0.68 } as const
/* A new Story: its card's sky opens over the whole view and goes on as the scene with the pilot. */
export const TALE_S = 1.1
/* A kept one opens over the whole view and is simply there. */
export const GO_ON_S = 1.5
/* A kept universe stands this far right of its card's middle, in shares of the width, clear of the words. */
export const ASIDE = 0.17
/* The other pictures leave in this share of the time. */
export const OTHERS_GONE = 0.3
/* A still picture is the one of this moment. */
export const STILL_AT_S = 6
export const REST_FRAME_MS = 30
/* Slices of the Big Bang's patterns made while the menu waits, so that the point has its tongues when it opens. */
export const BAKE_SLICE_MS = 3
export const LEAVE_MS = 450
/* The menu gives way after this long even if no frame of the kept universe has come. */
export const FRAME_WAIT_MS = 8000
