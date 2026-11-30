"""Per-body physics checks on the scene's 4D state (object boxes over time, recorded by probe.py).

Only visible meshes whose centre travels more than 30% of their own size count as moving bodies. A moving body
is flagged when it
  rise         climbs, after starting to move, above its starting height by more than half its own height
               and 2% of the scene height (a passive body cannot gain potential energy without a driver);
  jump         covers more than 60% of its whole path in one sample interval and more than twice its own
               size (it pops to a new place instead of travelling there);
  hover        comes to rest with nothing under it reaching its bottom (within 2% of the scene height);
  spontaneous  starts to move after the first onset with no earlier-moving body within contact distance
               (3% of the scene diagonal) at that moment;
  penetrate    passes into another object: the two oriented boxes come to overlap, by the separating-axis
               depth, more than 30% of the thinner one's thickness for two or more consecutive samples, when
               they did not overlap at the start and are not a parent and child or siblings.
Quantities are relative to the scene's own size.
"""
import numpy as np


def tracks(timeline):
    samples = [s for s in timeline["samples"] if s.get("state")]
    if not samples or not samples[0]["state"]["objects"]:
        return None
    first = samples[0]["state"]["objects"]
    index = {o["key"]: i for i, o in enumerate(first)}
    parent = np.array([o["parent"] for o in first])
    n, m = len(first), len(samples)
    lo, hi = np.full((m, n, 3), np.nan), np.full((m, n, 3), np.nan)
    visible = np.zeros((m, n), bool)
    for f, s in enumerate(samples):
        for o in s["state"]["objects"]:
            i = index.get(o["key"])
            if i is not None:
                lo[f, i], hi[f, i] = o["min"], o["max"]
                visible[f, i] = o.get("visible", True)
    lo, hi = _fill(lo), _fill(hi)
    return np.array([s["t"] for s in samples]), lo, hi, parent, visible


def obbs(timeline):
    """World centres and half-axis vectors (rows) of each unit's oriented box per sample, and the unit keys, in
    the order tracks() uses; None when the probe did not record oriented boxes."""
    samples = [s for s in timeline["samples"] if s.get("state")]
    first = samples[0]["state"]["objects"] if samples else []
    if not first or "obb" not in first[0]:
        return None
    index = {o["key"]: i for i, o in enumerate(first)}
    n, m = len(first), len(samples)
    centre, axes = np.full((m, n, 3), np.nan), np.full((m, n, 3, 3), np.nan)
    for f, s in enumerate(samples):
        for o in s["state"]["objects"]:
            i = index.get(o["key"])
            if i is not None and o.get("obb"):
                mat = np.array(o["obb"]["m"], float).reshape(4, 4).T   # three.js stores column-major
                centre[f, i] = mat[:3, :3] @ np.array(o["obb"]["c"]) + mat[:3, 3]
                axes[f, i] = (mat[:3, :3] * np.array(o["obb"]["h"])).T
    return _fill(centre), _fill(axes), [o["key"] for o in first]


def depth(ca, aa, cb, ab):
    """Separating-axis overlap depth of two oriented boxes (0 when they are apart)."""
    cand = list(aa) + list(ab) + [np.cross(u, v) for u in aa for v in ab]
    d, best = cb - ca, np.inf
    for axis in cand:
        norm = np.linalg.norm(axis)
        if not np.isfinite(norm) or norm < 1e-9:
            continue
        axis = axis / norm
        overlap = np.abs(aa @ axis).sum() + np.abs(ab @ axis).sum() - abs(d @ axis)
        if overlap <= 0:
            return 0.0
        best = min(best, overlap)
    return 0.0 if best == np.inf else float(best)


def _fill(a):
    """Carries the last known box forward (and the first one back) over samples where a mesh is missing."""
    for f in range(1, len(a)):
        a[f] = np.where(np.isnan(a[f]), a[f - 1], a[f])
    for f in range(len(a) - 2, -1, -1):
        a[f] = np.where(np.isnan(a[f]), a[f + 1], a[f])
    return a


