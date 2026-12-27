---
id: LB-175
title: Story: the hero first, with tools, weapons and trouble worth them
kind: task
status: doing
priority: P0
size: L
area: [ui]
depends: [LB-169]
owner: claude
created: 2026-12-26
done:
---
## Why

The owner (2026-12-26): "We should accent on gameplay now. It should be unique for each play. Engageable, entertaining, and not so boring. There should be some activities in it. First of all we should better concentrate on the main hero itself: its abilities, its tools, weapons. For story mode, we should less treat it as a relaxed game, but more like a sandbox game."

This takes the place of the line in `docs/design/2026-12-25-story-gear.md` that Story is a game to rest in and has no fights. The rest of that design stands, and its core is built (`src/story/force`, `gear`): a tool and a weapon are one thing turned on something else, and whatever is hit answers by itself. He has the torch (heat), the glove (push) and the ball of water; the only danger is the burning rock.

## Steps, each a tool together with what it is for, each playable by itself

- [x] **1. The line** (pull). *In the game at stations, on hulls and on planets (2026-12-27). Not on belt rocks yet; three stages of it are for later.* F shoots it at what is ringed the way he looks: he swings over a cleft or a strait, climbs a cliff, drags a lump or a boat, fetches someone out of the water. Out at a station it saves him when he drifts off. Three stages, each a new thing he can do: pulls small things, carries him, ties two things together.
- [x] **2. Beasts, and the spark rod** (shock, the first real weapon). *In the game (2026-12-27): herds, taming, riding, the rod, and hunters that come with the dark; the torch held up keeps them off.* Herds that graze, flee and follow; hunters that stalk him and the village at dusk. Heat scares, a push throws back, a spark stuns, food tames: one that is tamed carries him. A beast hurt is seen to be hurt; one killed is gone, and a village that lived by the herd minds.
- [ ] **3. He can be hurt and gets better.** *The first half is in the game (2026-12-27): marks, mending, falling and waking. The pieces of the suit are left.* What hits him is seen on the suit (cracked glass, a torn sleeve, a limp), mended by himself, a villager or his ship. Falling is no end: he wakes at the nearest fire or aboard, and what he bore lies where he fell. Pieces of the suit found or made change what he can do: boots, glass, back.
- [ ] **4. Old guards** in dead stations (with the weight and faults of LB-171): outwit, stun, or wake to his side.
- [ ] **5. No two plays alike.** The seed deals which pieces lie where, who makes them, which beasts and dangers a world has and what a people wants of him: a hunt, a rescue, a feud, a thing lost. A people's gear looks and works its own way. Two plays side by side differ in the first ten minutes.
- [ ] **6. Raiders and the ship's own weapons**: harpoon, bow wave, arc. In low flight and at stations first.

## The line is a main idea

The owner, the same day: "We should do it like one of the main concept... give a bit physics there, to fly around some things with real risk to fly away, and to do many such things on the surface, of course, to do some space raids, some enemies, some a bit horror style, walking on abandoned stations... maybe we can grab something with it. Of course, we should do some cooldown for it."

- Real motion: a taut rope swings him round what it holds, letting go sends him straight on. A bad release really carries him off.
- A cooldown that is seen as the reel winding in, longer after a miss.
- It grabs: loose things, scrap, later beasts, guards and enemies.
- Every later step gives it something new to do: a beast is roped and ridden, a guard pulled off its feet, a raider's hull boarded.
- **Raids** (step 6): a raider's ship or an enemy post is boarded by the line, something is taken, and one gets away.
- **Dead stations a bit like horror** (step 4 with LB-171): his lamp in the dark, something that moves where the light is not, sounds told by pictures (a shaken pipe, dust), air that runs low, a guard one hears before one sees it. Tension, no gore.

## Rules

- Keys as in LB-169: F uses what is in hand on the thing ringed the way he looks, or by the mouse once it is moved; 1 to 4 choose. New deeds take their place on the road of tips (LB-172).
- Nothing is a menu or a number: gear is seen on him, hurt is seen on the thing.
- Always something to do within sight of where he stands, and nothing he must do.
- After steps 1 and 2 a stranger plays for a while (Haiku, least context) and says where it was dull.
