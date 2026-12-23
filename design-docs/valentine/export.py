# /// script
# dependencies = ["pillow==12.3.0", "numpy==2.5.4"]
# ///
"""Keys, crops and exports the Valentine's art. Run: uv run design-docs/valentine/export.py

The steps are shared with the other themes (../art.py), except the keying:
this month's art is pink and red, near the magenta every earlier sheet was
drawn on, and magenta keying eats any pink with enough blue in it. So the
cupid is drawn on flat green #00FF00 (it has no green anywhere) and the
shelf art, whose rose has a green stem, on flat blue #0000FF (it has no blue
or purple). Each is keyed on its own colour with the magenta recipe's ramp,
the spill taken as that channel's excess over the other two, and the
fringe of that colour pulled out of the edge pixels.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from art import EyeScale, crop, cut, export, export_with_fur, fill_only, opaque, pale, write_outlines  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'internal/dashboard/ui/src/lib/theme/valentine'
LAB = HERE.parents[1] / 'internal/dashboard/ui/src/lab'
GREEN, BLUE = 1, 2
# The shelf picture's height on the page; it is written at twice that.
KIT_HEIGHT = 70
# The cupid's pictures are all on one scale, the eye's: EYE drawing units
# across, written at RES file pixels per unit; cupid-rig.ts sets how big a
# unit is on the page.
EYE = 1.6
RES = 12
# Where each sheet's eye is (source pixels), measured by eye.
EYES = {'cupid-reference.png': (925, 290), 'cupid-parts.png': (915, 535)}
# Key poses of the same cupid, edits of the reference, for the lab to lay
# over each mode, and where each one's eye is.
KEY_POSES = {'flit': (1080, 380), 'aim': (894, 280), 'release': (890, 296), 'dodge': (794, 286)}
# The parts sheet, left to right, cut from the reference: the body with
# its arms, legs, head and wings taken off; the head, its neck edge soft;
# the near wing.
PARTS = ['cupid-body', 'cupid-head', 'cupid-wing']


def tunic(rgba: np.ndarray) -> np.ndarray:
    """The red of the tunic: what the body is matched by, since the edit
    closed it where the limbs were and its outline no longer fits."""
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    return opaque(rgba) & (r > 170) & (g < 110) & (b < 120)


# The head is matched by its pale skin and curls, since its outline alone
# would fit in many places; the body by its tunic. The wing is placed by
# hand: the near wing in the reference is partly behind the far one.
MASKS = {'cupid-head': pale, 'cupid-body': tunic, 'cupid-wing': None}
# The limb pieces, left to right, cut from the reference's own limbs, and
# each one's size in drawing units: a capsule's thickness (its height), the
# hand's height and the foot's length, measured off the reference.
LIMBS = ['cupid-arm', 'cupid-hand', 'cupid-thigh', 'cupid-shin', 'cupid-foot']
LIMB_SIZE = {
    'cupid-arm': (2.0, 'height'), 'cupid-hand': (2.1, 'height'), 'cupid-thigh': (2.8, 'height'),
    'cupid-shin': (2.2, 'height'), 'cupid-foot': (3.2, 'width'),
}
# The open hand (cupid-hand-open.png, its own sheet), flung up and back as
# it dodges, by its length: as much bigger than the fist as the dodge
# drawing's open hand is than its fist, its wrist then a little thicker than
# the fist's, both hidden in the forearm's end.
OPEN_HAND = 3.05

# The cupid's other looks, so no two of a trio are the same child: what each
# of its colours becomes. Skin is multiplied by its new colour over the one
# it was drawn in, keeping its blush; hair and tunic are the new colour,
# shaded and glossed as the old one was. The outline is kept.
DRAWN = {'hair': (252, 200, 56), 'skin': (252, 204, 174), 'tunic': (246, 32, 58)}
LOOKS = {
    'chestnut': {'hair': (104, 60, 38), 'skin': (170, 112, 78), 'tunic': (150, 92, 214)},
    'copper': {'hair': (222, 104, 44), 'skin': (238, 178, 136), 'tunic': (252, 142, 172)},
}
# How near white the gloss on new hair or cloth comes, and how deep its shade.
GLOSS = 0.62
SHADE = 1.7
# The arrows in the quiver keep their red hearts: they are what it shoots,
# in the top left of the body (fractions of its box).
QUIVER = (0.36, 0.28)


def recoloured(rgba: np.ndarray, look: str, part: str = 'limb') -> np.ndarray:
    """A piece in another look's colours. Hair, skin and tunic are told
    apart by hue and strength; a head has no tunic, nor a body hair."""
    rgb = rgba[..., :3].astype(np.float32)
    top, low = rgb.max(axis=-1), rgb.min(axis=-1)
    strength = (top - low) / np.maximum(top, 1)
    r, g, b = (rgb[..., i] for i in range(3))
    # How far from red toward yellow: 0 red, 1 yellow; below 0, toward blue.
    yellow = (g - b) / np.maximum(top - low, 1)
    lit = (r >= g) & (top > 24)
    masks = {'skin': lit & (strength > 0.06) & ((strength < 0.56) | ((strength < 0.75) & (yellow < 0.3)))}
    if part == 'head':
        gold = lit & (((yellow > 0.35) & (strength >= 0.55)) | ((yellow > 0.78) & (strength > 0.06)))
        masks = {'hair': gold, 'skin': masks['skin'] & ~gold}
    if part == 'body':
        h, w = rgba.shape[:2]
        ys, xs = np.mgrid[0:h, 0:w]
        quiver = (xs < QUIVER[0] * w) & (ys < QUIVER[1] * h)
        red = lit & (yellow < 0.24) & (strength >= 0.5) & ~quiver
        masks = {'tunic': red, 'skin': masks['skin'] & (strength < 0.5) & (yellow > 0.02) & (yellow < 0.75) & (top > 200) & ~quiver}
    out = rgb.copy()
    for colour, mask in masks.items():
        new, old = np.array(LOOKS[look][colour], np.float32), np.array(DRAWN[colour], np.float32)
        if colour == 'skin':
            out[mask] *= new / old
            continue
        full = 1 - old.min() / old.max()
        gloss = GLOSS * np.clip(1 - strength / full, 0, 1)[..., None]
        shade = np.minimum(1, top / old.max())[..., None] ** SHADE
        out[mask] = (new * shade * (1 - gloss) + 255 * gloss)[mask]
    return np.dstack([np.clip(out, 0, 255), rgba[..., 3]]).astype(np.uint8)


def keyed_on(path: Path, channel: int) -> np.ndarray:
    """Alpha from how far the key channel stands above the other two,
    ramping between 60 and 140 as the magenta recipe does, and half that
    excess taken back out of the key channel so edges carry no fringe."""
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    others = np.max(np.delete(rgb, channel, axis=-1), axis=-1)
    spill = rgb[..., channel] - others
    alpha = 1 - np.clip((spill - 60) / 80, 0, 1)
    out = rgb.copy()
    out[..., channel] -= np.maximum(spill, 0) * 0.5
    return np.clip(np.dstack([out, alpha * 255]), 0, 255).astype(np.uint8)


def on_green(path: Path) -> np.ndarray:
    return keyed_on(path, GREEN)


def cupid(name: str) -> np.ndarray:
    return on_green(HERE / f'{name}.png')


def eye_middle(path: Path, seed: tuple[int, int]) -> tuple[float, float]:
    """The middle of the dark within 40px of seed."""
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(int)
    dark = rgb.sum(axis=-1) < 200
    sx, sy = seed
    ys, xs = np.nonzero(dark[sy - 60:sy + 60, sx - 60:sx + 60])
    near = (ys - 60) ** 2 + (xs - 60) ** 2 < 40 ** 2
    return xs[near].mean() + sx - 60, ys[near].mean() + sy - 60


def limb(art: np.ndarray, name: str, scale: float) -> tuple[int, int]:
    """A limb's piece and its fur alone, in every look."""
    size = export_with_fur(art, OUT, name, scale)
    for look in LOOKS:
        export(recoloured(art, look), OUT, f'{name}-{look}', scale, outlined=False)
        export(recoloured(fill_only(art), look), OUT, f'{name}-fur-{look}', scale, outlined=False)
    return size


