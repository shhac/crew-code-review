# Easter egg hunt (2026-10-10)

> Since 2026-12-22 Easter is part of one scene for the whole year
> ([the year loop](../decisions/2026-12-the-year-loop.md)): its own shelf file is
> gone, and what it drew lives on in `easter/EasterLayer.svelte`.

**Pins**: written against `ea7e9d5`. Code-internal.

April's theme, from `decisions/2026-10-seasonal-theme-calendar.md`. The
config value is `easter`; `auto` turns it on from 1 to 30 April in the
daemon's local time. Easter itself moves and can fall in late March; the
month-keyed calendar cannot follow it, and an April-long hunt works whatever
the date (the calendar's own reasoning). This note settles the month's open
questions before code, as the calendar's checklist asks, and follows every
rule the fox and the hedgehog set (the calendar's "Animals" section and
`.ai-cache/brief-seasonal-month.md`).

## What it shows

- **Rail shelf** (`EasterShelf.svelte`): a wicker basket of painted eggs with
  three chicks, one peeking out of the basket and one beside a hatched shell,
  on a strip of spring grass drawn in code. Hidden on cramped rails like the
  other shelves.
- **Eggs** (`eggs.ts`, `hunt.ts`): painted eggs tucked into the ends of the
  page's ledges, only their tops peeping over the edge. Passing the cursor
  close to one makes it pop up and stand on the ledge: found. A small counter
  by the brand, found/total, keeps score for the session.
- **Rabbits** (`rabbit.ts`, drawn by `rabbit-rig.ts`, grouped in
  `rabbits.ts`): two, or three where the page has room, European wild
  rabbits sitting on the ledges, twitching their noses, grooming, and hopping
  along. Now and then one nudges a new egg into a ledge's end and hops away
  from it. A cursor coming near makes one sit up on alert; a cursor that
  lingers makes it thump and bolt for cover, its white scut showing, and it
  turns up later on another ledge.

## Research

### The European rabbit, and how it differs from March's hare

*Oryctolagus cuniculus* is about 40cm long and 1.2 to 2kg, much smaller than
the brown hare (up to 70cm, 2 to 5kg). It is rounder, an egg-shaped body on
proportionately shorter legs; its ears are 6.5 to 8cm from the back of the
skull, about as long as its head, with **no black tips** (a hare's are about
10cm, tipped black); its eye is dark (a hare's is amber). Its fur is
grey-brown agouti with a rusty nape, a pale belly and chest, and buff, fully
furred feet. The tail is short, dark on top and **white underneath**; the
white "scut" is flashed when it runs for cover (tail flagging). The hind
limbs are much longer and stronger than the forelimbs, the hind foot 8 to
10cm long. Rabbits live in groups and dig burrows, never straying far from
them; hares are mostly solitary and live above ground in a form.

March's hares are built in parallel by another agent; the two are kept
apart on purpose:

| | Rabbit (April) | Hare (March) |
| --- | --- | --- |
| Build | small, round, short legs | larger, lanky, long legs |
| Ears | short, no black tips, beige inside | long, black tipped |
| Tail | white scut, flashed when fleeing | black topped |
| Colour | grey-brown, rusty nape, dark eye | golden brown, amber eye |
| Moves | slow hops along a ledge, pausing; dashes for cover | bounding leaps, ledge to ledge |
| Leaves a ledge | at its end, into cover, as into a burrow | by leaping across |
| Does | sits, twitches its nose, grooms, thumps | boxes, freezes, bolts |

### Anatomy, joint by joint

The names the rig and the lab's joints view use:

- **Hind leg**: the **hip** high in the rump, inside the round haunch; the
  thigh runs down and forward to the **stifle** (the true knee) at the
  belly; the shank runs back down to the **hock** (the ankle, the tarsus);
  from there the **long hind foot** (metatarsus and four toes, no dewclaw)
  runs forward. Rabbits have a plantigrade foot but move digitigrade (Hall
  et al. 2022): sitting or standing, the whole foot from hock to toes lies
  flat on the ground; pushing off, the hock lifts and the foot rolls up onto
  its toes (peak plantarflexion at toe-off).
- **Foreleg**: short and slim. The **shoulder** in the chest, the **elbow**
  at the chest's foot, the forearm near straight down to the **wrist** (the
  carpus), and a small rounded **forepaw**.
- **Sitting**: the body a rounded hump on its haunches, the hind legs folded
  tight under it (stifle forward under the belly, hock at the back on the
  ground), both hind feet flat beside the body, forepaws straight down just
  ahead of the hind toes, ears up or tilted back.

### The skeleton, and where the rig puts each joint (2026-10-23)

The first legs put the joints in the wrong places: at rest the hock stood
2 to 2.6 units ahead of the hip, under the belly, with the long foot running
on to the forepaws, and the forepaws 2.5 units behind the shoulders, the
forearms raked back and stretched 45% past their length to reach them. The
cause was the gait's rest, not the drawing: between hops (`REST`) the hind
feet have just landed, at the front of their stride, and the forefeet are
about to lift, at its back, and each leg's `reach` (where its stride is
centred under its hip) did not allow for that, so every still pose, which
stands on those same feet, bunched all four under the middle. Two mounted
skeletons, measured from their photographs (side view, the scale bars
giving centimetres), and March's hare, whose legs were already placed
right, set where they go:

| Joint | Sitting skeleton (SU.CPZ.Mm.240) | Standing skeleton (MAV-USP) | The rig, at rest |
| --- | --- | --- | --- |
| Hip (acetabulum) | 1.5cm in from the rump, 27% of the sitting height up | 2cm in from the rump, 68% of the rump's height up | in the haunch, 15% of the body's length in from the rump, 60% up (unchanged) |
| Stifle | 8.5cm ahead of the hip, about level with it | 8.3cm ahead, the femur near level, at the belly | 2.5 to 2.9 units ahead of the hip, at the haunch's lower front |
| Hock (calcaneus) | on the ground under the hip, a little behind | on the ground under the hip | under the hip: 0.1 ahead between hops, 0.5 behind sitting (was 2 to 2.6 ahead) |
| Hind foot | flat forward from the hock, 10cm | flat forward, 9.3cm | flat forward, its toes behind the forepaws (was reaching them) |
| Shoulder | low at the front of the chest, 75% of its depth down | 86% of the chest's depth down, a third of the way back from the nose | 72% down the chest, 35% of the length back from the nose (was 0.6 higher and 0.6 to 0.3 further back) |
| Elbow | 4.2cm behind the shoulder, 5cm below | 4.6cm behind, 3.9cm below | 1.8 to 2.4 units behind the shoulder |
| Wrist (carpus) | 2.9cm behind the shoulder; the forearm leaning forward about 10 degrees | 2cm behind; leaning forward about 20 degrees | 1.2 to 1.7 units behind the shoulder, the forearm upright (was 2.65 behind, raked back) |
| Metacarpus (wrist to forepaw) | | down and forward from the wrist, about 37 degrees off upright, the toes flat forward on the ground | 35 degrees forward of upright, the wrist behind the toes (was 11 to 21 degrees back: see below) |

