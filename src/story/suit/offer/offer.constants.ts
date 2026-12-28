/* Where the mask lies in this universe: before the den of the hunters, by the old ship, or on the staff of one who hunted there long ago. */
export const PLACES = ['den', 'wreck', 'staff'] as const
export type MaskPlace = (typeof PLACES)[number]
/* What he is offered first he can get on so many worlds with ground, the ones he comes to first. */
export const FIRST_WORLDS = 3

/* What earns the cloak: a gift to any of them, or that he turned something bad from them. Where that never comes, so many gifts to one village do. */
export const EARNS = { gift: 1, saved: 3 } as const
export type Earned = keyof typeof EARNS

/* How far the mask lies from what it lies by, how it is looked for, how far from him it may come to be there, and how often that is asked. */
export const LAID = { den: { x: 4, y: 26 }, wreck: { x: -52, y: 26 }, staff: 230, step: 9, seek: 150, unseen: 190, asks: 0.5 } as const
/* How free the ground is round it. */
export const CLEAR = { by: 9, even: 2 } as const
/* The shape of a mask that hangs on a staff. */
export const ON_STAFF = 1
/* The first village that gives him a cloak sews it from its own colour and one of these many further on. */
export const SECOND = 3
/* The cloak is set down on the nearest free ground, looked for in such steps so far round. */
export const SETS = { step: 4, seek: 44 } as const