def bodies(timeline, penetration=False):
    """Per moving body: its onset time, centre at onset and which checks it fails (None if nothing moves).
    With penetration, oriented-box interpenetration is checked too (flag "penetrate", with the time and
    centre of the first deep overlap and the other object's centre)."""
    got = tracks(timeline)
    if got is None:
        return None
    t, lo, hi, parent, visible = got
    ob = None
    if penetration:
        o = obbs(timeline)
        if o is not None:
            ob = (o[0], o[1], t); keys = o[2]
    scene_lo, scene_hi = np.nanmin(lo, axis=(0, 1)), np.nanmax(hi, axis=(0, 1))
    diag = float(np.linalg.norm(scene_hi - scene_lo)) or 1.0
    height = float(scene_hi[1] - scene_lo[1]) or 1.0
    volume = float(np.prod(scene_hi - scene_lo)) or 1.0
    env = np.nan_to_num(np.prod(hi[0] - lo[0], axis=1)) >= 0.3 * volume
    corner = np.nan_to_num(np.maximum(np.linalg.norm(lo - lo[0], axis=2), np.linalg.norm(hi - hi[0], axis=2)))
    size = np.nan_to_num(np.linalg.norm(hi[0] - lo[0], axis=1))
    moved = corner > np.maximum(np.minimum(0.02 * diag, 0.25 * size), 0.002 * diag)
    moved[:, env] = False
    centre = (lo + hi) / 2
    travel = np.nan_to_num(np.nanmax(np.linalg.norm(centre - centre[0], axis=2), axis=0))
    moved[:, ~(visible.any(axis=0) & (travel > 0.3 * size))] = False
    moving = np.where(moved.any(axis=0))[0]
    if not len(moving):
        return []
    onset = {i: int(np.argmax(moved[:, i])) for i in moving}
    first_onset = min(onset.values())

    def gap(f, i, j):
        g = np.maximum(0, np.maximum(lo[f, j] - hi[f, i], lo[f, i] - hi[f, j]))
        return float(np.linalg.norm(np.nan_to_num(g, nan=1e9)))

    def supported(f, i):
        """Some other mesh under the body reaches its bottom (a table top, a rail it sits in, a room box)."""
        b, eps = lo[f, i, 1], 0.02 * height
        if b - scene_lo[1] <= eps:
            return True
        for j in range(lo.shape[1]):
            if j == i or not (min(hi[f, i, 0], hi[f, j, 0]) > max(lo[f, i, 0], lo[f, j, 0])
                              and min(hi[f, i, 2], hi[f, j, 2]) > max(lo[f, i, 2], lo[f, j, 2])):
                continue
            if hi[f, j, 1] >= b - eps and lo[f, j, 1] <= b + eps:
                return True
        return False

    out = []
    for i in moving:
        o = onset[i]
        flags = set()
        own_h = float(hi[0, i, 1] - lo[0, i, 1])
        if np.nanmax(lo[o:, i, 1]) - lo[0, i, 1] > max(0.5 * own_h, 0.02 * height):
            flags.add("rise")
        steps = np.linalg.norm(np.diff(centre[:, i], axis=0), axis=1)
        total = float(np.nansum(steps))
        if total > 0.05 * diag and np.nanmax(steps) > 0.6 * total and np.nanmax(steps) > 2 * size[i]:
            flags.add("jump")
        rest = np.nanmax(np.linalg.norm(centre[-4:, i] - centre[-1, i], axis=1)) < 0.005 * diag
        if rest and not supported(len(t) - 1, i):
            flags.add("hover")
        if o > first_onset:
            earlier = [j for j in moving if onset[j] < o]
            if not any(gap(f, i, j) < 0.03 * diag for j in earlier for f in (max(0, o - 1), o)):
                flags.add("spontaneous")
        row = {"onset": float(t[o]), "centre": np.round(centre[o, i], 2).tolist(), "later": o > first_onset}
        if penetration and ob is not None:
            hit = _penetrates(i, ob, lo, hi, parent, env, keys)
            if hit:
                flags.add("penetrate"); row["penetrate"] = hit
        row["flags"] = sorted(flags)
        out.append(row)
    return out


def _penetrates(i, ob, lo, hi, parent, env, keys):
    """First deep, lasting interpenetration of body i with an unrelated object, or None."""
    oc, oa, t = ob
    thick = lambda f, j: 2 * float(np.min(np.linalg.norm(oa[f, j], axis=1)))
    run = 0
    for f in range(len(t)):
        aabb = np.all((lo[f] <= hi[f, i] + 1e-9) & (hi[f] >= lo[f, i] - 1e-9), axis=1)
        found = None
        for j in np.where(aabb)[0]:
            if j == i or env[j] or parent[j] == parent[i] or parent[j] == keys[i] or parent[i] == keys[j]:
                continue
            limit = 0.3 * min(thick(f, i), thick(f, j))
            if limit <= 0 or depth(oc[0, i], oa[0, i], oc[0, j], oa[0, j]) > limit:
                continue
            if depth(oc[f, i], oa[f, i], oc[f, j], oa[f, j]) > limit:
                found = (float(t[f]), np.round(oc[f, j], 2).tolist())
                break
        run = run + 1 if found else 0
        if found and run == 1:
            first = found
        if run >= 2:
            return {"time": first[0], "other": first[1]}
    return None
