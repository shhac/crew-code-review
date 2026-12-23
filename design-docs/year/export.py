# /// script
# dependencies = ["pillow==12.3.0", "numpy==2.5.4"]
# ///
"""Keys, crops and exports the year's art. Run: uv run design-docs/year/export.py

The steps are shared with the other themes (../art.py). Everything is written
at SHARP file pixels per page pixel, and what the scene has to line up with
(the tree's bulbs, where a drift's card corner and burrow are) is measured
here and printed, to be copied into art.ts.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from art import crop, crop_origin, export, keyed, poses  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'internal/dashboard/ui/src/lib/theme/year/pictures'
PRESENTS = HERE.parents[1] / 'internal/dashboard/ui/src/lib/theme/christmas/presents.webp'
SHARP = 3
# Page sizes: the trees' height, and the width of what stands beside them.
TREE = 168
OPENED = 112
CLUMP = 16
POT = 62
# File pixels to a source pixel of a drift, so that one stands 46px out from
# its card's side on the page.
DRIFT_SCALE = 46 * SHARP / 440
# The birches are the same tree all year, so they are cut by one box, not
# each to its own art, and swap in place.
BIRCHES = [f'birch-{n}' for n in ('bare', 'snow', 'buds', 'catkins', 'spring', 'summer', 'autumn', 'late')]
# Their leaves are far finer than anything else here: at SHARP, each would be
# three times the size of file for nothing anyone could see.
BIRCH_SHARP = 2
# Bare twigs are drawn as dark as the night behind them, so where nothing
# hides them they are no darker than this.
TWIG = np.array([112, 90, 98], np.uint8)
# A drift lies on the bank of the same corner, so all of them are cut by one
# box too.
KINDS = ['burrow', 'pine', 'snowman']
DRIFTS = [f'drift-{k}' for k in KINDS]
BANKS = [f'bank-{k}-{s}' for k in KINDS for s in ('spring', 'summer', 'autumn')]
# The card's corner in every drift and bank sheet (source pixels): its side is the
# last opaque column below, its top the last opaque row beside.
CORNER = (461, 407)
# How far the outline drawn along the card reaches in from it, and further
# where that goes round the corner (source pixels). It comes off, and the
# snow or moss laps over the card's edge there instead, in lobes of its own,
# so the card never cuts it off along a ruler.
INNER_LINE = 13
ROUND = {'line': 30, 'along': 80}
# What is dark enough to be that outline, by the sum of its colours: snow has
# nothing else near it, moss does.
LINE = {'drift': 330, 'bank': 130}
# The lobes along the card's top and down its side: how far each is from the
# corner, and its radius (source pixels). Each is set back from the edge by a
# share of that, so nothing on a card is nearer to it than LAP of the most.
LOBES = {
    'top': [(96, 74), (178, 92), (286, 78), (366, 58), (440, 66), (520, 44), (580, 30)],
    'side': [(104, 86), (206, 70), (284, 82), (380, 62), (452, 46), (520, 52), (592, 34), (650, 24)],
}
CORNER_LOBE = 78
SET_BACK = 0.42
# How much of a drift is left at each stage of a thaw, and where the snowman
# stands, who goes all at once (source pixels).
THAW = [0.12, 0.27, 0.42, 0.57, 0.72, 0.87]
SNOWMAN = {'x': 285, 'y': 505, 'rx': 175, 'ry': 215, 'goes': 0.5}
SNOW_LINE = np.array([13, 25, 48], np.float32)
MOSS_LINE = np.array([14, 24, 8], np.float32)
SNOW_SHADE = np.array([139, 178, 224], np.float32)
# From where along a drift its outline thins away, the snow on the card
# running on from it having none (source pixels past the corner).
LINE_FADES = (70, 330)
# The clumps' names, how many to a sheet, and their longer side on the page.
CLUMPS = {
    'snowdrops-stages': (['snowdrop-shoots', 'snowdrop-buds', 'snowdrop-0'], 24),
    'snowdrops-clumps': (['snowdrop-1', 'snowdrop-2', 'snowdrop-3'], 24),
    'crocuses': (['crocus-0', 'crocus-1', 'crocus-2'], 24),
    'crocuses-more': (['crocus-3', 'crocus-4', 'crocus-5'], 24),
    'daffodil-clumps': (['daffodil-0', 'daffodil-1', 'daffodil-2'], 30),
    'primroses': (['primrose-0', 'primrose-1', 'primrose-2'], 18),
    'daisies': (['daisy-0', 'daisy-1', 'daisy-2'], 18),
    'toadstools': (['toadstool-0', 'toadstool-1', 'toadstool-2'], 20),
    'blackberries': (['blackberry-0', 'blackberry-1', 'blackberry-2'], 24),
    'leaves': ([f'leaf-{i}' for i in range(6)], 11),
    'rose-petals': ([f'rose-petal-{i}' for i in range(6)], 9),
    'frost-ferns': ([f'fern-{i}' for i in range(6)], 26),
}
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


def iced(art: np.ndarray) -> np.ndarray:
    """The ferns are drawn a stronger blue than any frost: nearer the snow's."""
    rgb = art[..., :3].astype(np.float32)
    grey = rgb.mean(axis=2, keepdims=True)
    out = art.copy()
    out[..., :3] = (grey + (rgb - grey) * 0.5 + 14).clip(0, 255).astype(np.uint8)
    return out


