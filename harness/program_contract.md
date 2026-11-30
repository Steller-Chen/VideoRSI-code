## Prompt-synthesis contract

This is prompt synthesis, not reference reconstruction. No reference video exists.
Any top-level instructions about matching, extracting, comparing
against, or reconstructing a Reference video do not apply to this task.

Build a deterministic, fully procedural, editable Three.js scene from the
prompt. Prioritize semantic objects, camera, composition, trajectories, timing,
cuts, occlusion, and readable materials suitable as a structural Video Condition.
Use direct VLM inspection against the prompt; do not perform metric optimization.
Do not chase photorealism. Do not use external images or videos as textures,
backgrounds, billboards, overlays, masks, or any other visual input. The output
must be silent.

## Exact target

- Width: `@WIDTH@`
- Height: `@HEIGHT@`
- FPS: `@FPS@`
- Frame count: `@FRAMES@`
- Requested duration: `5.0`
- Encoded duration: `@DURATION@` (`frames / fps`)
- Frame alignment: `minimax-h3`
- Codec and pixel format: H.264 `yuv420p`

Render frame `i` at time `i / FPS`. Do not add or drop frames.

## Determinism and direct inspection

Expose:

```js
window.reconstruction = {
  pause(),
  seek(seconds)
};
```

`seek(t)` must update and render every camera, object, pose, material, light,
particle, effect, cut, and visibility state deterministically, including when
timestamps are visited out of order.

Follow the Session workflow in AGENTS.md: complete `case/plan.md` before
writing scene code; ship the first encoded candidate early; then run at most
three check-and-refine rounds. In each round inspect the labeled keyframes
with VLM vision and verify, row by row against `case/plan.md`, that the frames
show: every named object's stated count, colors, shape, size and position (the
first frame shows the pre-motion arrangement with every counted set countable,
the final frame the ending state); the camera's stated start, motion and end
shot (no empty end frame, no end frame filled by one object); geometry, depth
ordering and occlusion; motion, trajectories, cuts and timing that are
physically plausible (continuous, supported, contact-driven; no teleporting,
unexplained lifting, floating, or interpenetration); and craft, material
contrast, lighting and semantic legibility (recognizable, well-proportioned
objects; clean composition; every frame lit). Run `python skills/verify4d.py`
each round and fix its real reports. A plan row counts as verified only when
you can cite a numbered frame that shows it. Re-render after each fix. Before
completion, inspect a contact sheet sampled across the complete encoded MP4
and fix remaining semantic, camera, continuity, motion, occlusion, or
legibility problems.

@CAMERA@

## Delivery

Pipeline-managed publication: true. This attempt must freshly render
`case/reconstruction.mp4`; do not merely reuse an old MP4. Validate JavaScript,
page loading, deterministic out-of-order seeks, silent audio, final visual
quality, and exact metadata. Stop local servers and remove temporary frame
sequences. Write `@WORK@/result.json` with `"status": "candidate"`, prompt and
target metadata, validation results, inspected timestamps, and all refinement
passes — after the first complete scene, and rewritten together with the
latest re-encoded MP4 after every pass, so the work directory always holds
the current candidate. Do not publish or copy the MP4 to the final output
yourself.
