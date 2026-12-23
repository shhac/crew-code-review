// An animal built on a skeleton, drawn: a pose's joints placed (FK, then
// each limb's constraint), every piece hung from its attachment, and the
// pieces' draws laid out as piece layers in z order. The order is worked
// out once for each set of z overrides a pose uses and kept, so from frame
// to frame every draw keeps its paint slot and only its matrix, opacity
// and visibility change; nodes move only when a pose changes the order.
import { degrees } from '../../math';
import type { Point } from '../../pointer';
import { hingedLegOf, INTERTARSAL } from '../bird';
import type { Limb } from '../gait';
import { bone, type Layer, type RigPose } from '../rig';
import { angleOf, applied, IDENTITY, inverse, linear, product, rotate, scale, translate, type Affine } from './affine';
import { frames, local } from './forward';
import { STRAIGHT } from './hinge';
import { ownedBy, ownedFrames, ownedPoints, solveLimb, standing } from './limbs';
import type { Art, Attachment, Body, Draw, Goal, Handle, HingedLeg, JointSpec, LimbSpec, Piece, PosedBone, PosedHinges, PosedJoint, PosedLimb, PoseSpec, Role, Shown, Skeleton } from './types';

type PieceLayer = Extract<Layer, { kind: 'piece' }>;

const sideCode = (side: 'near' | 'far') => (side === 'far' ? 1 : 0);
// A joint's code from what it is (lab/skeleton.ts's codes), never from what
// a pose happens to draw.
export function codeOf(role: Role): string {
  switch (role.part) {
    case 'spine': return `SJ${role.index}`;
    case 'limb': return `L${2 * role.pair + sideCode(role.side)}J${role.index}`;
    case 'head': return `HJ${role.index}`;
    case 'wing': return `W${sideCode(role.side)}J${role.index}`;
    case 'other': return `OJ${role.index}`;
  }
}
const farRole = (role: Role) => (role.part === 'limb' || role.part === 'wing') && role.side === 'far';

const direction = (from: Point, to: Point) => degrees(Math.atan2(to.y - from.y, to.x - from.x));
const apart = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

// What a skeleton has at rest, worked out once: each joint's rest point
// (an owned one's from its limb's standing solve) and each limb standing.
// A limb's foot and its toes' tip have frames of their own turned by the
// paw they stand at (`turns`), as a foot's box is turned from its heel.
type Rest = { points: ReadonlyMap<string, Point>; limbs: ReadonlyMap<string, Limb>; turns: ReadonlyMap<string, number> };
// The hinges a leg was posed with, for the laws: its paw's limits as turns
// from the shin. A sole's long foot of two bones (its `ball`) is read as a
// toe walker's bone up from the toes: its hinge turns the whole foot, the
// long foot running from the heel at its own angle to the ball.
function hingesOf(leg: HingedLeg, goal: Goal): PosedHinges {
  const stands = goal.kind === 'plant' || goal.kind === 'reach' ? goal : undefined;
  const on = stands?.walksOn ?? leg.walksOn;
  const ball = on?.kind === 'sole' ? on.ball : undefined;
  const rest = (leg.paw.rest ?? 0) + (ball ? degrees(Math.atan2(ball.y, ball.x)) : 0);
  const { planted } = leg.paw;
  return {
    side: stands?.side ?? leg.side, knee: leg.knee ?? STRAIGHT, paw: { min: rest + leg.paw.limits.min, max: rest + leg.paw.limits.max },
    ...(planted ? { planted: { min: rest + planted.min, max: rest + planted.max } } : {}),
    toes: on?.kind === 'toes' || !!ball,
  };
}

const rests = new WeakMap<Skeleton, Rest>();
function restOf(skeleton: Skeleton): Rest {
  const had = rests.get(skeleton);
  if (had) return had;
  const owned = ownedBy(skeleton);
  const misplaced = skeleton.joints.filter((j) => !!j.derived !== owned.has(j.id)).map((j) => j.id);
  if (misplaced.length) throw new Error(`skeleton: derived joints must be the limbs' own: ${misplaced.join(', ')}`);
  const points = new Map(skeleton.joints.map((j) => [j.id, j.at]));
  const limbs = new Map(skeleton.limbs.map((limb) => {
    const root = points.get(limb.joints.root);
    if (!root) throw new Error(`skeleton: ${limb.id} has no root ${limb.joints.root}`);
    const stood = standing(limb, root);
    ownedPoints(skeleton, limb, stood, stood).forEach((p, id) => points.set(id, p));
    return [limb.id, stood];
  }));
  const turns = new Map(skeleton.limbs.flatMap((limb) => {
    const paw = limbs.get(limb.id)?.paw ?? 0;
    return [limb.joints.end, ...(limb.joints.tip ? [limb.joints.tip] : [])].map((id) => [id, paw] as const);
  }));
  const rest = { points, limbs, turns };
  rests.set(skeleton, rest);
  return rest;
}

