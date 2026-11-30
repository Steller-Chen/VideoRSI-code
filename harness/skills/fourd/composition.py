"""Shot checks on the scene's 4D state: camera pose, objects' oriented boxes and screen boxes.

  roll        largest camera roll (degrees) after the first second (a level horizon is 0)
  clip        fraction of samples with the camera inside an object's oriented box
  below_floor fraction of samples with the camera below the floor level
  empty_end   fraction of the last second's frames where objects cover less than 5% of the frame
  crowd_end   fraction of the last second's frames where one object covers more than 70% of the frame
legibility() reports moving bodies the video generator would lose and the camera's image motion.
"""
import numpy as np

from .physics import obbs, tracks


def composition(timeline):
    samples = [s for s in timeline["samples"] if s.get("state")]
    cams = [s["state"].get("camera") for s in samples]
    if not samples or not all(cams):
        return None
    t = np.array([s["t"] for s in samples])
    got = tracks(timeline)
    _, lo, hi, parent, visible = got
    scene_lo, scene_hi = np.nanmin(lo, axis=(0, 1)), np.nanmax(hi, axis=(0, 1))
    diag = float(np.linalg.norm(scene_hi - scene_lo)) or 1.0
    volume = float(np.prod(scene_hi - scene_lo)) or 1.0
    env = np.nan_to_num(np.prod(hi[0] - lo[0], axis=1)) >= 0.3 * volume
    out = {}

    # Roll: the world up projected onto the image plane, against the camera's up.
    if all("up" in c for c in cams):
        rolls = []
        for c in cams:
            d, u = np.array(c["direction"]), np.array(c["up"])
            w = np.array([0.0, 1.0, 0.0]) - d * d[1]          # world up minus its component along the view
            if np.linalg.norm(w) < 0.2:                       # looking almost straight up or down: no horizon
                rolls.append(0.0)
                continue
            w /= np.linalg.norm(w)
            rolls.append(float(np.degrees(np.arccos(np.clip(u @ w, -1, 1)))))
        late = [r for r, ti in zip(rolls, t) if ti >= 1.0]
        out["roll"] = round(max(late or rolls), 1)
    else:
        out["roll"] = None

    # Clip: camera inside (or touching) an object's oriented box.
    ob = obbs(timeline)
    if ob is not None:
        oc, oa, _ = ob
        hits = 0
        for f, c in enumerate(cams):
            p = np.array(c["position"])
            inside = False
            for j in np.where(~env)[0]:
                axes = oa[f, j]
                half = np.linalg.norm(axes, axis=1)
                if not np.all(np.isfinite(half)) or np.any(half <= 0):
                    continue
                local = np.abs((p - oc[f, j]) @ (axes / half[:, None]).T)
                if np.all(local <= half + 0.002 * diag):   # inside (a large ground box would swallow a wider margin)
                    inside = True
                    break
            hits += inside
        out["clip"] = round(hits / len(cams), 3)
    else:
        out["clip"] = None

    # Below floor: the camera under the top of the largest thin horizontal slab (the floor or ground), e.g. sunk
    # into a pool basin or below a stage, where the frame shows walls and nothing of the scene.
    ext = hi[0] - lo[0]
    slab = [j for j in range(lo.shape[1]) if np.all(np.isfinite(ext[j])) and ext[j, 1] < 0.05 * max(ext[j, 0], ext[j, 2])]
    start_y = cams[0]["position"][1]
    slab = [j for j in slab if hi[0, j, 1] < start_y]   # ceilings and skylights above the opening shot are not floors
    if slab:
        # The floor level: the area-weighted median of the slab tops below the opening camera.
        order = sorted(slab, key=lambda j: hi[0, j, 1])
        area = np.array([ext[j, 0] * ext[j, 2] for j in order])
        floor_y = hi[0, order[int(np.searchsorted(np.cumsum(area), area.sum() / 2))], 1]
        below = [c["position"][1] < floor_y - 0.005 * diag for c in cams]
        out["below_floor"] = round(sum(below) / len(below), 3)
    else:
        out["below_floor"] = 0.0

    # End shot: screen coverage by non-environment objects in the last second.
    end = [f for f, ti in enumerate(t) if ti >= t[-1] - 1.0]
    empty = crowd = 0
    largest = []
    keys = [o["key"] for o in samples[0]["state"]["objects"]]
    envkeys = {k for k, e in zip(keys, env) if e}
    for f in end:
        areas = []
        for o in samples[f]["state"]["objects"]:
            s = o.get("screen")
            if s and o["key"] not in envkeys and o.get("visible", True):
                areas.append((s[2] - s[0]) * (s[3] - s[1]) / 4)
        cover = min(1.0, sum(areas))
        empty += cover < 0.05
        crowd += max(areas or [0]) > 0.7
        largest.append(max(areas or [0]))
    out["empty_end"] = round(empty / max(1, len(end)), 3)
    out["crowd_end"] = round(crowd / max(1, len(end)), 3)
    out["largest_end"] = round(float(np.mean(largest)) if largest else 0.0, 3)
    return out


