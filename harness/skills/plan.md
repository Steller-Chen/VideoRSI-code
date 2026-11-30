# Plan worksheet — copy this file to case/plan.md before writing scene code

Fill every section from the prompt text before building; a missing row is a
missing scene element. During each check pass, fill the `frame` and `fix`
columns: a row is verified only when you can cite a numbered keyframe
(`preview.png` labels them t=0..5 s) that actually shows it. An empty `frame`
column means the element is not in the video yet.

- Start time (wall clock, from `date -u +%H:%M`): ______
- Budget: first encoded candidate about 30 min after start; final delivery
  while at least 15 min of session remain.

## Objects — every named object, exactly as stated
| object | count | color | shape | size | position | frame | fix |
|---|---|---|---|---|---|---|---|

## Events — every stated event, in the prompt's order
| # | event | start t | end t | visible in frames | frame | fix |
|---|---|---|---|---|---|---|
Assign each event a time window inside the 5 s clip, keeping the prompt's
order. Make each event large and slow on screen enough to span at least two
keyframe moments: a change that fits between sampled moments is invisible to
the video model and counts as missing.

## Camera
- Start frame (t=0): camera position/height, what it shows.
- Motion: the stated move (dolly, track, pan, orbit, arc, push-in, …),
  direction and rough speed.
- End frame (t=5 s): the prompt's ending state. No single object may fill
  the frame, and the frame must not be empty.
- Framing check, one row per event: | event time | in-frame object(s) | frame | fix |

## First frame (t=0)
Every key object in its pre-motion arrangement, recognizable (characteristic
color and silhouette, real-world scale). Every counted set shows all its
members in this frame or in one named reveal frame: ______.

## Craft
Key objects built from several primitives where their silhouette matters (not
bare boxes); clean composition without clutter; every frame lit; no stray
geometry (background gaps, black voids, floating debris); the world encloses
the camera path so the camera is never inside an object.

## Check pass log (one line per round)
Round 1 — times inspected: ______; rows verified: n/total; fixes: ______
Round 2 — …
Round 3 — …
verify4d before the final encode: clean, or which flags remain and why.
