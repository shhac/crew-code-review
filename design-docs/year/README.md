# The year's art

Sources for `internal/dashboard/ui/src/lib/theme/year/pictures/`, and how they
become what the scene draws. The scene itself is described in
[the year loop](../decisions/2026-12-the-year-loop.md).

Every PNG here was generated on 2026-12-22 with Codex's `$imagegen`
(`gpt-6.3-astra`), on flat magenta, using the existing themes' art as the style
reference. What was asked for is in [prompts.md](prompts.md).

    uv run design-docs/year/export.py

keys, crops and exports them all (about 30 seconds), and prints what `art.ts`
has to line up with (the tree's bulbs, the bank's corner and burrow). Copy
those across after changing a source.

- **The birch** is one tree in eight states. Each was made as an edit of
  `birch-bare.png` with every limb held in place, so they swap where it stands.
- **The banks and the drifts** are drawn wrapped round a card's corner, three
  landmarks on one outline. No edge of them may be ruled along the card's: the
  export mirrors the picture a few pixels across the corner, along a line that
  wavers, and ends it in uneven lobes of its own moss or snow. The scene places
  it so that lap lies on the card, and only where the card has nothing there.
- **The thaw** is six pictures per drift (`drift-<kind>-0..5`), the bank coming
  through in patches with their own soft edges. The snowman goes all at once,
  half way, since half a snowman is not a thing.
- **Sprites that are strips** (flowers, leaves, petals, ferns, toadstools,
  berries) are cut apart by the gaps between them.
- **`fox-peek` and `mouse-peek`** are the only animals that are atlases and not
  rigs: a head in a burrow, five faces, nothing below the neck to pose. Every
  animal that stands or moves about keeps its skeleton.
- **The green and gold presents** are cut from Christmas's own picture, so they
  land exactly where that picture has them.

## Where the months' code went

The notes in the month folders beside this one are dated, and name files as they
were. When the twelve sets became one scene, what any day can need moved out of
the months (all paths under `lib/theme/`):

| Was | Is |
|---|---|
| `<month>/*Shelf.svelte` | `year/YearShelf.svelte`, laid out by `year/standing.ts` |
| `christmas/` snow, `aurora/` frost, `hares/` grass, `valentine/` petals | `year/ledge/` |
| `aurora/` curtains, `bonfire/` fireworks | `year/sky/` |
| `measurePage` and the rest that reads the page | `measure.ts`; the sums on what it finds stay in `floors.ts` |
| `spidergait.ts` | `rig/stepping.ts` (every animal's), `halloween/spider-legs.ts` (the spider's own) |
| `christmas/parts-affine.ts` | `rig/skeleton/affine.ts` |
| `bluebells/bee.ts` | `bee-state.ts` (what a bee is), `bee-flights.ts` (where it can go), `bee.ts` (what it does) |

A month's folder keeps its animals and what only they use.