def polygon(rgba: np.ndarray, corners: list[tuple[int, int]]) -> np.ndarray:
    mask = Image.new('L', (rgba.shape[1], rgba.shape[0]), 0)
    ImageDraw.Draw(mask).polygon(corners, fill=255)
    out = rgba.copy()
    out[..., 3] = np.minimum(out[..., 3], np.asarray(mask))
    return out


def around(mask: np.ndarray) -> tuple[slice, slice]:
    """The box of a mask and a pixel more, inside the picture."""
    ys, xs = np.nonzero(mask)
    return slice(max(0, ys.min() - 1), ys.max() + 2), slice(max(0, xs.min() - 1), xs.max() + 2)


def spread(art: np.ndarray, known: np.ndarray, wanted: np.ndarray) -> np.ndarray:
    """Fills wanted with the colours at the edge of known, each pixel from its
    nearest neighbours already filled."""
    box = around(wanted)
    rgb = art[box][..., :3].astype(np.float32)
    have, todo = known[box].copy(), (wanted & ~known)[box]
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
    filled = wanted[box] & have
    out[box][filled, :3] = rgb[filled].round().astype(np.uint8)
    out[box][filled, 3] = 255
    return out


def settle(art: np.ndarray, filled: np.ndarray, line: int, rounds: int = 500) -> np.ndarray:
    """Softens what spread filled in, which otherwise runs in straight bands
    from each colour it started at; the drawn snow round it stays as it was."""
    box = around(filled)
    rgb, opaque, soft = art[box][..., :3].astype(np.float32), art[box][..., 3] > 200, filled[box]
    # The outline is not a colour the rest should take on.
    source = opaque & (soft | (rgb.sum(axis=2) >= line))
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


def blurred(field: np.ndarray, radius: float) -> np.ndarray:
    lo, hi = float(field.min()), float(field.max())
    image = Image.fromarray(((field - lo) / max(hi - lo, 1e-6) * 255).astype(np.uint8))
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32) / 255 * (hi - lo) + lo


def grown(mask: np.ndarray, by: int) -> np.ndarray:
    """A mask and everything within by pixels of it."""
    return blurred(mask.astype(np.float32), by) > 0.12


