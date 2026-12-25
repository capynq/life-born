---
id: LB-152
title: A game one plays: the player as an actor, a new interface
kind: task
status: doing
priority: P0
size: XL
area: [ui, civs]
depends: []
owner: claude
created: 2026-12-25
done:
---
## Why

Owner: "I kinda not like how playable our game is, I mean we should feel more like a player here. Probably we should think about comprehensive gameplay reimagination to add abstract player as actor here, cut off big part of interface we have (especially remove a lot of [?] buttons we can see at the moment on the screen), rethink should we display all the civilizations in the list, or maybe we can let users to feel some kind of lore he can create with some civ appeared, still not sure how to combine it with ultra galaxies speed we have right now, but we should make this gameplay more really PLAYABLE, as now I feel like I'm reading just a lot of excel tables per once, cut this off and reimagine most of the UI from the ground."

## Done when

- [ ] Five options, each with who the player is, what one does each minute, how the clock of galaxies and the life of one people go together, and what is left of the interface.
- [ ] Prototype gifs of the flow of the options, sent to the owner.
- [ ] The owner has chosen; the choice is in docs/decisions.md and split into tasks.
- [ ] The `[?]` buttons are gone, whichever option is chosen.

## Notes

The options come first; nothing of the new interface is built before the choice.

2026-12-25: five sketches (flame, comet, traveller, moth, teller) were turned down by the owner: "It's sounds like a interactive cinema but we just do some repeatable actions, and it doesn't looks like some re-playable stuff. I kinda like idea with traveller that we have some ship and we do something, but plant a tree... something not linking with all the civ growth, kardashev's ladder, technologies growth and really long and entertaining gameplay we should have." Next: deeper versions built on the player's ship, with the ladder, technologies, resources, rivals and replay.

2026-12-25, later: the owner said yes to the ship direction, and: "do some really non linear gameplay where we don't feel like just a button presser, though I would prefer we have full control with mouse as well, and do a few gifs with examples of gameplay". So: no offered choices, the player acts on things in the world; several aims open at once; everything can be done by mouse, with one grammar at every scale. Gifs come before anything is built.

2026-12-25, the ship game: one game out of three versions (a world as patron, a star as founder, the galaxy as carrier); the design waits in the scratchpad until the owner has chosen. An independent review changed its main rule: the clock belongs to the ship and not to the zoom. Looking and zooming are free; years pass while she stands by, sails or sleeps, and the price is seen before. The paper tests do not prove that it is fun or that it has no best way. First proof: does one gift (a mill in one city) change a world's history more than chance does?

2026-12-25, the owner's own idea, which leads from here on: "we're traveller and we can visit some systems and world, and this where some wasd movement or some just click to move (or smth a bit more complicated) would be interesting, so we're like a stranger from another world who came here and cause the singularity (big bang), which threw us to the big extending space, where we see how stars are begins and life begins, so we're like some pilot with ship we can modernize (or fix, some basic concept idea as from No Man's Sky game beginning), and our actions can kill or start life on the planet we land." Proposed on top of it, not yet decided by the owner: repairs need matter that only the history of the universe makes (carbon, iron, rare metals, then the crafts of peoples); the way home is another Singularity, which ends this universe. How flying feels is tried first, in a toy outside the repo.

2026-12-25, on the first gameplay gif: "I don't kinda like the point that we just draw pathes with mouse, think more about what I just wrote". So nothing is drawn or dragged over the map: the player pilots the ship directly (WASD with the pointer, click to move, or both), and acts by being there, landed or on foot.

2026-12-25, more from the owner: "we probably shouldn't know about all civs appearing, so it would be local story for us we should discover, and idea with metals and chemistry elements sounds great to dig deeper, we also can do some plot on it as like we can be cause to some deaths and during our journey we should do big choices". So: no list and no announcements of peoples; one knows what one has found. Elements are to be worked out; a plot with deaths one caused and big choices.

2026-12-25, the owner flew the prototype ("it's wonderful") and decided: W always goes forward along the ship's nose; the ship is tinier; the ship has needs, so that one must land somewhere and fetch something, with a small interface for it; swinging round black holes to gain speed, with the hole huge beside the ship. Story: "I guess there we can do double plot twist. And It can depend on our actions in new universe, like if we do something and in the end we return - we see that old universe already died and we just see old old stars and black holes, until we... I dunno, see some new singularity?" So there is a way back, home is long dead, and a Singularity waits there; what one did decides how it goes on.

2026-12-25: the owner likes the three needs (fuel, hull, air) and adds mining in the asteroid belts: "now we can give more sense to asteroid belts in systems - resource mining! Damn we're building elite dangerous in pixel art, and if we do it great, I really like it, but it differs and it could be even more beautiful". Common science fiction mechanics, with our own names, shapes and pictures.

2026-12-25: steering decided by the owner: W forward along the nose, S brakes and backs, A and D turn; a click still flies there. The way with the nose following the pointer is dropped.

2026-12-25: the owner accepts the card and rare worlds update (LB-147, LB-144 B1) with its one speed window over the gate (seed 1, t 3600, x1.127) and the end of the running universe: "put it in, no worry". They ask how the cards and the ship game live side by side: "Should we separate it on some two modes - Story and Explore? But still to keep it linked enough to not write two different games at the same time."

Proposed, not yet decided: one universe and one set of rules with two ways in. Story is the pilot: one place, one clock, only what was found, no cards or lists. Explore is today's game from above, everything visible, its interface kept but not grown. Everything new is built into the world itself, so both have it. A finished story opens in Explore, to see what one caused; a running one does not, since it would give the finds away.

2026-12-25, the owner decided and added:
- Two modes, Story and Explore, chosen in "a more detailed menu in beginning with big choice selection cards". "Don't do too much prototypes": the flying toy is finished as one piece, then the work goes on in the real game.
- The black hole: "freaking awesome". It should come with "some potential detailed damage for our ship": damage per part, seen on the ship and felt in the flight.
- Abandoned stations and satellites: "take some info from there, like cartography and just resources", walk on them in zero gravity "and be able to fly away if you jump too much", with a drone that drags one back. The owner knows it is much work; it comes after the ship works in the real universe.
- "Some story tab, like in civilization VI, where we see that we did smth in that age, and it brings us some points."

2026-12-25, the owner on the ages and the stations:
- "I think next universe it should be really few hours long journey, we should use them for something more sooner": the points of an age are used within the journey, not saved for the next universe. Proposed: at the turn of an age one takes one of three things for the ship or oneself, offered by what one did.
- Moving on stations, satellites and small bodies is "not like 8 directional movement, rather just left-right movement and jump": a side view.
- Both waiting updates (card and rare worlds, then the cities) may go in, with the old files they replace deleted: "of course".

2026-12-25, after flying with damage: "good enough", but taking and putting down things "can be something more manual than just standing around and wait, can be with mouse or button click"; "would be cool to scan environment and see such details on some items or ores in some short hologram". Story comes first from here on: LB-153. Parked, finished or nearly: stations round home worlds (LB-149, reviewed once), faster than light and the ladder (LB-150, in review), lives with causes (LB-149).