const UNWRAP = (a: number, from: number) => from + ((((a - from + 180) % 360) + 360) % 360) - 180;

// What a trailing joint turns by: as it did `lag` ms ago (with a spring,
// blended over four such moments, each `spring` times the weight of the one
// after it), from the pose evaluated then, its own `since` moved back too.
function trailing(skeleton: Skeleton, poseAt: (now: number) => PoseSpec, now: number): (j: JointSpec) => Affine | null {
  const past = new Map<number, ReadonlyMap<string, Affine>>();
  const at = (t: number) => {
    const had = past.get(t);
    if (had) return had;
    const world = frames(skeleton, poseAt(t)).world;
    past.set(t, world);
    return world;
  };
  return (j) => {
    if (!j.trail) return null;
    const { lag, spring } = j.trail;
    const moments = (spring ? [1, 2, 3, 4] : [1]).map((k) => at(now - lag * k).get(j.id));
    const [first] = moments;
    if (!first) return null;
    if (!spring) return linear(first);
    const angles = moments.map((m) => UNWRAP(m ? angleOf(m) : angleOf(first), angleOf(first)));
    const weights = angles.map((_, k) => spring ** k);
    const blended = angles.reduce((sum, a, k) => sum + a * weights[k], 0) / weights.reduce((a, b) => a + b, 0);
    return product(rotate(blended - angleOf(first)), linear(first));
  };
}

// Each draw (and each shape) in paint order, by its piece and its place in
// it: draws keep the order they are declared in within a z, shapes after
// the pieces' draws.
type Slot = { piece: number; draw: number } | { shape: number };
const orders = new WeakMap<Body, Map<string, readonly Slot[]>>();
function orderOf(body: Body, z: PoseSpec['z']): readonly Slot[] {
  const known = orders.get(body) ?? new Map<string, readonly Slot[]>();
  orders.set(body, known);
  const key = JSON.stringify(Object.entries(z).sort(([a], [b]) => a.localeCompare(b)));
  const had = known.get(key);
  if (had) return had;
  const all = [
    ...body.pieces.flatMap((p, piece) => p.draws.map((d, draw) => ({ slot: { piece, draw }, id: d.id, z: z[d.id] ?? d.z }))),
    ...(body.shapes ?? []).map((s, shape) => ({ slot: { shape }, id: s.id, z: z[s.id] ?? s.z })),
  ];
  const ids = all.map((d) => d.id);
  const unknown = Object.keys(z).filter((id) => !ids.includes(id));
  if (unknown.length) throw new Error(`skeleton: no draw ${unknown.join(', ')} to move`);
  if (new Set(ids).size !== ids.length) throw new Error('skeleton: two draws share an id');
  const order = all.map((d, i) => ({ ...d, i })).sort((a, b) => a.z - b.z || a.i - b.i).map(({ slot }) => slot);
  known.set(key, order);
  return order;
}

type Posed = { frame: (id: string) => Affine; point: (id: string) => Point; rest: (id: string) => Point; turn: (id: string) => number; handle: (h: Handle) => Point };

// A sheared span's matrix, from its art onto its hanging joint's rest
// space: what lies across the art's axis at `held` along it stays put, and
// what lies further along leans with the target, x carried along the axis
// by a share of the way from art.to to `to` as far as it is along it.
function leaning(art: { from: Point; to: Point }, from: Point, to: Point, held: number): Affine {
  const length = apart(art.from, art.to);
  const along = { x: (art.to.x - art.from.x) / length, y: (art.to.y - art.from.y) / length };
  const fixed = { x: from.x + held * along.x, y: from.y + held * along.y };
  const was = { x: art.from.x + held * along.x, y: art.from.y + held * along.y };
  const d = { x: (to.x - fixed.x) / (length - held) - along.x, y: (to.y - fixed.y) / (length - held) - along.y };
  const lean: Affine = [1 + d.x * along.x, d.y * along.x, d.x * along.y, 1 + d.y * along.y, 0, 0];
  return product(translate(fixed.x, fixed.y), lean, translate(-was.x, -was.y));
}

