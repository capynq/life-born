# Two simpler layouts: A "Tidy" and B "Bolder"
Sheets, today | A | B: `sheet-1-civ.png`, `sheet-2-world.png`, `sheet-3-settings.png`, `sheet-4-watch.png`. Full frames: `A1..A7`, `B1..B7`.
The pictures are static HTML over real game shots; nothing is built.

## A: same windows, same places, less in each
- Card, civilisation: 545 px tall (today 670). World: 559 (today 764). Rail: 17 peoples in view (today 11). Settings: 541, no scroll (today 1,152 of rows, scrolled).
- Moved: "up to the star" is an arrow in the heading; [?] sits on the corner of every window; moon buttons sit in the globe's frame; the view picker carries its own counts.
- To tooltips: probe count (B keeps it), catalogue number, meter end words, "Their capital star", age of the people, "Minds have risen", planet letters, settings help texts, older turns (after the newest two; also in the log).
- Removed as repeats: stage words on each rail row, the "x lost / hollow = rogue" line, neighbours as three text rows (now shields you click), planet and selection lines in the HUD.
- Rail row: shield, name, share bar, trouble badge, stars, eye. Rung, countries and cities go to the row's tooltip.
- Watch strip: one line of stages; people's marks above it, world marks below; marks that only repeat a stage are gone; Stop is the close cross.

## B: one low card on the bar, a rail of flags
- One place, 836 x 164, for a people, a world, watching, a question and (206 tall) settings. The right side is empty.
- One row replaces the up button, tabs, planet strip and moon buttons: star, worlds, the people's shield beside their world, moons.
- Rail 116 wide: shield, badge, stars. Hover or selection slides out name, stage, countries, cities and the eye.
- Watching turns the card into the life line; crown and hourglass switch between the people and their time.
- Free view at 1440x900: about 1300 x 650 (today and A about 816 x 800), some 30% more area, but 150 px less height.

## Where every control went (A / B)
Rename: pencil / pencil. Save: star / star. Follow: button / pin. Watch: button and eye / button and flyout eye. Up: arrow / star button.
Tabs: words / shield and worlds in the row. Clouds: cloud button, both, in close-up only. Map colours: glass button in the rail, both. More, Close, [?]: both.
The HUD's "Civilisations 25" (click or J visits a people): the count in the rail's head takes its click, both; J stays.

## Worst cases
- 1280x800: both fit. A leaves about 660 px between rail and card; B's rail shows 15 flags and scrolls.
- 8 planets, 2 moons (A6, B6): A wraps to a second row (card still 455 px in close-up); B keeps one row with 160 px spare.
- Long names: A cuts "Wandering Gardeners" and "Wandering Blue Haven" with "..." and the tooltip has them whole; B shows both whole.
- War with a question (A5, B5): A stacks question, strip and card, and covers the lower half of a system; B puts it all in the card, the life line returns after the answer.
- Ended people (A7, B7): grey portrait and shield, three lines, two dates; no meters, no Watch.
- UI scale 1.5: B's card is 1,254 px wide: fits 1440, not 1280, where it must drop a column. Not drawn.

## Cost
- A, page only: `src/ui` infoCard, infoCardDom, cardFrame, cardTabs, cardMore, civTab, worldTab, worldBar, planetStrip, moonStrip, handBar, civRail, hud, settingsPanel, settingsControls, watchStrip, askPanel, style.css; `src/app/watchStripView.ts`; guide pictures and text pins.
- B, all of that plus: a view centre that knows the covered edge (`viewFit.ts` has none today: camera fit, follow, picking, close-up, city view), the watch strip and question merged into the card, places of look-back, toasts and tags, `artProbe`, `trace`, guide scenes.
- New small icons for both: up, pin, more, stained glass, export, open, bin, hide, clouds, switch, four haze swatches (drawn in `art.ts`, 10 x 10, palette tones).
- Panels here are 0.94 opaque (today 0.88) and people's names are lightened for contrast.

## Risks
- Decision to reopen: B drops the words "World | Civilisation" as tabs, against the recorded "one card with tabs"; the world and the shield side by side in the row do that job. A keeps the tabs.
- Not drawn, both: cards of a galaxy, a plain star, a black hole or neutron star, a moon, a gas cloud. A only re-spaces them; B needs a low layout for each, which adds to its cost.
- A: more is learnt by hovering; the card still covers the right side.
- B: a globe or a system gets 20% less height, and without the new view centre its foot is hidden by the card. Names of peoples are one hover away.

## Staged, so do not read as captured
- B backdrops are moved up by hand to where the new view centre would put them. B1 and B2 show the same moment, re-framed.
- A5/B5: real save; "At war" and the open question are set by hand with the game's own texts. A6/B6: eight real globes gathered from several systems, invented long names.
- A7/B7: real epitaph of the Gapali with the game's own grey portrait; the worlds in the row are from their system. The map behind is the overview, not Kedor: no save shows an ended people on a bare world today.
- Map tags seen faintly through some panels are part of the backdrop; the game moves tags aside.

## Recommendation
**B**, because everything about a people is seen at one glance beside their stars, instead of in a column that hides them.
Safe order: build A's shared parts first (settings, icons, one-line meters, shields for neighbours); they carry over to B, and the view centre is tried before the card moves.