LEGIBLE_PATH = 0.05      # screen path, relative to the camera's own image motion, in frame widths
LEGIBLE_AREA = 0.002     # median screen area while moving, as a fraction of the frame
LEGIBLE_SHARE = 0.5      # fraction of the motion during which the body is on screen
CAMERA_PATH = 0.3        # image motion caused by the camera over the clip, in frame widths, for full credit


def legibility(timeline):
    """Motion legibility from the screen-space motion in the 4D state: the video generator keeps motion only
    if it is large and long enough on screen. Each sample gives every object's projected box; the camera's own
    image motion is the median motion of the static, visible objects. For each moving body it measures, from
    its onset to its last movement, the share of samples on screen, the median screen area and the screen
    path relative to the camera's image motion; a body is legible when all three pass."""
    samples = [s for s in timeline["samples"] if s.get("state")]
    got = tracks(timeline)
    if not samples or got is None:
        return None
    t, lo, hi, parent, visible = got
    m, n = lo.shape[:2]
    keys = [o["key"] for o in samples[0]["state"]["objects"]]
    index = {k: i for i, k in enumerate(keys)}
    scr = np.full((m, n, 4), np.nan)
    for f, s in enumerate(samples):
        for o in s["state"]["objects"]:
            i = index.get(o["key"])
            if i is not None and o.get("screen") and o.get("visible", True):
                scr[f, i] = o["screen"]
    centre = np.stack([(scr[..., 0] + scr[..., 2]) / 4, (scr[..., 1] + scr[..., 3]) / 4], axis=-1)  # frame widths
    area = (scr[..., 2] - scr[..., 0]) * (scr[..., 3] - scr[..., 1]) / 4
    scene_lo, scene_hi = np.nanmin(lo, axis=(0, 1)), np.nanmax(hi, axis=(0, 1))
    diag = float(np.linalg.norm(scene_hi - scene_lo)) or 1.0
    volume = float(np.prod(scene_hi - scene_lo)) or 1.0
    env = np.nan_to_num(np.prod(hi[0] - lo[0], axis=1)) >= 0.3 * volume
    corner = np.nan_to_num(np.maximum(np.linalg.norm(lo - lo[0], axis=2), np.linalg.norm(hi - hi[0], axis=2)))
    size = np.nan_to_num(np.linalg.norm(hi[0] - lo[0], axis=1))
    moved = corner > np.maximum(np.minimum(0.02 * diag, 0.25 * size), 0.002 * diag)
    moved[:, env] = False
    wc = (lo + hi) / 2
    travel = np.nan_to_num(np.nanmax(np.linalg.norm(wc - wc[0], axis=2), axis=0))
    moved[:, ~(visible.any(axis=0) & (travel > 0.3 * size))] = False
    moving = np.where(moved.any(axis=0))[0]
    static = np.where(~moved.any(axis=0) & ~env)[0]
    step = np.diff(centre, axis=0)                                   # (m-1, n, 2)
    bg = np.array([np.nanmedian(step[f, static], axis=0) if np.isfinite(step[f, static]).any() else [0.0, 0.0]
                   for f in range(m - 1)]) if len(static) else np.zeros((m - 1, 2))
    bg = np.nan_to_num(bg)
    cam_path = float(np.sum(np.linalg.norm(bg, axis=1)))
    legible, illegible = 0, []
    for i in moving:
        frames = np.where(moved[:, i])[0]
        a, b = int(frames[0]), int(frames[-1])
        span = range(max(0, a - 1), b + 1)
        on = [f for f in span if np.isfinite(centre[f, i]).all()]
        share = len(on) / max(1, len(span))
        med_area = float(np.nanmedian(area[on, i])) if on else 0.0
        rel = [np.linalg.norm(step[f, i] - bg[f]) for f in range(max(0, a - 1), b) if np.isfinite(step[f, i]).all()]
        path = float(np.sum(rel)) if rel else 0.0
        ok = share >= LEGIBLE_SHARE and med_area >= LEGIBLE_AREA and path >= LEGIBLE_PATH
        legible += ok
        if not ok:
            why = ("off screen for most of its motion" if share < LEGIBLE_SHARE else
                   "too small on screen" if med_area < LEGIBLE_AREA else "moves too little on screen")
            illegible.append({"onset": float(t[a]), "centre": np.round(wc[a, i], 2).tolist(), "why": why})
    return {"moving": int(len(moving)), "legible": int(legible), "illegible": illegible,
            "obj": round(legible / len(moving), 3) if len(moving) else None,
            "cam_path": round(cam_path, 3), "cam": round(min(1.0, cam_path / CAMERA_PATH), 3)}
