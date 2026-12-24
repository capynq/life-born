/* Swarms of rocks that share a giant's orbit (LB-144). They stay a sixth of a turn ahead of it and behind it only while the star outweighs the giant this many times, and only on an orbit rounder than `roundE`. Not every giant caught any: the share that did. */
export const TROJANS = { starOverGiant: 25, roundE: 0.13, share: 0.4, salt: 0x74726f6a, turn: Math.PI / 3 } as const