def lobes(shape: tuple[int, int]) -> np.ndarray:
    """Where the snow or moss reaches over the card: circles a little out of
    true, set along its edges."""
    x0, y0 = CORNER
    ys, xs = np.indices(shape)
    top = [(x0 + d, y0 - r * SET_BACK, r) for d, r in LOBES['top']]
    side = [(x0 - r * SET_BACK, y0 + d, r) for d, r in LOBES['side']]
    def one(x: float, y: float, r: float) -> np.ndarray:
        turn = np.arctan2(ys - y, xs - x)
        return np.hypot(xs - x, ys - y) < r * (1 + 0.03 * np.sin(3 * turn + x / 40) + 0.02 * np.sin(5 * turn + y / 30))
    return np.logical_or.reduce([one(x0, y0, CORNER_LOBE), *(one(*lobe) for lobe in top + side)]) & (xs >= x0 - INNER_LINE) & (ys >= y0 - INNER_LINE)


def cut_out(name: str) -> np.ndarray:
    """A sheet keyed as keyed does along its edges, and left alone inside
    them: a purple flower is near enough the background to lose its colour."""
    out = keyed(HERE / f'{name}.png')
    raw = np.asarray(Image.open(HERE / f'{name}.png').convert('RGB'))
    spill = np.minimum(raw[..., 0], raw[..., 2]).astype(int) - raw[..., 1]
    inside = ~grown(spill > 170, 5)
    out[inside, :3] = raw[inside]
    out[inside, 3] = 255
    return out


