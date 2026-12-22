# Winter's art

Sources for `internal/dashboard/ui/src/lib/theme/winter/`, and how they become
what the scene draws. The scene itself is described in
[the year loop](../decisions/2026-12-the-year-loop.md).

Every PNG here was generated on 2026-12-22 with Codex's `$imagegen`
(`gpt-6.3-astra`), on flat magenta, using the existing themes' art as the style
reference. The three birches were made from one reference, so they are the same
tree and swap in place; the three drifts likewise.

    uv run design-docs/winter/export.py

keys, crops and exports them all, and prints what `art.ts` has to line up with
(the tree's bulbs, the drift's corner and burrow). Copy those across after
changing a source.

- **Drifts** are drawn wrapped round a card's corner. The export takes off the
  line drawn along the inside and carries the snow on under the card, and the
  scene cuts it to whatever corner the card has.
- **`fox-peek`** is the one animal that is an atlas and not a rig: a head in a
  burrow, five faces, nothing below the neck to pose. Every animal that stands
  or moves about keeps its skeleton.
- **The green and gold presents** are cut from Christmas's own picture, so they
  land exactly where that picture has them.
