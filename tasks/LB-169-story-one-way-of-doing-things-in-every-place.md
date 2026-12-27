---
id: LB-169
title: Story: one way of doing things in every place
kind: task
status: doing
priority: P0
size: L
area: [ui]
depends: []
owner: claude
created: 2026-12-26
done:
---
## Why

The owner, playing (2026-12-26): "places like bring zoom logic to the docking... it looks kind of not intuitive on how we can go by this station. So we need to use some shared approaches to make user familiar with how and what he can do here"; "how to guide users from the planet, from space, from everything. So it should all be like one styled, and it shouldn't be different depending on where the player located on."

Today the same key means other things in other places: W flies in space, goes to space from the ground, casts off from a station; S brakes, climbs out, steps onto a hull.

The owner, playing again (2026-12-26): "there are a lot of conflicting tips... we can do one thing with two ways and we display it one after another and not together... display this kind of tips together or make a single way of doing it. I prefer to put it on keyboard instead"; the glove's pick was done once by mistake, and "when I tried to press E button, I did some other things which I didn't mean to do"; "we should disable mouse click navigation and doing something with mouse by default and make it a toggle in settings and concentrate on some single way of playing".

Why E surprises today (`src/story/hands/press/empty.ts`): one key takes, scoops, welds, uses the glove and walks home, a short press and a long one mean different things on the same thing, and with nothing near it still does something.

## The one way

| Key | The same in every place |
|---|---|
| WASD | moves him or her, never leaves the place. Aboard on the ground it lifts her low. Held at a station: refused, the leave sign pulses. W still climbs a ladder or mast |
| E | his hands: does the one ringed thing (nearest ahead of him or her): take, put down, talk, give, land, dock, step in and out of her. With nothing ringed it does nothing |
| F | the tool he holds (glove, torch and what comes), pressed or held; 1-4 choose it, and its picture stands beside the key. Never on E |
| Space | hop: leap, set down when low, drift in space, charge on the map. Aboard: a held ring lies him down |
| asleep | A/D set the pace, years shown; Space or E wakes |
| Q, held | looks, reads: what is before him or her |
| Shift | haste in space; elsewhere a held ring leaves, begun by a fresh press |
| wheel, or - and = | him, her or station, world, system; on the ground it stops at the world |
| M, Escape, I | map; back one view, never leaves her; the ship |
| the mouse, moved | aims: F and Q go for what it points at, near enough to it; still for 5 s, the way he looks leads again. A way key pressed while F is held takes over |

The mouse: aims always (2026-12-27); off by default for going; the wheel and the drawn buttons always work. **The work of his hands is the left button's, in every place**: it takes what lies under the pointer, sets it where it is let go, throws it, and welds while it is held; it never walks him. E and F do the same for one who plays by keys, and the sign shows one way: the mouse, or the key after two deeds by keys with no mouse between them. "Mouse control" in the settings turns on the rest: click goes and does, held goes on with it, right button looks.

## Done when

- [x] A list of what every key and click does in every place today, and each that differs from the table brought in line; one table in the code which every place reads.
- [x] The whole Story can be played on the keyboard alone, with only one way shown for each deed; the mouse is a setting, off at first.
- [x] E does only what is ringed, F only the tool he holds; no key has one meaning when pressed and another when held on the same thing.
- [x] The first time he gets a tool, the small film shows F and what it does.
- [x] What can be done is always shown alike: the same ring round the thing, the same small film beside it, the same line of keys, at the same distance and with the same sizes.
- [x] The wheel works at a station and a yard as on the ground: out to see all of it and the world behind it, in to the pilot; nothing jumps, and going out does not cast her off.
- [x] A station is come to like a world: seen, ringed when it can be reached, E brings her in, E lets him out, the way back and off is the same as from the ground.
- [ ] Goes with LB-166 (low flight) and LB-168 (the station's film): they are built to this table.
- [ ] A fresh cheap stranger plays from the start and gets on a world, off it, onto a station and off it unaided.

## Notes

Pictures and keys, two or three words at most. The table above was looked at independently on 2026-12-26 and mended.

Order: station and rock clicks and the wheel there (with LB-168); the sleep (LB-167, LB-170); one file of keys, which the hints are tested against, with no change of behaviour; the ring and the mark to leave by, S no longer leaves; then LB-166.

Known and small, to mend with the next change there: opening the map in the half second of stepping out still lets him out behind it (`station/post.ts`); at a yard nothing is ringed for a few seconds after he steps out, though E at the hatch boards (`station/hullCues.ts`).
- 2026-12-27, the owner: "when I going around the ship and just pressing E ... it constantly makes hero going to ship". `E` boards only within `BOARDS` (18 cells) of the foot of her ladder; it was 90 from her middle, on any side. Walking into her hull boards as before.
- 2026-12-27, the owner: the hook and the scanner depend "on hero direction, while it would be more useful to be able to aim on item we want to scan or grab with mouse instead"; and putting parts on the ship "works through keyboard buttons, but I think mouse approach was better". First the aiming (`src/story/flight/point/`), then the work on the ship by hand.