def carried_over(sheet: np.ndarray, line: int, stray: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """A sheet lapping over the card, and where that is new: what is there
    is what lies on the other side of the edge, seen as in a mirror, for the
    colours to run on across it. Never anything of stray, which has only one
    of itself."""
    x0, y0 = CORNER
    ys, xs = np.indices(sheet.shape[:2])
    solid = sheet[..., 3] > 200
    dark = sheet[..., :3].astype(int).sum(axis=2) < line
    round_it = (xs < x0 + ROUND['along']) & (ys < y0 + ROUND['along']) & (xs >= x0 - ROUND['line']) & (ys >= y0 - ROUND['line'])
    edge = (xs >= x0 - INNER_LINE) & (ys >= y0 - INNER_LINE) | round_it & dark | (xs >= x0) & (ys >= y0)
    new = (edge & solid) | lobes(solid.shape)
    # Down the side, across it; along the top, up and down; at the corner
    # both. The mirror wavers, for no fold along it to be ruled straight.
    ax = x0 - INNER_LINE - 7 - (5 * np.sin(ys / 31) + 3 * np.sin(ys / 13)).round().astype(int)
    ay = y0 - INNER_LINE - 7 - (5 * np.sin(xs / 34) + 3 * np.sin(xs / 14)).round().astype(int)
    down = ys - ay > xs - ax
    from_x = np.where(down & (xs > ax), 2 * ax - xs, xs).clip(0, solid.shape[1] - 1)
    from_y = np.where(~down & (ys > ay), 2 * ay - ys, ys).clip(0, solid.shape[0] - 1)
    past = (xs > ax) & (ys > ay) & ~grown(stray, 3)
    new |= solid & past
    kept = solid & ~edge & ~past
    out = sheet.copy()
    out[..., 3] = np.where(kept, sheet[..., 3], 0)
    good = (kept & ~grown(stray, 6))[from_y, from_x] & new
    out[good, :3] = sheet[from_y, from_x][good, :3]
    out[good, 3] = 255
    left = new & ~good
    return settle(spread(out, kept | good, left), left, line, 60) if left.any() else out, new


def snowed(name: str) -> np.ndarray:
    """A drift lying over the card's corner, all one lie of snow."""
    sheet = cut_out(name)
    ys, xs = np.indices(sheet.shape[:2])
    colours = sheet[..., :3].astype(np.float32)
    # The outline along its top thins away toward the tail.
    out_there = np.clip((xs - CORNER[0] - LINE_FADES[0]) / (LINE_FADES[1] - LINE_FADES[0]), 0, 1)
    dark = np.clip((420 - colours.sum(axis=2)) / 180, 0, 1) * (ys < CORNER[1] - INNER_LINE)
    snow = (colours[..., 2] >= colours[..., 0] - 4) & (colours.sum(axis=2) > LINE['drift'])
    art, new = carried_over(sheet, LINE['drift'], (sheet[..., 3] > 200) & ~snow)
    art[..., 3] = (art[..., 3] * (1 - out_there * dark)).astype(np.uint8)
    on_card = grown(new, 4) & (ys >= CORNER[1] - INNER_LINE) & (xs >= CORNER[0] - INNER_LINE)
    return edged(art, art[..., 3] > 128, on_card)


def edged(art: np.ndarray, solid: np.ndarray, where: np.ndarray, line: np.ndarray = SNOW_LINE, shade: np.ndarray = SNOW_SHADE, reach: float = 0.75, thick: float = 3) -> np.ndarray:
    """Cut to solid, shaded and outlined along its edge where asked."""
    under = np.clip((0.97 - blurred(solid.astype(np.float32), 9)) / 0.4, 0, 1) * where * reach
    rim = np.clip((blurred(solid.astype(np.float32), thick) - 0.5) / 0.5, 0, 1)
    rim = np.clip((0.86 - rim) / 0.3, 0, 1) * where
    rgb = art[..., :3].astype(np.float32)
    rgb += (shade - rgb) * under[..., None]
    rgb += (line - rgb) * rim[..., None]
    out = art.copy()
    out[..., :3] = np.where(where[..., None], rgb, art[..., :3]).clip(0, 255).round().astype(np.uint8)
    out[..., 3] = np.where(where, np.where(solid, 255, 0), art[..., 3]).astype(np.uint8)
    return out


def thawing(name: str, drift: np.ndarray) -> list[np.ndarray]:
    """What is left of a drift at each stage, each lying inside the last: its
    thinnest places go first, in patches with an edge of their own."""
    solid = drift[..., 3] > 128
    rng = np.random.default_rng(sum(map(ord, name)))
    noise = sum(w * blurred(rng.random(solid.shape).astype(np.float32), r) / blurred(rng.random(solid.shape).astype(np.float32), r).std() for w, r in ((1, 46), (0.35, 20)))
    noise = (noise - noise[solid].mean()) / noise[solid].std()
    deep = blurred(solid.astype(np.float32), 60)
    lasts = noise + 2.6 * (deep - deep[solid].mean()) / deep[solid].std() * 0.5
    order = np.empty(int(solid.sum()))
    order[np.argsort(lasts[solid])] = np.linspace(1, 0, order.size)
    # How little snow there is when a place loses its own.
    goes = np.ones(solid.shape, np.float32) * 2
    goes[solid] = order
    # The burrow's own dark is the bank's, not the snow's.
    goes[solid & (drift[..., :3].astype(int).sum(axis=2) < 60) & (blurred((drift[..., :3].astype(int).sum(axis=2) < 60).astype(np.float32), 14) > 0.6)] = 2
    if 'snowman' in name:
        ys, xs = np.indices(solid.shape)
        him = ((xs - SNOWMAN['x']) / SNOWMAN['rx']) ** 2 + ((ys - SNOWMAN['y']) / SNOWMAN['ry']) ** 2 < 1
        goes = np.where(him & solid, SNOWMAN['goes'], goes)
    stages = []
    for left in THAW:
        kept = blurred((goes < left).astype(np.float32), 9) > 0.5
        # The edges it has always had are drawn already.
        new = grown(solid & ~kept, 10)
        stages.append(edged(drift, kept & solid, new))
    return stages


def mossy(name: str) -> np.ndarray:
    """A bank lying over the card's corner, its moss running on across it."""
    sheet = cut_out(name)
    ys, xs = np.indices(sheet.shape[:2])
    r, g, b = (sheet[..., i].astype(np.float32) for i in range(3))
    moss = (g > (0.92 if name.endswith('autumn') else 1.03) * r) & (g > 1.5 * b)
    earth = (r - g < 70) & (r + g + b < 360) & (r >= g)
    stone = (np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b) < 50) & (r + g + b < 620)
    art, new = carried_over(sheet, LINE['bank'], grown((sheet[..., 3] > 200) & ~moss & ~earth & ~stone, 2))
    on_card = grown(new, 4) & (ys >= CORNER[1] - INNER_LINE) & (xs >= CORNER[0] - INNER_LINE)
    return edged(art, art[..., 3] > 128, on_card, line=MOSS_LINE, shade=art[..., :3] * np.float32(0.55), reach=0.8, thick=4)


