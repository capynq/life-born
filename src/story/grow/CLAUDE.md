# Grow

How she grows a part, the same way for all of them.

- `GROWTHS` (`grow.constants.ts`) has a row for each: so many finds (`lore.finds`: kinds read on the ground, and `lore.worlds` first read there; never from space), a piece carried to its place and welded, and she has it (`needs.grown`). `growing.ts` sends a spark for each find and shows the sockets; `hands/hold.ts` keeps a piece that comes too early and hands it out when it is due; one that is neither carried nor worn lies where it was found.
- The eye: the lens by the old ship; her light in space goes further, and `worldMarks.ts` marks water and iron on a scanned world.
- `places.ts` says where, for the globe's worker and the ground's alike, so a mark is always true.
- A new part: a row in `GROWTHS` (the order of the rows is the order she grows in), `ANCHOR` in `hands/hands.constants.ts`, a model for piece and part in `scan/holo/models.ts` with its word, `LOOKS` in `paintPiece.ts`, and how she looks with it in `paint/shipWear.ts`.
- Two things are called grown: `needs.grown`, her limbs, is the truth; `StoryState.grown` is the voyage's and follows it (`jump/voyage.ts`).