// Where an attachment puts its art: the matrix from the art's own space (rest
// space, or a joint's own frame, or a bar's), and the point its extra pose
// turns about. A bar's box is bone()'s, for its draw.
type Placing = { matrix: Affine; anchor: Point; box?: (draw: Draw) => { x: number; y: number; width: number; height: number } };
function placing(at: Attachment, posed: Posed): Placing {
  switch (at.kind) {
    case 'joint': {
      const frame = posed.frame(at.to);
      const rest = posed.rest(at.to);
      if (!at.local) return { matrix: frame, anchor: rest };
      const turn = posed.turn(at.to);
      return { matrix: turn ? product(frame, translate(rest.x, rest.y), rotate(turn)) : product(frame, translate(rest.x, rest.y)), anchor: { x: 0, y: 0 } };
    }
    case 'bone': {
      const [from, to, wasFrom, wasTo] = [posed.point(at.from), posed.point(at.to), posed.rest(at.from), posed.rest(at.to)];
      return { matrix: product(translate(from.x, from.y), rotate(direction(from, to) - direction(wasFrom, wasTo)), translate(-wasFrom.x, -wasFrom.y)), anchor: wasFrom };
    }
    case 'span': {
      // Worked in the rest space of the joint it hangs from, as a part drawn
      // in that joint's group is, so whatever that frame does (a breath)
      // does the same to it.
      const on = typeof at.from === 'string' ? at.from : at.from.on;
      const base = posed.frame(on);
      const from = typeof at.from === 'string' ? posed.rest(at.from) : at.from.at;
      const to = applied(inverse(base), posed.handle(at.to));
      const held = at.fixed ?? 0;
      if (at.sheared) return { matrix: product(base, leaning(at.art, from, to, held)), anchor: at.art.from };
      const stretch = (apart(from, to) - held) / (apart(at.art.from, at.art.to) - held);
      const matrix = product(
        base, translate(from.x, from.y), rotate(direction(from, to)), translate(held, 0), scale(stretch, 1), translate(-held, 0),
        rotate(-direction(at.art.from, at.art.to)), translate(-at.art.from.x, -at.art.from.y),
      );
      return { matrix, anchor: at.art.from };
    }
    case 'bar': {
      const [from, to] = [posed.point(at.from), posed.point(at.to)];
      const { held } = at;
      if (held) {
        const box = () => ({ x: -held.length, y: -at.thick / 2, width: held.length + at.thick / 2, height: at.thick });
        return { matrix: product(translate(to.x, to.y), rotate(direction(from, to) + held.turn)), anchor: { x: 0, y: 0 }, box };
      }
      const box = (draw: Draw) => bone(from, to, at.thick, !!draw.flush, at.anchors);
      return { matrix: product(translate(from.x, from.y), rotate(direction(from, to))), anchor: { x: 0, y: 0 }, box };
    }
  }
}

// A piece's art by variant, a bar's with no box of its own.
const artOf = (piece: Piece): readonly [string, Omit<Art, 'box'> & { box?: Art['box'] }][] => Object.entries(piece.art);

// How much of each variant a pose shows: its one (its first where it does
// not say) whole, or a blend's own.
function opacities(piece: Piece, show: Shown | undefined, keys: readonly string[]): Readonly<Record<string, number>> {
  const shown = show === undefined ? { [keys[0]]: 1 } : show === false ? {} : typeof show === 'string' ? { [show]: 1 } : show;
  const missing = Object.keys(shown).filter((k) => !keys.includes(k));
  if (missing.length) throw new Error(`skeleton: ${piece.id} has no ${missing.join(', ')}`);
  return shown;
}

// One draw of a piece: every variant of it, those not shown unseen, each
// mirrored as `mirror` has it.
function paints(piece: Piece, draw: Draw, show: Shown | undefined, place: Placing, leg: boolean, mirror: (seen: Art['seen']) => Affine): PieceLayer[] {
  const variants = artOf(piece);
  const shown = opacities(piece, show, variants.map(([k]) => k));
  return variants.map(([key, art]) => {
    const src = draw.fur ? art.fur : art.src;
    const box = place.box?.(draw) ?? art.box;
    if (src === undefined) throw new Error(`skeleton: ${piece.id} (${key}) has no fur`);
    if (!box) throw new Error(`skeleton: ${piece.id} (${key}) has no box`);
    const opacity = shown[key] ?? 0;
    const partly = opacity > 0 && opacity < 1 ? { opacity } : {};
    const look = piece.hide === 'opacity' ? { opacity } : { hidden: opacity === 0, ...partly };
    const id = variants.length > 1 ? `${draw.id} (${key})` : draw.id;
    return {
      kind: 'piece', id, name: draw.part ?? draw.id, src, box, aspect: piece.at.kind === 'bar' ? 'none' : 'default', matrix: product(mirror(art.seen), place.matrix),
      far: piece.side === 'far' || undefined, ...look, ...(leg ? { leg } : {}), ...(art.outline ? { outline: art.outline } : {}),
    };
  });
}