def lapped(name: str) -> dict[str, np.ndarray]:
    if name.startswith('bank'):
        return {name: mossy(name)}
    drift = snowed(name)
    return {name: drift, **{f'{name}-{i}': art for i, art in enumerate(thawing(name, drift))}}


def atlas(sheet: np.ndarray, cell: int) -> np.ndarray:
    """A peeking animal's frames in equal square cells, each head standing on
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
    foot = np.nonzero(np.logical_or.reduce([b[box][-40:, :, 3] > 200 for b in birches]).any(axis=0))[0]
    print('birch trunk', round(float(foot.mean()) / (box[1].stop - box[1].start), 4))
    for name, sheet in zip(BIRCHES, birches):
        art = sheet[box].copy()
        dark = art[..., :3].astype(int).sum(axis=2) < int(TWIG.sum())
        if name not in ('birch-summer', 'birch-autumn'):
            art[dark, :3] = np.maximum(art[dark, :3], TWIG)
        w, h = export(art, OUT, name, TREE * BIRCH_SHARP / art.shape[0], outlined=False)
        sizes[name] = (w * SHARP // BIRCH_SHARP, h * SHARP // BIRCH_SHARP)

    opened = crop(keyed(HERE / 'presents-open.png'))
    sizes['presents-open'] = export(opened, OUT, 'presents-open', OPENED * SHARP / opened.shape[1], outlined=False)
    presents = np.asarray(Image.open(PRESENTS).convert('RGBA'))
    for name, corners in (('present-green', GREEN), ('present-gold', GOLD)):
        sizes[name] = export(polygon(presents, corners), OUT, name, 1, outlined=False)

    with ProcessPoolExecutor(6) as pool:
        sheets = {name: art for arts in pool.map(lapped, DRIFTS + BANKS) for name, art in arts.items()}
    box = union_box(list(sheets.values()))
    out_px = CORNER[0] - box[1].start
    print('drift corner, fractions', round(out_px / (box[1].stop - box[1].start), 4), round((CORNER[1] - box[0].start) / (box[0].stop - box[0].start), 4))
    print('burrow, fractions', round((270.6 - box[1].start) / (box[1].stop - box[1].start), 4), round((578.5 - box[0].start) / (box[0].stop - box[0].start), 4))
    for name, sheet in sheets.items():
        sizes[name] = export(sheet[box], OUT, name, DRIFT_SCALE, outlined=False)

    for name in ('fox-peek', 'mouse-peek'):
        sizes[name] = export(atlas(keyed(HERE / f'{name}.png'), 420), OUT, name, 26 * SHARP / 420, outlined=False)

    for sheet, (names, size) in CLUMPS.items():
        for name, art in zip(names, (crop(p) for p in poses(cut_out(sheet), len(names))), strict=True):
            sizes[name] = export(iced(art) if sheet == 'frost-ferns' else art, OUT, name, size * SHARP / max(art.shape[:2]), outlined=False)
    for name in ('daffodils-bud', 'snowdrops-pot'):
        art = crop(keyed(HERE / f'{name}.png'))
        sizes[name] = export(art, OUT, name, POT * SHARP / art.shape[1], outlined=False)

    for name, (w, h) in sizes.items():
        print(f'{name}: {w}x{h}, on the page {w / SHARP:.1f}x{h / SHARP:.1f}')


if __name__ == '__main__':
    main()
