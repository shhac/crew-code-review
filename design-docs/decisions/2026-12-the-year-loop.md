# One year that changes a little every day, instead of twelve monthly sets

**Date**: 2026-12-22
**Status**: built, all of it. Winter came first; March to November moved over
the same day.
**Builds on**: [2026-10-seasonal-theme-calendar.md](2026-10-seasonal-theme-calendar.md),
whose rules for animals, geometry, reduced motion and art still hold except
where this says otherwise.

## The problem

Each month had one set, which looked the same from its first day to its last
and was swapped whole at midnight. People open the page for a minute or two,
to look at the queue or add a PR, many times a month. They saw the same scene
every time, and mostly saw it doing nothing: the robins first moved after
nine seconds, and January's foxes could sleep through a whole visit.

## What was decided

1. **The scene is a function of the day.** Snow depth, frost, flowers, the
   sky, the animals and the accent colour each run on their own dates, so
   they overlap and no two change together. Change happens between visits;
   nothing on the page visibly turns from one season to the next.
2. **It is a loop.** 31 December runs into 1 January, and whatever ends in
   November is what December starts from.
3. **The page is the landscape.** No painted backdrop. Everything touches an
   edge of the page's own: a card's top, side or underside, the heading's
   rule, the rail's foot. Only the sky, in the rail, floats.
   **It is any page.** A page marks its boxes with `data-ledge` (`card`,
   `top` or `rule`) and that is all a theme is told. Corner radii, lengths
   and whatever is under the shelf are measured, and followed as they change:
   no theme names a page's class or control, and none styles the page.
   **One thing reads as one thing.** Where two pieces of the same stuff meet,
   the join does not show: snow follows a card's corner round, is banked
   against the drift and shows through its thinning tail; the bank and the
   drift on it lap a few pixels over the card's corner and end in their own
   uneven edge, never cut along the card's; the sky runs
   behind the card at its foot; light fades out rather than ending in an edge.
4. **Each installation is its own place.** A seed made once and kept in the
   state dir decides where the drifts lie, which landmark the page has and
   which stars are up. Everyone who opens one dashboard sees the same place;
   another machine's is different. It is random, not made from the hostname,
   so it says nothing about the machine.
5. **It plays.** A cursor brushes snow off, snaps icicles, lights the tree and
   makes a fox duck. Hover only: clicks always go to the page. It leaves the
   cursor alone while someone is typing.
6. **It knows nothing about pull requests.** The page can say "point of
   interest here" (`lib/theme/interest.ts`), giving a place and nothing else.
   What the animals make of it is theirs.
7. **The page comes first.** A scene is fetched after the page's own config,
   draws at most 60 times a second, and never covers text, a control or a
   chart.

