# /// script
# dependencies = ["pillow==12.3.0", "numpy==2.5.4"]
# ///
"""Keys, crops and exports winter's art. Run: uv run design-docs/winter/export.py

The steps are shared with the other themes (../art.py). Everything is written
at SHARP file pixels per page pixel, and what the scene has to line up with
(the tree's bulbs, where a drift's card corner and burrow are) is measured
here and printed, to be copied into art.ts.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from art import crop, crop_origin, export, keyed, poses  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'internal/dashboard/ui/src/lib/theme/winter'
PRESENTS = HERE.parents[1] / 'internal/dashboard/ui/src/lib/theme/christmas/presents.webp'
SHARP = 3
# Page sizes: the trees' height, and the width of what stands beside them.
TREE = 168
OPENED = 112
CLUMP = 16
POT = 62
# How far a drift stands out from its card's side on the page.
DRIFT_OUT = 46
# The three birches are the same tree, so they are cut by one box, not each
# to its own art, and swap in place.
BIRCHES = ['sapling-frost', 'sapling-buds', 'sapling-catkins']
DRIFTS = ['drift-burrow', 'drift-pine', 'drift-snowman']
# The card's corner in every drift sheet (source pixels): its side is the
# last opaque column below, its top the last opaque row beside.
CORNER = (461, 407)
# How far the drawn outline along the card reaches in from it, and how far the
# snow is carried on past the corner under the card, for the scene to cut to
# whatever corner the card really has (both source pixels).
INNER_LINE = 26
UNDER = 330
# Two of the three presents are in front of the third, so each can be cut out
# whole (corners in presents.webp's pixels).
GREEN = [(0, 30), (76, 30), (84, 60), (98, 66), (99, 132), (0, 132)]
GOLD = [(171, 132), (170, 79), (184, 77), (180, 64), (186, 57), (196, 57), (206, 72), (219, 59), (248, 62), (248, 132)]


def union_box(sheets: list[np.ndarray]) -> tuple[slice, slice]:
    solid = np.logical_or.reduce([s[..., 3] > 8 for s in sheets])
    ys, xs = np.nonzero(solid)
    return slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)


def bulbs(tree: np.ndarray) -> list[tuple[float, float]]:
    """The fairy lights: the cream discs, by their middles as fractions of
    the picture, top to bottom."""
    r, g, b, a = (tree[..., i].astype(int) for i in range(4))
    cream = (r > 235) & (g > 220) & (b > 150) & (b < 225) & (a > 200)
    found, seen = [], np.zeros(cream.shape, bool)
    for y, x in zip(*np.nonzero(cream)):
        if seen[y, x]:
            continue
        todo, blob = [(y, x)], []
        seen[y, x] = True
        while todo:
            cy, cx = todo.pop()
            blob.append((cy, cx))
            for n in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                if 0 <= n[0] < cream.shape[0] and 0 <= n[1] < cream.shape[1] and cream[n] and not seen[n]:
                    seen[n] = True
                    todo.append(n)
        if len(blob) > 1500:
            my, mx = np.mean(blob, axis=0)
            found.append((round(float(mx) / tree.shape[1], 3), round(float(my) / tree.shape[0], 3)))
    return sorted(found, key=lambda p: p[1])


def polygon(rgba: np.ndarray, corners: list[tuple[int, int]]) -> np.ndarray:
    mask = Image.new('L', (rgba.shape[1], rgba.shape[0]), 0)
    ImageDraw.Draw(mask).polygon(corners, fill=255)
    out = rgba.copy()
    out[..., 3] = np.minimum(out[..., 3], np.asarray(mask))
    return out


def spread(art: np.ndarray, known: np.ndarray, wanted: np.ndarray) -> np.ndarray:
    """Fills wanted with the colours at the edge of known, each pixel from its
    nearest neighbours already filled."""
    rgb = art[..., :3].astype(np.float32)
    have, todo = known.copy(), wanted & ~known
    while todo.any():
        total, count = np.zeros_like(rgb), np.zeros(have.shape, np.float32)
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near = np.roll(have, step, axis)
            total += np.roll(rgb, step, axis) * near[..., None]
            count += near
        reached = todo & (count > 0)
        if not reached.any():
            break
        rgb[reached] = total[reached] / count[reached][..., None]
        have |= reached
        todo &= ~reached
    out = art.copy()
    out[wanted & have, :3] = rgb[wanted & have].round().astype(np.uint8)
    out[wanted & have, 3] = 255
    return out


def settle(art: np.ndarray, filled: np.ndarray, rounds: int = 500) -> np.ndarray:
    """Softens what spread filled in, which otherwise runs in straight bands
    from each colour it started at; the drawn snow round it stays as it was."""
    ys, xs = np.nonzero(filled)
    box = np.s_[ys.min() - 1:ys.max() + 2, xs.min() - 1:xs.max() + 2]
    rgb, opaque, soft = art[box][..., :3].astype(np.float32), art[box][..., 3] > 200, filled[box]
    # The outline is not a colour snow should take on.
    source = opaque & (soft | (rgb.sum(axis=2) >= 330))
    for _ in range(rounds):
        total, count = np.zeros_like(rgb), np.zeros(soft.shape, np.float32)
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near = np.roll(source, step, axis)
            total += np.roll(rgb, step, axis) * near[..., None]
            count += near
        move = soft & (count > 0)
        rgb[move] = total[move] / count[move][..., None]
    out = art.copy()
    out[box][soft, :3] = rgb[soft].round().astype(np.uint8)
    return out


def under_card(sheet: np.ndarray) -> np.ndarray:
    """A drift drawn wrapped round a corner, with the line along its inside
    taken off and its snow carried on under the card."""
    x0, y0 = CORNER
    ys, xs = np.indices(sheet.shape[:2])
    solid = sheet[..., 3] > 200
    dark = sheet[..., :3].astype(int).sum(axis=2) < 330
    # Along the card's top as far as the drift lies on it, and down its side.
    along = solid[y0 - INNER_LINE:y0].any(axis=0)
    down = solid[:, x0 - INNER_LINE:x0].any(axis=1)
    line = (((ys >= y0 - INNER_LINE) & (ys < y0) & (xs >= x0 - INNER_LINE) & along[None, :])
            | ((xs >= x0 - INNER_LINE) & (xs < x0) & (ys >= y0 - INNER_LINE) & down[:, None])) & solid
    under = ((ys >= y0) & (ys < y0 + UNDER) & (xs >= x0) & (xs < x0 + UNDER)) & (along[None, :] & down[:, None])
    soft = (sheet[..., 3] > 0) & ~solid & (ys >= y0 - INNER_LINE) & (xs >= x0 - INNER_LINE)
    known = solid & ~dark & ~line & ~((ys >= y0) & (xs >= x0))
    wanted = (line & (dark | (ys >= y0 - 6) | (xs >= x0 - 6))) | under | (soft & under)
    return settle(spread(sheet, known, wanted), wanted & ~known)


def atlas(sheet: np.ndarray, cell: int) -> np.ndarray:
    """The peeking fox's frames in equal square cells, each head standing on
    the cell's foot, its middle on the cell's middle."""
    cells = []
    for frame in poses(sheet, 5):
        art = crop(frame)
        out = np.zeros((cell, cell, 4), np.uint8)
        x = (cell - art.shape[1]) // 2
        out[cell - art.shape[0]:, x:x + art.shape[1]] = art
        cells.append(out)
    return np.concatenate(cells, axis=1)


def main() -> None:
    sizes: dict[str, tuple[int, int]] = {}
    tree = crop(keyed(HERE / 'tree.png'))
    sizes['tree'] = export(tree, OUT, 'tree', TREE * SHARP / tree.shape[0], outlined=False)
    print('bulbs', bulbs(tree))

    birches = [keyed(HERE / f'{n}.png') for n in BIRCHES]
    box = union_box(birches)
    for name, sheet in zip(BIRCHES, birches):
        art = sheet[box]
        sizes[name] = export(art, OUT, name, TREE * SHARP / art.shape[0], outlined=False)

    opened = crop(keyed(HERE / 'presents-open.png'))
    sizes['presents-open'] = export(opened, OUT, 'presents-open', OPENED * SHARP / opened.shape[1], outlined=False)
    wrapped = np.asarray(Image.open(PRESENTS).convert('RGBA'))
    for name, corners in (('present-green', GREEN), ('present-gold', GOLD)):
        sizes[name] = export(polygon(wrapped, corners), OUT, name, 1, outlined=False)

    drifts = [under_card(keyed(HERE / f'{n}.png')) for n in DRIFTS]
    box = union_box(drifts)
    out_px = CORNER[0] - box[1].start
    print('drift corner, fractions', round(out_px / (box[1].stop - box[1].start), 4), round((CORNER[1] - box[0].start) / (box[0].stop - box[0].start), 4))
    print('burrow, fractions', round((270.6 - box[1].start) / (box[1].stop - box[1].start), 4), round((578.5 - box[0].start) / (box[0].stop - box[0].start), 4))
    for name, sheet in zip(DRIFTS, drifts):
        sizes[name] = export(sheet[box], OUT, name, DRIFT_OUT * SHARP / out_px, outlined=False)

    sizes['fox-peek'] = export(atlas(keyed(HERE / 'fox-peek.png'), 420), OUT, 'fox-peek', 26 * SHARP / 420, outlined=False)

    clumps = {'snowdrops-stages': ['snowdrop-shoots', 'snowdrop-buds', 'snowdrop-0'], 'snowdrops-clumps': ['snowdrop-1', 'snowdrop-2', 'snowdrop-3'], 'crocuses': ['crocus-0', 'crocus-1', 'crocus-2']}
    for sheet, names in clumps.items():
        path = HERE / f'{sheet}.png'
        if not path.exists():
            continue
        for name, art in zip(names, (crop(p) for p in poses(keyed(path), 3))):
            sizes[name] = export(art, OUT, name, CLUMP * SHARP / max(art.shape[:2]), outlined=False)
    for name in ('daffodils-bud', 'snowdrops-pot'):
        path = HERE / f'{name}.png'
        if path.exists():
            art = crop(keyed(path))
            sizes[name] = export(art, OUT, name, POT * SHARP / art.shape[1], outlined=False)

    for name, (w, h) in sizes.items():
        print(f'{name}: {w}x{h}, on the page {w / SHARP:.1f}x{h / SHARP:.1f}')


if __name__ == '__main__':
    main()
