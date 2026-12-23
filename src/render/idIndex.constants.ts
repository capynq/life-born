/* The multiplier that spreads ids over the table (2^32 over the golden ratio), the fewest slots a table asks for, and how many slots it keeps an id, so that a lookup stays short. */
export const ID_HASH = 0x9e3779b1
export const ID_SLOTS_LEAST = 8
export const ID_SLOTS_EACH = 2