8. **It has days and nights of its own.** Forty-three minutes to one, so
   people who look in for a minute at a time meet mornings, evenings and
   nights by turns. See [Day and night](#day-and-night).

## Checking a new piece

1. Look at both ends of it, and where it meets its neighbour, at three times
   size. Nothing that carries on in life may stop at a line.
2. Try it on square corners and on very round ones, on a list of one row and
   of many, and on a page it has not seen (`e2e/year.spec.ts` has one).
3. Look at it brushed, snapped and shaken: what is left must still join up.
4. Watch the longest frame, not only the average.
5. Look at it at noon, at dusk and at midnight (`?theme-time=`).

## The year

Dates are when a thing is at its fullest unless a range is given. The calendar
in `lib/theme/year/calendar.ts` has the exact ones.

| When | Sky (rail) | Ledges | Rail foot | Animals | Accent |
|---|---|---|---|---|---|
| **1 to 26 Dec** | the shortest days, moon, light snowfall | snow, deeper each day; icicles | decorated tree, presents arriving one by one | robins | candle gold |
| **27 Dec to 1 Jan** | clear night; distant fireworks on the 31st and 1st | deepest snow | tree, opened presents | robins | gold, cooling |
| **2 to 6 Jan** | first faint aurora | snow thins, frost forms | tree, no presents | robins, and the first fox | gold to teal |
| **7 to 31 Jan** | full aurora | frost, long icicles, thin snow | bare frosted birch, thermos and cocoa | foxes | aurora teal |
| **1 to 7 Feb** | stars thinning | thaw: dripping icicles, first snowdrops | birch in bud, pot of snowdrops | robins back, the last fox | teal to rose |
| **8 to 14 Feb** | rose at the horizon | snowdrops, rose petals | birch in bud, chocolates and a rose | cupids | rose |
| **15 to 28 Feb** | first cloud, days drawing out | snowdrops, then crocuses, then grass | birch in catkin, daffodils in bud | robins and the first hare, then hares | rose to russet |
| **March** | bright, fast cloud | grass thickens, daffodils open, last crocuses | birch in first leaf, daffodils | hares boxing | russet |
| **April** | showers | grass, primroses, eggs over the Easter weekend itself | birch in leaf, basket | hares, then rabbits | lilac |
| **May** | clearing, little cloud | moss, bluebells | birch in full leaf, bluebells | bees | violet |
| **June** | the longest days | bunting, daisies; fireflies in the rail | sponge, coconut shy | bees, then wasps | raspberry |
| **1 to 14 Jul** | high summer | court lines, daisies | strawberries, racquet | pigeons and the hawk | optic yellow |
| **15 Jul to 31 Aug** | shooting stars in mid August | sand drifts and shells | bucket and spade, a 99 | gulls | sea blue |
| **September** | low harvest moon | straw, grain, blackberries | scarecrow, birch turning yellow | crows | blackberry |
| **1 to 24 Oct** | mist | fallen birch leaves the cursor kicks about, toadstools | the scarecrow gives way to pumpkins | crows, then the first spiders | amber |
| **25 to 31 Oct** | bats by night | leaves, webs, candle stubs | lit pumpkins | spiders | pumpkin |
| **1 to 8 Nov** | fireworks | embers cooling to ash | bonfire, toffee apples | hedgehogs | sparkler gold |
| **9 to 30 Nov** | first frosts, early stars | last leaves, first rime at the ends of the ledges | birch bare, woodpile | hedgehogs turning in, first robin by the 25th | gold to candle gold |

**The birch is the thread.** One tree stands at the rail's foot all year:
frosted, bare, budding, in catkin, in leaf, yellow, bare. December's decorated tree
stands where it does.

**So is the landmark.** A mossy bank lies over one card's corner all year, with
a burrow in it, a pine, or a stick with a scarf that is a snowman every winter.
Snow drifts over it from December and melts off it in patches in February. A
fox looks out of the burrow while there is snow, and a mouse when there is not.

**Handovers between animals** always overlap by about a week, as one guest on
a ledge of its own: the first fox while the robins are still here, the last
fox when they come back, the first hare. A guest may be alone (the calendar's
"at least two" is about a month's own animals).

**Not in the year**: poppies, which are not decoration.

## Day and night

The rail's sky goes from day to night and back on a clock of its own
(`lib/theme/year/daylight.ts`, pure; `clock.ts` is what ticks).

- **43 minutes, not 40.** The time is taken from the clock, so everyone looking
  at one moment sees the same hour. A round 40 would show whoever always looks
  in on the hour only three moments of the day, over and over; 43 shares
  nothing with 60, so they get all of it.
- **The day of the year sets how long the light lasts**: 8 of the 24 hours in
  late December, 16 and a half in June. Winter's best things are the night's
  (the northern lights, the New Year's fireworks), and it has most of them.
- **By day** there is a sun, far-off birds and lit clouds. **By night** the
  stars and constellation, the moon, the northern lights, fireworks,
  fireflies, meteors and bats. Weather keeps no hours. Whatever is not out is
  not drawn at all.
- **It stays a dark page.** The day sky is a dim blue with some of the season
  in it, and nothing outside the rail changes but a faint warm glow beside it
  as the sun goes up or down.
- **Nothing is laid out again for it.** The hour moves on every four seconds,
  about a pixel of the sun's way, and only the sky, the light on the tree and
  that glow are drawn from it. A still scene (reduced motion) keeps the hour it
  was opened at.
- The animals do not know what time it is. A visit lasts a minute or two, and
  finding them all asleep would be a poor one.

## How the loop is built

- The daemon owns the calendar. `/api/config` carries `theme` (as before),
  `theme_day` (`12-22`, only under `auto`) and `theme_seed`.
- The twelve sets' names are still ones a config may hold. Each now pins the
  scene to a day it is at its fullest (`PINS` in `lib/theme/theme.ts`).
- `lib/theme/year/calendar.ts` turns a day into the scene's numbers, each
  its own track of dates and values. Moving a date is an edit there.
- Preview any day with `?theme-day=02-03`, any hour with `?theme-time=18:30`,
  any place with `?theme-seed=7`, and scrub or play the whole year with `?theme-tour`.
- What the monthly sets drew are now parts (`lib/theme/year/parts.ts`), each
  with how much of it there is and which of its animals are about. A part is
  fetched only on a day that has it.
- Easter is worked out for the year it is: the rabbits, the basket and the eggs
  move with it.
- Scenery on a ledge (the bank) is in the way of whoever walks there but not of
  whoever flies over it (`scenery` on an obstacle, in `floors.ts`).
- Animals only breathing and looking about are drawn every other frame; a
  moving one, or a cursor near, has every frame (`restOf` in `layout.ts`).

## Alternatives considered

- **Cross-fading whole monthly sets.** Less work, but two half-strength
  scenes for a week, twice, and still nothing new on the other days.
- **A painted landscape behind the page.** Tried as a mock. It competed with
  the cards, and the page's own edges already give things places to be.
- **A scene at the foot of the content.** It repeated the rail's, two trees
  on one page.
- **Seeding from the hostname.** Free, but it would publish something derived
  from the machine's name to anyone who can open the page.
