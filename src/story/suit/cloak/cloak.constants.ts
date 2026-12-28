/* The cloak open in the air: how fast he sinks on a world that pulls like Earth, how much of the pull tells there, how fast he comes to that; how fast it takes him where he pushes and how soon it follows him and the wind; how much each patch slows his fall and a torn cloth hastens it, and a storm holds him up; and how fast he goes at most. */
export const SAIL = { sink: 19, pull: 264, power: 0.85, eases: 7, glides: 66, follows: 1.5, patch: 0.045, rent: 1.6, storm: 0.6, most: 190 } as const

/* He comes down so hard that it tears, by so much for each cell a second more; by a fire so near it is singed so much a second; and with one mending so much of it is whole again. */
export const TEARS = { from: 150, per: 1 / 130, least: 0.2, fire: 26, burns: 0.22 } as const