const corners = (l: PieceLayer): Point[] => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => applied(l.matrix, { x: l.box.x + u * l.box.width, y: l.box.y + v * l.box.height }));
const seenLayer = (l: PieceLayer) => !l.hidden && l.opacity !== 0;

// Each bone coded within its part: along a limb by the joint it leaves (L2B1
// from L2J1), elsewhere in turn.
type BoneCode = Omit<PosedBone, 'length'>;
function boneCodes(skeleton: Skeleton): BoneCode[] {
  const roleOf = (id: string): Role => {
    const joint = skeleton.joints.find((j) => j.id === id);
    if (!joint) throw new Error(`skeleton: no joint ${id}`);
    return joint.role;
  };
  const groupOf = (id: string) => codeOf(roleOf(id)).replace(/J\d+$/, '');
  return skeleton.bones.map((b, i) => {
    const group = groupOf(b.from);
    const role = roleOf(b.from);
    const k = role.part === 'limb' ? role.index : skeleton.bones.slice(0, i).filter((o) => groupOf(o.from) === group).length;
    const far = farRole(role) && farRole(roleOf(b.to));
    return { code: `${group}B${k}`, name: b.name, from: b.from, to: b.to, far, ...(b.stretch ? { stretch: b.stretch } : {}) };
  });
}

// What never changes from frame to frame, worked out once: each bone's
// code, each joint's, which pieces are a limb's (hung on its joints), and
// which hang on each limb's foot.
type Layout = { bones: readonly BoneCode[]; joints: readonly { code: string; far: boolean }[]; legs: readonly boolean[]; feet: readonly (readonly number[])[] };
const layouts = new WeakMap<Body, Layout>();
function layoutOf(body: Body): Layout {
  const had = layouts.get(body);
  if (had) return had;
  const { skeleton } = body;
  const limbJoints = new Set(skeleton.limbs.flatMap(({ joints }) => Object.values(joints)));
  const hungOn = (at: Attachment) => (at.kind === 'joint' ? at.to : typeof at.from === 'string' ? at.from : at.from.on);
  const layout = {
    bones: boneCodes(skeleton),
    joints: skeleton.joints.map((j) => ({ code: codeOf(j.role), far: farRole(j.role) })),
    legs: body.pieces.map((p) => limbJoints.has(hungOn(p.at))),
    feet: skeleton.limbs.map(({ joints: { end, tip } }) => body.pieces.flatMap((p, i) => (p.at.kind === 'joint' && (p.at.to === end || p.at.to === tip) ? [i] : []))),
  };
  layouts.set(body, layout);
  return layout;
}

type SolvedLimb = { limb: LimbSpec; goal: Goal; now: Limb; points: ReturnType<typeof ownedPoints>; frames: ReturnType<typeof ownedFrames> };
// A moment's pose, and where it puts every joint. `steady` and `unsquashed`
// place a joint as it would be with no squash anywhere above it: what a
// bone's length is measured between (a limb's own joints are posed from its
// root, which never takes one).
type Solved = { pose: PoseSpec; posed: Posed; limbs: readonly SolvedLimb[]; steady: (h: Handle) => Point; unsquashed: (id: string) => Point };

const found = <T>(map: ReadonlyMap<string, T>) => (id: string): T => {
  const had = map.get(id);
  if (had === undefined) throw new Error(`skeleton: no joint ${id}`);
  return had;
};

// A limb the pose sets no goal for hangs as it was drawn, or stands.
const restingGoal = (limb: LimbSpec, root: Point): Goal =>
  (limb.solve === 'hinged' && !limb.leg.walksOn ? { kind: 'angles', swing: 0, bend: 0 } : { kind: 'plant', at: { x: root.x + limb.leg.reach, y: limb.ground } });