At the rig's scale a centimetre of rabbit is about 0.38 drawing units (its
3.3-unit thigh is an 8.7cm femur). The bones' proportions are the measured
ones: femur 82 to 87mm and tibia 91mm, about 1:1.1 (Ajayi et al. 2012;
Selcuk 2023), so the shank is 3.6 units (was 3.4); humerus 67.5mm and radius
66mm, about 1:1 (Selcuk 2023; Özkadif et al. 2015), so the upper arm and
forearm are 2.6 each (were 2 and 2.4: the forearm was longer than the upper
arm, and both too short for a sitting rabbit's chest, which is why it
stretched). Every limb now hinges on its own side of the line from its root
(`bendFrame: 'limb'`, as the hare's), so a foreleg bends its wrist rather
than stretch a bone, and a test holds every bone at its length through
every pose. The reaches are set for where the feet stand at rest: the hind
legs' -3.1 (was -0.6) puts the hock under the hip; the forelegs' 1 (was 0.3),
with the shoulder moved to the front of the chest, puts the forepaws under
it. The forepaws stay a little further back than the skeletons' because
the same reach also centres their stride: further forward and a forefoot
could not reach where it lands. With the hind stride now sweeping back from
under the hip, the hind legs trail 1.4 units further out behind after
pushing off (was 2.6), which keeps the hop inside its footprint.

The forepaw's own bone, the metacarpus (0.8 units from the wrist to where
the toes' picture starts), sloped down and BACK at first, 11 to 21 degrees
behind upright sitting and up to 30 thumping, so the wrist stood ahead of
the forepaw and the toes then ran forward again: a zigzag that read as two
wrists. The leg asked for a forward lean (6 degrees) but `rig/gait.ts` kept
the bone on the elbow's side of the line from the shoulder to the paw, the
side a hind leg's hock is right to take and a foreleg's wrist is not, so
with the paw behind the shoulder the lean was pressed back along that line.
A planted foot's bone now lies behind its toes on any leg; a paw off the
ground still folds to the elbow's side, moving over as it lifts. In the
standing skeleton (MAV-USP, measured on its photograph) the near forefoot's
metacarpals slope down and forward about 37 degrees from the carpus, with
the forearm close to upright and the toes flat forward on the board, so the
foreleg leans 35 degrees, and its reach is 1.8 (was 1), which keeps the
forearm upright over it (0 to 4 degrees forward sitting) rather than raked
back. Through a hop's stance the bone leans 30 to 55 degrees, lower as the
forefoot trails behind. Its fold is 89 (was 60), so a paw folded in its
swing, held to the chest alert or washing the face, sits at the angle it
did (54 degrees back of upright), its picture turned a little further
toes down. A rig test holds every planted forepaw's wrist behind its toes.
The hind foot is two bones (2026-10-28): the long foot (the metatarsus)
from the hock to the ball of the foot, 2.07 units sloping down 19 degrees,
and the toes (the phalanges) on from the ball, 2.01 units to their tips,
which stay where the one-piece foot put them. Sitting and standing both lie
flat. Pushing off, the heel peels up about the ball and the toes stay flat
on the ledge, the hock behind and above them (rabbits move digitigrade, on
the toes, for all that they sit plantigrade: Hall et al. 2022); before, the
foot was one picture and peeled about the toes' tips, so the toes tipped
up off the ledge with it and it pushed off a board stood on its end. Off
the ground the toes curl 15 degrees toward the sole (`digits`), as a
relaxed paw's do, easing back flat as the foot lands.

### The hop

Rabbits are saltatorial: they move by hopping, not by walking or trotting,
and their slow gait and their fast one are both forms of the **half-bound**.
The forefeet land one after the other (a forelimb lead), the hind feet land
almost together; a hindlimb push sends the body through a flight phase, and
the hind feet swing forward under the arched back to land beside or ahead of
where the forefeet were (Bertram and Gutmann 2008, who contrast the
jackrabbit's slow hindlimb-initiated half-bound with the domestic rabbit's
forelimb-initiated one; WikiVet's gait page describes the half-bound as a
hindlimb spring and landing on one forefoot before the other, as in rabbits
and hares). Foraging, a rabbit moves in single hops with pauses between
them, stopping to look and sniff.

One hop, as the rig draws it (`rabbit-rig.ts`'s `HOP`), is one cycle of
the shared gait (`rig/gait.ts`): its landings given to March's `beatsFor`
(the hind pair together at the start of the cycle, the near forefoot at
0.6, the far at 0.66), each foot down for 45% of the cycle, so:

| Part of the cycle | Feet | Body |
| --- | --- | --- |
| 0 to 0.05 | all four down: where each hop starts and ends, and where it rests between hops | gathered, as it sits |
| to 0.45, the push | the forefeet lift; the hind feet stay planted while the body passes over them, heels peeling up onto the toes | rises, nose up |
| 0.45 to 0.6, the flight | all off the ground, the hind legs trailing out behind then folding forward | carried up by `flightLift`, levelling, ears back, scut up |
| 0.6 to 1, landing and gathering | the near forefoot lands, then the far; the hind pair swing forward and land together beside them as the next cycle starts | nose down onto the forefeet, then the rump comes down |

Stepping is driven by distance hopped, as every animal's is, so a planted
foot never slides (a rig test holds each planted foot still on the ledge
through a whole hop); the feet are set from where the hips stand at rest,
not where the pitching body carries them, so the body can rock over planted
feet. A rabbit moves a whole hop at a time and pauses between hops (0.1 to
0.35s, none when bolting) at the start of the cycle, all four feet down, so
it never stops in the air. The trailing hind legs, the body's pitch and the
forefeet's extra lift are rabbit-only tuning in `easter/rabbit-rig.ts`; the
shared gait is used as March's agent landed it.

### Behaviour

- **Nose**: a rabbit's nose twitches constantly, faster when alarmed (up to
  about 120 a minute), and stops for a moment when it is suddenly frightened.
  Drawn as small quick snuffles of the head (`rig/life.ts`'s `snuffle`),
  stilled while it is alert.
- **Grooming**: it licks its forepaws and washes them over its face, then the
  ears, sitting up on its haunches; often after eating or waking.
- **Thumping**: a stamp of the hind feet, a warning to the group of danger.
  The others nearby sit up on alert when one thumps.
- **Alert**: sitting up tall on its haunches, ears pricked (the periscope).
- **Fleeing**: a dash back to cover, the white scut flagged.
- **Binky**: a leap straight up with a twist of the body and head, a sign of
  a happy rabbit. Left out: see "Settled questions".

## Settled questions

### Where the counter sits, and how it stays out of the way

"The top bar" is the rail's head, beside the brand: on a phone the rail is
the page's top bar, on a desktop its top. The counter is drawn by the
theme's own overlay (the same fixed, `aria-hidden`, click-through layer as
the rest), not by a slot in `App.svelte`: it is placed against the brand's
measured box (`.rail .brand`), right-aligned to it and centred on it, in the
empty space to the right of the brand's words, and shown only where it fits
there with 8px to spare (on the 236px rail the words end about 50px short of
the rail's edge; the counter is about 34px). So it never covers the brand,
the nav or any control, needs no change to the shared shell, and keeps the
overlay's z-index below dialogs. It is re-placed whenever the scene is
measured (scroll, resize, layout), so on a phone, where the rail scrolls
with the page, it scrolls away with the brand. It shows a small egg and
`found/total`, and gives a little bounce when an egg is found (none under
reduced motion). With no eggs on the page and none found it is not drawn.

### Eggs: how many, where, how they hide, how they are found

- **Tucked into a ledge end**: an egg stands centred 10px in from one end of
  a ledge, in the corner of its card or heading rule. Hidden, it is drawn
  clipped at the ledge's line and sunk so only its top (42%, about 6px of
  its 14) peeps over the edge, as if tucked behind the card's corner. Every
  7 to 13 seconds (seeded) a hidden egg gives a small wobble, so a watchful
  eye can spot one. (First drawn 12px tall peeping 4px, which read as a
  speck of dust on the page.)
- **Only where clear**: an egg needs 16px clear over the 12px around its
  spot (`clearance` with the animals' 6px reach), so a revealed egg never
  stands over text, controls or charts; heading rules qualify only where
  their own text leaves room.
- **How many**: when a ledge is first seen, its id seeds whether it gets an
  egg (two in five) and at which end; a page starts with at most 5 hidden
  eggs, at most one per ledge end. A rabbit may add more, up to 8 hidden on
  the page at once.
- **Found by hover, never by a click**: the overlay never takes pointer
  events, so finding is by the passive cursor (the same mouse or pen hover
  every theme uses): a stroke passing within 26px of an egg's top reveals
  it. It pops up over 0.4s, quick then easing, and stands on the ledge,
  with a brief four-pointed glint, and stays found for the rest of the
  session on that ledge.
- **Rabbits' eggs**: a rabbit leaving an egg first hops to near a free,
  clear ledge end, faces it and nudges with its nose for 0.9s (the "nudge"
  key pose); the egg then appears there, hidden like the rest, and the
  rabbit hops away from it. One in three times a rabbit is ready to move
  on, if a free end is within its clear run and the page has fewer than 8
  hidden.
- **The tally is the session's, never stored**: found counts every egg found
  since the page loaded; total is that plus the eggs still hidden on the page
  now. Leaving a route takes its hidden eggs out of the total (they can no
  longer be found) and keeps the found ones counted; the next route hides
  its own. Nothing is persisted: a reload starts a new hunt. The tally lives
  in the layer's memory only.
- **Drawn under the rabbits**, so a rabbit hopping past an egg is in front.
- **Reduced motion**: the hunt is held as it stands: hidden eggs peep, found
  ones stand, nothing wobbles, and nothing is found (the shared scene cycle
  forgets the cursor under reduced motion, as it does for every theme), so
  the scene stays still with the cursor over it.

### Crossing between ledges: at ledge ends, like the fox

A rabbit leaves a ledge only at one of its ends, hopping out and fading over
the last 14px, then after 1.5 to 3s hops in at the end of another ledge in
view, fading in, to a spot 30px or more inside. It is never drawn crossing
the page. A hop across a gap between two level ledges was weighed and left
out: it needs a flier's airspace contract for the arc, the hares' bounding
leaps between ledges are March's idea, and slipping out of sight at a
ledge's end is what a rabbit does anyway, dashing into cover or a burrow.

### Size and room

The first row of card tops has 22px up to the heading rule, plus the 6px a
creature may reach into a card's or rule's empty edge; the gaps between
deeper cards are less. So everything a rabbit does fits under 27px over its
width, counting that reach, and its footprints (the box each pose stays
inside at every moment, which the rig's tests check over whole cycles,
along with no foot and no picture's box reaching below the ledge, and the
eased change from every pose into every other staying inside the larger of
the two) are set from its drawing, at one page scale (1.4 page pixels per
drawing unit, the eye 2.1px):

| Pose | Footprint | Used for |
| --- | --- | --- |
| sit | 29x25.75 | sitting, the nose twitch, looking about, the still pose |
| alert | 28.5x28 | sitting up on alert, forepaws to its chest |
| groom | 28.5x25.75 | washing its face, forepaws at its muzzle |
| hop | 38x26.5 | every hop: along a ledge, in, out, bolting |
| nudge | 32.5x18.5 | leaving an egg, head down to the ledge |
| thump | 30.5x22.75 | the stamp before it bolts |

Each is what its art's outline reaches at the furthest, plus 0.5px, rounded up to a quarter pixel (2026-10-29; they were 31x26, 31x28, 31x27, 38x27,
40x19 and 31x23 when the checks measured pictures' boxes).

Sitting up on alert is the one pose over 27px: where there is not that much
room it stays in its sit, ears pricked, and nothing else changes. No room
to groom means it does not. The sit's box is wide for its body because the
scut sticks out behind; the boxes are symmetric about where it stands so
they hold whichever way it faces.

### Behaviour, as a state table

A pure ledge walker in ledge-local x, so it rides with its card on scroll.
The cursor is the last mouse or pen hover position, forgotten on pointer
down, leaving the window, blur, a hidden tab and a reduced-motion change.

| Mode | Pose | Ends when | Then |
| --- | --- | --- | --- |
| sit | sit, nose twitching | its restless time comes (3 to 8s); a cursor passing within 90px; a cursor staying within 60px for 1s | restless: groom (one in four, if it fits), else move on; passing: alert; lingering: thump |
| alert | alert | 1.2 to 2s with no cursor near | sit |
| groom | groom | 2.4s | sit |
| hop | hop | it reaches its target, a hop at a time (20px a hop, 0.36s each, 0.1 to 0.35s sitting between) | sit |
| nudge | nudge | 0.9s | an egg left at that end; hop away 40px or more |
| thump | thump | 0.5s (two stamps) | bolt |
| bolt | hop, quick (28px a hop, 0.3s, no pause), ears back, scut up | it reaches its ledge's end | away |
| exit | hop, fading over the last 14px | it reaches its ledge's end | away |
| away | not drawn | 1.5 to 3s | enter at the trip's end if still clear and in view; else placed sitting at a new spot |
| enter | hop, fading in over the first 14px | it reaches its spot | sit |

- **Move on**: out by its ledge's end to another ledge in view (as the fox
  does) one time in three if it can, leave an egg one time in three if it
  can, else hop 40 to 140px along its own clear run, to the side with more
  room.
- **Bolt**: away from the cursor, to the end of its run farther from it if
  that end is its ledge's end and has nobody in the way, out of sight and
  in elsewhere; if not, just as far as it can, then it sits and stays alert.
- **First placement**: sitting on the longest clear runs in view, 16px
  inside them, restless in 2 to 6s.
- **Layout changes**: as the fox's: an `away` rabbit keeps its trip, checked
  when it arrives; any other keeps its ledge and mode while the run under it
  is still clear, pulled back inside it if it shrank; otherwise it is placed
  sitting somewhere new without animation. A ledge scrolled out of view
  keeps its rabbit; only a new spot must be in view.
- **Reduced motion**: every rabbit sitting, still, its nose not twitching,
  no blink; kept where it sat across measurements while its spot stays
  clear.

### Two or three, sharing the page

The calendar's animal rule. Rabbits live in groups, so unlike the foxes they
may share a ledge more closely, but never overlap: 60px centre to centre
(a hop pose and a gap). Three where three such spots exist in view when they
are placed, else two; never more after that. They are stepped in turn
(`group.ts`'s `inTurn`), each seeing the others as they now are; a hop stops
60px short of another rabbit and never passes one, an entry only goes where
the way in keeps that distance. Only one rabbit is up to something big at a
time (a thump, a bolt, a nudge or a trip): the others sit and look about.
One thumping makes the others within 260px sit up on alert for 1.2 to 2s,
as a warren does.

### Binky: left out

A binky is a leap straight up with a twist, by a happy rabbit. Done
properly it needs more height than the 27px a ledge has, and a twist the
side-on parts rig cannot draw; a small one would read as a hop on the spot.
Left out rather than done badly.

## Drawn from parts

As the fox and the hedgehog: one drawing of the rabbit standing on all four
feet (`rabbit-standing.png`) is the anatomy reference; every other picture is
an image edit of it. The parts sheet (`rabbit-parts.png`) splits it into the
tail, the body (legs, head, ears and tail taken off, closed where they were),
the head (no ears, its back edge soft fur with no outline) and the ears; each
is placed where it sat in the reference (`art.py`'s `place`). The ears are a
part of their own so they can stand up, tilt back or lie flat along the neck
in a hop; the tail so it can flag up. The limbs sheet (`rabbit-limbs.png`)
cuts a tapered haunch, a hind leg bar, the long hind foot, a foreleg bar and
a forepaw from its near legs, so their thickness is the drawing's.

- **Hind leg**: three bones as a rabbit's: hip in the haunch to stifle
  (the haunch piece, thick at the hip), stifle to hock (the shank's own
  piece, from its full calf at the knee tapering to the hock, the heel's
  point at its lower corner; until 2026-10-28 the haunch piece squashed),
  and the long hind foot from the hock,
  standing flat as a sole walker's foot (`walksOn: sole`), in two pieces:
  the long foot to the ball (`ball`), as thick and furred as the
  reference's, drawn over the rounded back of its toes, and the toes, which stay flat as the heel peels up about the ball
  pushing off. At rest the hock is under the hip ("The skeleton" above).
- **Foreleg**: shoulder to elbow to wrist, a slim bar, and a short bone on
  to the small forepaw, which folds back as the paw lifts (`walksOn: toes`).
  The shoulder low at the front of the chest, the elbow tucked behind it,
  the forepaw under the chest.
  Sat up on alert the forepaws are held to the chest; grooming, they are at
  the muzzle, stroking up over it as the head bobs down to them.
- **Outlines only on the silhouette**: each piece drawn outlined and again as
  fur alone (`fill_only`), the near legs' fur over the body's edge; the far
  pair a shade darker.
- **Key poses** (`rabbit-pose-*.png`), each an edit of the standing drawing:
  sit, alert, hop gather, hop extend, groom, nudge (an egg) and thump,
  registered as its drawings in the critters lab and laid over each mode to
  tune against.
- **One scale**: every picture exported so its eye is the same size, at 12
  file pixels per drawing unit; `rabbit-rig.ts` sets one page scale for every
  pose.
- **Signs of life**: the eye blinks on a seeded schedule (`rig/life.ts`), the
  nose snuffles while sitting, the head turns a little toward a cursor within
  160px while it sits (eased), the ears drift slowly. Every change of pose
  eases over 0.26s (body, head, ears, tail and lifted paws; a forepaw folds
  as it rises off the ledge and unfolds before it lands), so nothing snaps.
  Reduced motion: sitting, head level, no blink.

## Shared code

Nothing shared is changed. The hop is built on `rig/gait.ts` as it stands
with March's lagomorph additions (`beatsFor`, `flightLift`), `stepping`,
`legsTo` and the sole and toe walkers; rabbit-only tuning is in
`easter/rabbit-rig.ts`. `e2e/content.ts` already checks every `<image>`
inside a located element, which covers the eggs too (they are images, each in
its own element with a `data-id`), so it needs no change. Two things a
later structure pass could share: the rig's legs are drawn as four `legs`
layers (hind and fore each with their own art and thickness), composed by
hand because `legsAround` takes one art for all four legs; and the rabbit's
group plumbing (`rabbits.ts`) repeats the foxes' `regroup` almost line for
line.

## Accent

Spring lilac `#c4a8f2`, an Easter pastel clear of the default lime, the info
blue (`#7fb9ea`), the warning amber and every other month's accent so far.
Only the accent tokens move. A proposal: easy to change in
`styles/themes.css`.

## Art

Generated on 2026-10-10 by the Codex CLI (`gpt-5.6-terra`) through its
built-in `$imagegen` path, each on a flat magenta `#FF00FF` background, with
`design-docs/halloween/pumpkins.png`, `design-docs/bonfire/toffee-apples.png`,
`design-docs/aurora/winter-kit.png`, `fox-standing.png` and
`hedgehog-standing.png` as style references. Every prompt kept pink and
purple out of the art so the magenta key cannot eat it (the rabbit's inner
ears are a warm beige-tan). `export.py` reproduces every shipped file
(`uv run design-docs/easter/export.py`), which prints where each part sat in
the reference and every size below.

The rabbit started as one drawing of it standing on all four feet
(`rabbit-standing.png`); every other rabbit image is an edit of it:
`rabbit-parts.png` (tail, body, head without ears, ears), `rabbit-limbs.png`
(haunch, hind leg bar, long hind foot, foreleg bar, forepaw, cut from its
near legs) and the key poses. The first hop-gather and thump edits came back
as near copies of the standing pose (legs straight, not gathered; feet
flat, not stamping) and were regenerated with sharper prompts. The parts are
placed by matching their thickened black outlines against the reference
(`export.py`'s `inked`), since a small part's shape alone fits anywhere
inside the whole rabbit, and checked by overlay.

`rabbit-limbs-2.png` (2026-10-28, Codex `gpt-6.1-sol`, three rounds) splits
the long hind foot in two, as the hare's is, so its toes can lie flat as the
heel lifts. Asked for, with `rabbit-standing.png` (anatomy and style),
`rabbit-limbs.png` (the foot it replaces: colour, outline and scale) and
`hares/hare-limbs-2.png` (layout only) as references: two straight pieces on
magenta, the long foot (a bar from a narrow rounded heel widening to a
rounded end where the toes join, tan over a band of dense cream fur on the
sole, no toes, no ankle bump) and the toes alone (short and rounded, plain
at the back, the toe lines at the front). The first round's heel end was as
tall as its toe end and its fur grey-olive; the second narrowed the heel and
warmed the fur but came out orange; the third, an edit of the second,
recoloured it to the old foot's muted tan.

`rabbit-limbs-3.png` (2026-10-28, Codex `gpt-6.1-sol`, two rounds) replaces
it, and gives the shank its own piece: on `rabbit-limbs-2.png`'s foot the
leg read as a pale, thin, glossy stick below the haunch, and the shank was
still the haunch squashed. Asked for, with `rabbit-standing.png`,
`rabbit-limbs.png` (the haunch's and leg bar's fur, which all three must
match), `rabbit-limbs-2.png` (the shapes to keep, not their colour) and
`hares/hare-limbs-2.png` (structure only): the shank tapering from the knee
to a bony hock with the heel's point, the long foot thick all along with a
soft paler lower edge, and the toes as tall as the foot's end. The second
round, a recolour edit, came out barely less yellow than the first, so
`export.py` tones the three pieces channel by channel to the haunch's fur
(`toned`). `rabbit-leg` (the leg bar, never drawn: a tapering shank fell
back on the haunch's piece) is no longer exported.

| Source | Shipped as | Display size |
| --- | --- | --- |
| `basket-chicks.png` | `basket.webp` | 141x64, at twice that |
| `eggs.png` | `egg-0.webp` to `egg-5.webp` | 10.75x14, at four times that |
| `rabbit-standing.png` | `ui/src/lab/rabbit-reference.webp` (the lab's overlay) | 20.5x17.2 units |
| `rabbit-pose-*.png` (seven key poses) | `ui/src/lab/rabbit-pose-*.webp` (the lab's overlays) | on the same eye scale |
| `rabbit-parts.png` | `rabbit-tail.webp`, `rabbit-body.webp`, `rabbit-head.webp`, `rabbit-ears.webp` | 3.5x4.6, 13.8x8.3, 7.7x6.3, 4.6x6.2 units, at (1, 7.84), (3.35, 6.81), (13.78, 4.27), (13.67, 1) |
| `rabbit-limbs.png` | `rabbit-haunch`, `rabbit-foreleg`, `rabbit-paw`, each with a `-fur` version (its leg bar and long hind foot, once `rabbit-leg` and `rabbit-foot`, are superseded) | haunch 3.2 thick, foreleg 1.45; paw 1.9x1.2 units |
| `rabbit-limbs-2.png` | nothing now (superseded by `rabbit-limbs-3.png`) | |
| `rabbit-limbs-3.png` | `rabbit-shank`, `rabbit-hind-foot`, `rabbit-hind-toes`, each with a `-fur` version | shank 2.2 thick at the knee, long foot 1.5 thick; toes 2.5x1.33, the ball 0.65 in and 0.54 down |

The shipped files are under `ui/src/lib/theme/easter/` unless named. Every
rabbit picture is exported so its eye is 1.5 drawing units, at 12 file
pixels per unit; `rabbit-rig.ts` draws 1.4 page pixels per unit. Where the
parts sit, the pivots (neck, ear base, tail root, hips), the eye and the
feet's heels are set in `rabbit-rig.ts`, measured against these exports;
regenerated parts mean measuring again.

## Verification

- Unit tests for the pure models: the hunt (seeding, caps, clearance, ends,
  reveal by stroke, the tally across routes, nothing under reduced motion),
  the rabbit's state table, trips, bolt, nudge and reconciliation, the
  group's count, spacing and one-at-a-time over long random runs, the hop's
  planted feet holding still on the ledge, the rig's footprints over whole
  cycles, blink and stillness.
- The Go calendar, boundary and override cases.
- `e2e/easter.spec.ts` against the real daemon: mounting and the palette,
  every descendant click-through, `aria-hidden`, below dialogs, a still scene
  under reduced motion, at least two rabbits, an egg revealed by hovering
  and counted, nothing over content on every route (rabbits and eggs), the
  counter clear of the brand and nav, and the phone layout. The longer
  random behaviours are left to the unit tests and the lab.
- The critters lab (the rabbit's modes, parts, joints and drawings) and the
  lab's shared shelf contract.

## Sources

- Wikipedia, *European rabbit* (size, ears without black tips, white tail
  underside shown when escaping, buff fully furred feet, hind limbs much
  longer than forelimbs, saltatorial, thumping, burrows):
  https://en.wikipedia.org/wiki/European_rabbit
- Discover Wildlife, rabbit vs hare (rabbits up to 40cm and 1.2 to 2kg,
  hares to 70cm and 2 to 5kg; hares' black-tipped ears and black-topped
  tails, amber eyes; rabbits rounder):
  https://www.discoverwildlife.com/animal-facts/mammals/rabbit-vs-hare-whats-the-difference
- Countryfile, the difference between rabbits and hares (rabbits' scurrying
  hop against the hare's long-legged lope; hare's ears about 10cm):
  https://www.countryfile.com/wildlife/wildlife-guide-whats-the-difference-between-rabbits-and-hares
- The Mammal Society, "Hare today gone tomorrow" (hares larger, long
  limbed, solitary; rabbits social, burrowing):
  https://mammal.org.uk/blog/2017/04/hare-today-gone-tomorrow
- Hall, Stubbs, Anderson, Greenacre and Crouch 2022, *Rabbit hindlimb
  kinematics and ground contact kinetics during the stance phase of gait*,
  PeerJ 10:e13611 (plantigrade foot, digitigrade locomotion; ankle
  plantarflexion peaking at toe-off): https://peerj.com/articles/13611
- Ajayi, Shawulu, Zachariya, Ahmed and Adah 2012, *Osteomorphometry of the
  bones of the thigh, crus and foot in the New Zealand white rabbit
  (Oryctolagus cuniculus)*, Italian Journal of Anatomy and Embryology
  117(3):125 (femur 82.3mm, tibia 91mm; four toes):
  https://oajournals.fupress.net/index.php/ijae/article/view/1131
- Selcuk 2023, *Computed tomography reconstruction and morphometric
  analysis of the humerus and femur in New Zealand rabbits*, Eurasian
  Journal of Veterinary Sciences 39(4):164 (humerus 67.5mm, femur 87.3mm, in
  the same rabbits): https://www.eurasianjvetsci.org/pdf.php3?id=1434
- Özkadif, Eken, Besoluk and Dayan 2015, *Three-dimensional reconstruction
  of New Zealand rabbit antebrachium by multidetector computed tomography*,
  Iranian Journal of Veterinary Research 16(2):205 (radius 64.5 to 67.4mm,
  ulna 71.7 to 78mm): https://ijvr.shirazu.ac.ir/article_3069.html
- Mounted skeletons, side view, with scale bars: a domestic rabbit sitting,
  Sorbonne Université's zoology teaching collection, SU.CPZ.Mm.240 (photo
  Pierre Kitmacher),
  https://commons.wikimedia.org/wiki/File:Lapin_domestique_(SU.CPZ.Mm.240).jpg;
  and one standing at the Museum of Veterinary Anatomy, FMVZ USP (photo
  Wagner Souza e Silva),
  https://commons.wikimedia.org/wiki/File:Rabbit_skeleton_at_MAV-USP.jpg
- Bertram and Gutmann 2008, *Motions of the running horse and cheetah
  revisited*, J. R. Soc. Interface 6:549 (the half-bound: hind feet landing
  almost together, forefeet together or slightly apart; the jackrabbit's
  slow and the domestic rabbit's fast half-bound):
  https://pmc.ncbi.nlm.nih.gov/articles/PMC2696142/
- WikiVet, gait (the half-bound as a hindlimb spring and landing on one
  forefoot before the other, in rabbits and hares).
- Hildebrand 1977, *Analysis of asymmetrical gaits*, J. Mammalogy 58:131
  (the bound and half-bound as asymmetrical gaits with a forelimb lead).
- Petplan, rabbit behaviour explained (thumping as a warning), and the
  RSPCA and House Rabbit Society's behaviour notes (grooming by washing the
  face with licked forepaws, the alert sit, the binky):
  https://www.petplan.co.uk/pet-information/rabbit/advice/rabbit-behaviour-explained/
- PangoVet, why rabbits' noses twitch (faster when frightened, up to about
  120 a minute; a pause when suddenly startled):
  https://info.pangovet.com/pet-behavior/rabbits/why-do-rabbits-noses-twitch-and-wiggle
