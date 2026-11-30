"""4D self-check of the current scene (run from the workspace: python skills/verify4d.py).

Steps the scene through reconstruction.seek() every quarter second and reports
what it measures on the scene's exact 4D state:
  PHYSICS  moving bodies no passive rigid body could be: rises, jumps, rests in air, starts alone, passes into an
           object (hands, robots, vehicles, motors and effects may legitimately rise or start alone);
  SHOT     camera inside an object, tilted horizon, camera below the floor, an end shot that is empty or filled
           by one object;
  MOTION   moving bodies the video generator would lose (off screen, too small, or moving too little on screen
           once the camera's own motion is removed), and a camera that barely moves.
Each line says when and where (scene units), so you can find it in your code. Fix what is real, then run again.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fourd.composition import composition, legibility  # noqa: E402
from fourd.physics import bodies  # noqa: E402
from fourd import probe  # noqa: E402

WORDS = {"rise": "rises", "jump": "jumps", "hover": "rests in air", "spontaneous": "starts alone",
         "penetrate": "passes into another object"}


def main():
    timeline = probe.run(Path.cwd())
    if timeline["errors"]:
        print("page errors:", "; ".join(timeline["errors"])[:600])
    rows = bodies(timeline, penetration=True)
    if rows is None:
        print("The scene did not step cleanly through seek(); fix that first.")
        return
    suspects = [r for r in rows if r["flags"]]
    print(f"PHYSICS {len(rows)} moving bodies, {len(suspects)} suspects")
    for r in sorted(suspects, key=lambda r: r["onset"])[:15]:
        print(f"  start {r['onset']:.2f}s  centre {r['centre']}  " + ", ".join(WORDS[f] for f in r["flags"]))
    c = composition(timeline) or {}
    shot = []
    if c.get("clip"):
        shot.append(f"camera inside an object in {c['clip']:.0%} of samples")
    if (c.get("roll") or 0) > 10:
        shot.append(f"horizon tilted {c['roll']} degrees")
    if c.get("below_floor"):
        shot.append(f"camera below the floor in {c['below_floor']:.0%} of samples")
    if c.get("empty_end"):
        shot.append("last second nearly empty: key objects out of frame")
    if c.get("crowd_end"):
        shot.append("last second filled by one object: camera too close")
    print("SHOT " + ("; ".join(shot) if shot else "ok"))
    m = legibility(timeline) or {}
    print(f"MOTION {m.get('legible', 0)} of {m.get('moving', 0)} moving bodies legible; camera image motion "
          f"{m.get('cam_path', 0)} frame widths")
    for r in (m.get("illegible") or [])[:10]:
        print(f"  start {r['onset']:.2f}s  centre {r['centre']}  {r['why']}")


if __name__ == "__main__":
    main()