function solve({ skeleton }: Body, poseAt: (now: number) => PoseSpec, now: number): Solved {
  const pose = poseAt(now);
  const rest = restOf(skeleton);
  const trails = skeleton.joints.some((j) => j.trail);
  const { world, carried } = frames(skeleton, pose, trails ? trailing(skeleton, poseAt, now) : undefined);
  const restAt = found(rest.points);
  const on = (frameOf: (id: string) => Affine | undefined) => (h: Handle): Point => {
    const [id, at] = typeof h === 'string' ? [h, restAt(h)] : [h.on, h.at];
    const m = frameOf(id);
    if (!m) throw new Error(`skeleton: nothing places ${id} yet`);
    return applied(m, at);
  };
  const authored = on((id) => world.get(id));
  const limbs = skeleton.limbs.map((limb): SolvedLimb => {
    const root = authored(limb.joints.root);
    const stood = rest.limbs.get(limb.id);
    if (!stood) throw new Error(`skeleton: ${limb.id} never stood`);
    const goal = pose.limbs[limb.id] ?? restingGoal(limb, root);
    const limbNow = solveLimb(limb, root, goal, authored, angleOf(world.get(limb.joints.root) ?? IDENTITY));
    return { limb, goal, now: limbNow, points: ownedPoints(skeleton, limb, stood, limbNow), frames: ownedFrames(skeleton, limb, stood, limbNow) };
  });
  const frameMap = new Map([...world, ...limbs.flatMap((l) => [...l.frames])]);
  const pointsBy = (placed: ReadonlyMap<string, Affine>) => new Map([...[...placed].map(([id, m]): [string, Point] => [id, applied(m, restAt(id))]), ...limbs.flatMap((l) => [...l.points])]);
  return {
    pose,
    posed: { frame: found(frameMap), point: found(pointsBy(world)), rest: restAt, turn: (id) => rest.turns.get(id) ?? 0, handle: on((id) => frameMap.get(id)) },
    limbs,
    steady: on((id) => carried.get(id) ?? frameMap.get(id)),
    unsquashed: found(pointsBy(carried)),
  };
}

// A picture of a joint foreshortened one way, posed the other: its joint's
// frame with the foreshortening's sign turned back, the joint's own frame
// mirrored across its line (where it sits, along its parent's axis).
function mirrored(skeleton: Skeleton, { pose, posed }: Solved, seen: Art['seen']): Affine {
  const f = seen ? pose.joints[seen.from]?.foreshorten ?? 1 : 1;
  if (!seen || Math.sign(f) !== -seen.sign) return IDENTITY;
  const joint = skeleton.joints.find((j) => j.id === seen.from);
  if (!joint) throw new Error(`skeleton: no joint ${seen.from}`);
  const p = pose.joints[seen.from] ?? {};
  const above = product(posed.frame(seen.from), inverse(local(joint, p)));
  const at = { x: joint.at.x + (p.shift?.x ?? 0), y: joint.at.y + (p.shift?.y ?? 0) };
  return product(above, translate(at.x, at.y), scale(1, -1), translate(-at.x, -at.y), inverse(above));
}

// Every draw's layers in z order, each a piece's (by its place in the body)
// or a shape's; and where each piece was put.
type Painted = { placings: readonly Placing[]; slots: readonly { piece?: number; layers: readonly Layer[] }[] };
function paint(body: Body, solved: Solved, now: number, seed: number): Painted {
  const { pose, posed, limbs } = solved;
  const placings = body.pieces.map((piece) => {
    const place = placing(piece.at, posed);
    const extra = piece.extra?.(now, seed);
    return extra ? { ...place, matrix: product(place.matrix, local({ at: place.anchor }, extra)) } : place;
  });
  const { legs } = layoutOf(body);
  const limbOf = (id: string): Limb => {
    const posedLimb = limbs.find((l) => l.limb.id === id);
    if (!posedLimb) throw new Error(`skeleton: no limb ${id}`);
    return posedLimb.now;
  };
  const slots = orderOf(body, pose.z).map((slot) => {
    if ('shape' in slot) {
      const shape = (body.shapes ?? [])[slot.shape];
      const matrix = posed.frame(shape.on);
      const drawn = pose.shapes?.[shape.id] ?? [];
      const layers = typeof drawn === 'function' ? drawn({ limb: limbOf, local: (p) => applied(inverse(matrix), p) }) : drawn;
      const frame: Layer = { kind: 'frame', id: shape.id, matrix, layers };
      return { layers: [frame] };
    }
    const p = body.pieces[slot.piece];
    return { piece: slot.piece, layers: paints(p, p.draws[slot.draw], pose.show[p.id], placings[slot.piece], legs[slot.piece], (seen) => mirrored(body.skeleton, solved, seen)) };
  });
  return { placings, slots };
}