def main() -> None:
    kit = crop(keyed_on(HERE / 'valentine-kit.png', BLUE))
    size = export(kit, OUT, 'valentine-kit', 2 * KIT_HEIGHT / kit.shape[0])
    print(f'valentine-kit: display {size[0] / 2:g}x{size[1] / 2:g}')
    scale = EyeScale(HERE, EYES, EYE, RES, middle=eye_middle)
    scale.reference('cupid-reference.png', LAB, 'cupid-reference', key=on_green)
    scale.key_poses('cupid-pose-', KEY_POSES, LAB, key=on_green)
    parts = cut(cupid('cupid-parts'), PARTS)
    scale.parts(parts, 'cupid-parts.png', OUT, masks=MASKS)
    for look in LOOKS:
        for part in ('head', 'body'):
            export(recoloured(parts[f'cupid-{part}'], look, part), OUT, f'cupid-{part}-{look}', scale.on_eye('cupid-parts.png'), outlined=False)
    # The limb pieces, each sized to the reference's limbs: across, in
    # drawing units, outline included.
    for name, art in cut(cupid('cupid-limbs'), LIMBS).items():
        thick, by = LIMB_SIZE[name]
        size = thick * RES / (art.shape[0] if by == 'height' else art.shape[1])
        w, h = limb(art, name, size)
        print(f'{name}: {w / RES:.2f}x{h / RES:.2f} units')
    open_hand = crop(cupid('cupid-hand-open'))
    w, h = limb(open_hand, 'cupid-hand-open', OPEN_HAND * RES / open_hand.shape[1])
    print(f'cupid-hand-open: {w / RES:.2f}x{h / RES:.2f} units')
    write_outlines(OUT, 'design-docs/valentine/export.py')


if __name__ == '__main__':
    main()
