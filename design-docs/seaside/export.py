# /// script
# dependencies = ["pillow==12.3.0", "numpy==2.5.4"]
# ///
"""Keys, crops and exports the seaside art. Run: uv run design-docs/seaside/export.py

The steps are shared with the other themes (../art.py). The shelf's chips,
bucket and spade and 99 are one picture, exported at twice its display
size. The gull's pictures
are all put on one scale, the eye's, so every pose is the same bird; they
are written at RES pixels per drawing unit, and gull-rig.ts sets how big a
drawing unit is on the page. It is put together from parts cut from
gull-standing.png (the whole gull standing square, its anatomy reference):
the body and head in gull-parts.png (the body from its redraw,
gull-body-2.png, with the tail tucked under the folded primaries), the body
as it is in flight in
gull-flight-body.png (an edit of gull-parts.png's body, in place, so on its
scale), the tail closed and fanned in gull-flight-parts.png, the spread
wing's four pieces in gull-wings.png and the leg's pieces in
gull-limbs-3.png. Its head is also cut at the bill in gull-bill.png (an
edit of gull-parts.png's head): the head with only the upper mandible, and
the lower mandible on its own, which opens for the long call. Each part is printed with where it sat in the reference:
its place in the rig. The sizes printed are what the rig lays out.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from art import OUTLINES, EyeScale, crop, cut, export, keyed, knobbed, opaque, wristed, write_outlines  # noqa: E402
import numpy as np  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'internal/dashboard/ui/src/lib/theme/seaside'
LAB = HERE.parents[1] / 'internal/dashboard/ui/src/lab'
# The eye's size in drawing units (its pupil, the dark blob art.py's
# feature finds), and file pixels per drawing unit: the reference standing
# is then about 17 units tall, and gull-rig.ts draws it 25.5px tall.
EYE = 0.3
RES = 12
# Where each sheet's eye is (source pixels), measured by eye.
EYES = {'gull-standing.png': (1178, 147), 'gull-parts.png': (1572, 210), 'gull-body-2.png': (1572, 210), 'gull-bill.png': (737, 181)}
# Key poses of the same gull, drawn from gull-standing.png, that the rig's
# poses are tuned toward; the lab lays each over its mode.
KEY_POSES = {
    'walk-contact': (1178, 147), 'walk-pass': (1178, 147), 'takeoff': (1166, 428), 'flap-up': (1168, 577),
    'flap-down-2': (1222, 218), 'swoop': (1265, 538), 'flare-2': (1130, 358), 'eye': (1086, 120), 'call': (1040, 163),
}
# The wing's pieces, each drawn flat with its span up the picture, and how
# long each is in drawing units: shoulder to tip about the gull's length
# less its bill, as a gull's wing is (span 125 to 155cm on a 55 to 67cm
# bird), the hand (the primaries) a little the longer.
WINGS = ['gull-arm', 'gull-hand', 'gull-arm-under', 'gull-hand-under']
WING_LENGTH = {'gull-arm': 10.5, 'gull-hand': 11.5, 'gull-arm-under': 10.5, 'gull-hand-under': 11.5}
# How far the arm runs on past its wrist, from its top (gull-rig.ts's WING),
# to be faded out there (art.py's wristed).
PAST = 1.2
# The leg's pieces, left to right in gull-limbs-3.png: the drumstick (its
# feathered end at the knee), the tarsus, the foot standing flat and the
# foot with its toes drawn together. The bars by their thickness, measured
# on the reference's near leg (the drumstick where it leaves the belly
# about 50px, the tarsus 38px, at 51.7px to a unit); the feet by their
# length (the flat foot 4.1 units from the hallux to the claws' tips,
# the curled one on the same pixel scale) and where the leg comes down onto
# each, as fractions of its box, where the toes part (on the curled foot,
# at the foot of the parting, so the picture, unseen on a planted foot,
# never reaches a pixel under the ledge). Each keeps of the
# tarsus drawn above that only a knob round it (art.py's knobbed), KNOB
# across in drawing units, outlined KNOB_LINE thick: the tarsus's own bar
# draws the rest.
LIMBS = ['gull-drumstick', 'gull-tarsus', 'gull-toes', 'gull-toes-curled']
DRUMSTICK = 0.95
TARSUS = 0.74
TOES = (4.1, (0.2, 0.3))
CURLED = (0.22, 0.2)
KNOB = 0.36
KNOB_LINE = 0.06
# The shelf kit's height on the shelf, in page pixels.
KIT_HEIGHT = 64


# The head's joint on the neck (gull-rig.ts's NAPE) as fractions of
# gull-head-upper's box, where the two are cut apart, and how far round the
# joint the head's rounded end reaches: thrown back for the call the head
# turns there, its end sliding under nothing, while the breast stays put.
NAPE = (0.43, 0.347)
NAPE_CUT = 0.3
NAPE_ROUND = 0.2


def head_and_neck(art: np.ndarray) -> dict[str, np.ndarray]:
    """The head kept to its rounded end at the nape, and the neck and
    breast below it running on up behind it, both in the whole's own box."""
    h, w = art.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    round_end = np.hypot(xs - NAPE[0] * w, ys - NAPE[1] * h) < NAPE_ROUND * w
    above = ys < NAPE_CUT * h
    head, neck = art.copy(), art.copy()
    head[~(above | round_end), 3] = 0
    neck[ys < (NAPE_CUT - 0.03) * h, 3] = 0
    # The bill's hooked tip hangs below the cut; it is the head's.
    neck[(ys < 0.36 * h) & (xs > 0.68 * w), 3] = 0
    return {'gull-head': head, 'gull-neck': neck}