// A toes' tip is the far corner of its foot's picture under the sole, as
// the flat foot stands at rest; where the foot shows another picture (its
// toes drawn together), that one's.
function otherTips(body: Body, pose: PoseSpec, placings: readonly Placing[]): ReadonlyMap<string, Point> {
  const { feet } = layoutOf(body);
  return new Map(body.skeleton.limbs.flatMap((limb, n) => {
    const { tip } = limb.joints;
    const shownOther = feet[n].flatMap((i) => {
      const piece = body.pieces[i];
      const variants = artOf(piece);
      const shown = pose.show[piece.id];
      const art = variants.find(([key]) => key === shown)?.[1];
      return shown && art?.box && shown !== variants[0][0] ? [{ box: art.box, matrix: placings[i].matrix }] : [];
    })[0];
    if (!tip || !shownOther) return [];
    const { box, matrix } = shownOther;
    return [[tip, applied(matrix, { x: box.x + box.width, y: box.y + box.height })] as const];
  }));
}

// A limb as posed, `feet` the pieces hung on its foot. How low it reaches is
// its foot's pictures' as seen, or the foot itself where nothing is hung on
// it. By their boxes, not their art: a box's bottom is the sole a rig stands
// on the ledge.
function posedLimb({ limb, goal, now: l }: SolvedLimb, feet: readonly number[], { slots }: Painted): PosedLimb {
  const onFoot = slots.flatMap(({ piece, layers: drawn }) => (piece !== undefined && feet.includes(piece) ? drawn.flatMap((d) => (d.kind === 'piece' && seenLayer(d) ? [d] : [])) : []));
  const sole = onFoot.length ? Math.max(...onFoot.flatMap(corners).map((c) => c.y)) : l.foot.y;
  const stepping = goal.kind === 'plant' || goal.kind === 'reach';
  const bird = limb.solve === 'bird' ? { intertarsal: INTERTARSAL, ...(stepping ? { hinges: hingesOf(hingedLegOf(limb.leg), goal) } : {}) } : {};
  const joints = limb.solve === 'hinged' ? { hinges: hingesOf(limb.leg, goal) } : bird;
  const held = stepping && goal.contact === 0;
  return { id: limb.id, code: `L${2 * limb.pair + sideCode(limb.side)}`, limb: l, fore: limb.pair === 0, sole, ...joints, ...(goal.kind === 'air' || held ? { inAir: true } : {}) };
}

// What the lab and the tests read of the pose: its marks, and its joints,
// bones and limbs.
function report(body: Body, { pose, posed, limbs, steady, unsquashed }: Solved, painted: Painted): Pick<RigPose, 'guides' | 'skeleton'> {
  const layout = layoutOf(body);
  const tips = otherTips(body, pose, painted.placings);
  const joints: PosedJoint[] = body.skeleton.joints.map((j, i) => ({
    id: j.id, code: layout.joints[i].code, name: j.name, at: tips.get(j.id) ?? posed.point(j.id), derived: !!j.derived, far: layout.joints[i].far, parent: j.parent,
    angle: pose.joints[j.id]?.angle ?? 0, ...(j.limits ? { limits: j.limits } : {}),
  }));
  return {
    guides: [{ name: body.stands ?? 'stands here', at: body.frame.anchor }, ...(body.guides?.map((g) => ({ name: g.name, at: (g.unsquashed ? steady : posed.handle)(g.at) })) ?? joints.map((j) => ({ name: j.name, at: j.at })))],
    skeleton: {
      joints, bones: layout.bones.map((b) => ({ ...b, length: apart(unsquashed(b.from), unsquashed(b.to)) })),
      limbs: limbs.map((l, n) => posedLimb(l, layout.feet[n], painted)), ...(body.titles ? { titles: body.titles } : {}),
    },
  };
}

// The animal drawn as `poseAt` has it at `now` (and, for a trailing joint,
// a moment before).
export function compose(body: Body, poseAt: (now: number) => PoseSpec, now: number, seed = 0): RigPose {
  const solved = solve(body, poseAt, now);
  const painted = paint(body, solved, now, seed);
  return { ...body.frame, layers: painted.slots.flatMap((s) => s.layers), ...report(body, solved, painted) };
}