def yellow(rgba: np.ndarray) -> np.ndarray:
    """The bill: what to place the lower mandible by, which by its shape
    alone fits anywhere along the reference's outline."""
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    return opaque(rgba) & (r > 180) & (g > 150) & (b < 120)


def shelf() -> None:
    kit = crop(keyed(HERE / 'seaside-kit-2.png'))
    size = export(kit, OUT, 'seaside-kit', 2 * KIT_HEIGHT / kit.shape[0])
    print(f'seaside-kit: display {size[0] / 2:g}x{size[1] / 2:g}')


def main() -> None:
    OUT.mkdir(exist_ok=True)
    shelf()
    gull = EyeScale(HERE, EYES, EYE, RES)
    for sheet in EYES:
        print(f'{sheet}: eye {gull.px(sheet):.1f}px')
    gull.reference('gull-standing.png', LAB, 'gull-reference')
    gull.key_poses('gull-pose-', KEY_POSES, LAB)
    # The whole head is not drawn: gull-bill.png's two pieces are. The body
    # is gull-parts.png's redrawn behind: there, as in the reference, the
    # tail hung below the folded primaries as a flap of its own, nearly as
    # long as the wingtips, with a notch between them; a standing gull's
    # primaries lie over its tail, which hardly shows beneath them.
    body = cut(keyed(HERE / 'gull-body-2.png'), ['gull-body', 'gull-head'])['gull-body']
    gull.parts({'gull-body': body}, 'gull-body-2.png', OUT)
    bill = cut(keyed(HERE / 'gull-bill.png'), ['gull-head-upper', 'gull-mandible'])
    gull.parts(bill, 'gull-bill.png', OUT, masks={'gull-mandible': yellow})
    # Placed whole, drawn as two.
    for name, art in head_and_neck(bill['gull-head-upper']).items():
        export(art, OUT, name, gull.on_eye('gull-bill.png'))
    OUTLINES[OUT].pop('gull-head-upper')
    (OUT / 'gull-head-upper.webp').unlink()
    # Edited in place from gull-parts.png, so on its scale. Matched to the
    # standing body by shape: it lost the tail and folded wingtips behind.
    flight = crop(keyed(HERE / 'gull-flight-body.png'))
    gull.placed('gull-flight-body', flight, OUT, gull.on_eye('gull-parts.png'), 1)
    # The tails, drawn at the reference's size; laid at the rump by hand.
    tails = cut(keyed(HERE / 'gull-flight-parts.png'), [None, 'gull-tail', 'gull-tail-fanned'])
    for name in ['gull-tail', 'gull-tail-fanned']:
        gull.placed(name, tails[name], OUT, gull.on_eye('gull-standing.png'), 1, None)
    wings = cut(keyed(HERE / 'gull-wings.png'), WINGS)
    # The underside's arm redrawn as the inner half of one wing, its
    # secondaries hanging back to the trailing edge (gull-arm-under-2.png):
    # narrower than the upper side, it is widened to its box with clear
    # pixels behind, so its leading edge lies on the upper side's.
    under = crop(keyed(HERE / 'gull-arm-under-2.png'))
    wide = round(wings['gull-arm'].shape[1] * WING_LENGTH['gull-arm'] / wings['gull-arm'].shape[0] * under.shape[0] / WING_LENGTH['gull-arm-under'])
    wings['gull-arm-under'] = np.pad(under, ((0, 0), (max(0, wide - under.shape[1]), 0), (0, 0)))
    for name, art in wings.items():
        scale = WING_LENGTH[name] * RES / art.shape[0]
        if name.startswith('gull-arm'):
            art = wristed(art, PAST, RES / scale)
        w, h = export(art, OUT, name, scale)
        print(f'{name}: {gull.units((w, h))}')
    limbs = cut(keyed(HERE / 'gull-limbs-3.png'), LIMBS)
    for name, thick in [('gull-drumstick', DRUMSTICK), ('gull-tarsus', TARSUS)]:
        gull.bar(name, limbs[name], OUT, thick)
    length, heel = TOES
    per_unit = limbs['gull-toes'].shape[1] / length
    knob = (KNOB * per_unit, KNOB_LINE * per_unit)
    gull.foot('gull-toes', knobbed(limbs['gull-toes'], heel, *knob), OUT, length, heel)
    curled = limbs['gull-toes-curled']
    gull.foot('gull-toes-curled', knobbed(curled, CURLED, *knob), OUT, curled.shape[1] / per_unit, CURLED)

    write_outlines(OUT, 'design-docs/seaside/export.py')

if __name__ == '__main__':
    main()
