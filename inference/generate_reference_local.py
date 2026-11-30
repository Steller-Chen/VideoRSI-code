"""Make the reference image for a proxy video with a local Qwen-Image-Edit model.

One frame of the proxy video is edited into a realistic still, with every
object, pose and the camera kept exactly in place (prompts/reference.txt). The result is the
--reference-image input of inference.generate_video. Run this as its own process before
generate_video, so that its GPU memory is released before MiniMax-H3 loads.
"""
import argparse
import os
from pathlib import Path

from videorsi import FPS

ROOT = Path(__file__).resolve().parents[1]
BASE_PROMPT = ROOT / "prompts" / "reference.txt"
DEFAULT_MODEL = "Qwen/Qwen-Image-Edit-2511"
NEGATIVE_PROMPT = "cartoon, toy, plastic, CGI render, illustration, unrealistic materials, low quality"
ORDINALS = ("second", "third")


def read_frame(video, seconds):
    """The frame shown at `seconds` (0 = first frame), as an RGB PIL image."""
    import imageio.v3 as iio
    from PIL import Image
    target, frame = int(round(FPS * seconds)), None
    for index, frame in enumerate(iio.imiter(video, plugin="pyav")):
        if index >= target:
            break
    if frame is None:
        raise ValueError(f"No frames in {video}")
    return Image.fromarray(frame).convert("RGB")


def build_prompt(base, *, style=None, materials=None, identities=()):
    """identities: (name, look) pairs, one per identity image, in the order the images are passed."""
    prompt = base
    if style:
        prompt += (f" Exception to the rules above: change the lighting, time of day, weather and "
                   f"atmosphere to: {style}. Keep every object, its geometry and position locked.")
    if materials:
        prompt += f" Materials of the existing objects: {materials}"
    for ordinal, (name, look) in zip(ORDINALS, identities):
        prompt += (f" The {ordinal} image shows the {name}. Wherever the {name} appears in the first image, "
                   f"give it exactly the look of the {name} in the {ordinal} image: {look}, while keeping "
                   f"its pose, size, orientation and position from the first image. Use the {ordinal} image "
                   f"only for the {name}'s appearance, never for composition, background or camera.")
    return prompt


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--video", type=Path, required=True, help="Proxy video.")
    parser.add_argument("--output", type=Path, required=True, help="Reference image to write (.png).")
    parser.add_argument("--model-root", default=os.environ.get("QWEN_IMAGE_EDIT_ROOT", DEFAULT_MODEL),
                        help="Local Qwen-Image-Edit directory or Hugging Face id "
                             f"(default: $QWEN_IMAGE_EDIT_ROOT, else {DEFAULT_MODEL}).")
    parser.add_argument("--frame-time", type=float, default=0.0,
                        help="Take the frame at this time in seconds instead of the first frame.")
    parser.add_argument("--crop", type=float, nargs=4, metavar=("X0", "Y0", "X1", "Y1"),
                        help="Crop the frame first; corners as fractions of width and height.")
    parser.add_argument("--style", help="Lighting, time of day, weather and atmosphere to use instead.")
    parser.add_argument("--materials", help="Materials of the existing objects, in words.")
    parser.add_argument("--identity", nargs=3, action="append", default=[],
                        metavar=("IMAGE", "NAME", "LOOK"),
                        help="Give the object NAME the look shown in IMAGE (described by LOOK), e.g. to keep "
                             "a character identical across shots. Up to two.")
    parser.add_argument("--device", default="cuda:0")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--steps", type=int, default=40)
    parser.add_argument("--true-cfg-scale", type=float, default=4.0)
    parser.add_argument("--width", type=int, default=1536)
    parser.add_argument("--height", type=int, default=864)
    args = parser.parse_args(argv)

    video = args.video.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not video.is_file():
        parser.error(f"Input does not exist: {video}")
    if output.exists():
        parser.error(f"Refusing to overwrite {output}")
    if len(args.identity) > len(ORDINALS):
        parser.error(f"At most {len(ORDINALS)} --identity images are supported.")
    for image, _, _ in args.identity:
        if not Path(image).expanduser().is_file():
            parser.error(f"Identity image does not exist: {image}")
    if args.crop and not (0 <= args.crop[0] < args.crop[2] <= 1 and 0 <= args.crop[1] < args.crop[3] <= 1):
        parser.error("--crop needs 0 <= X0 < X1 <= 1 and 0 <= Y0 < Y1 <= 1.")

    import torch
    from diffusers import QwenImageEditPlusPipeline
    from PIL import Image

    frame = read_frame(video, args.frame_time)
    if args.crop:
        w, h = frame.size
        x0, y0, x1, y1 = args.crop
        frame = frame.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
    images = [frame] + [Image.open(Path(p).expanduser()).convert("RGB") for p, _, _ in args.identity]
    prompt = build_prompt(BASE_PROMPT.read_text(encoding="utf-8").strip(), style=args.style,
                          materials=args.materials,
                          identities=[(name, look) for _, name, look in args.identity])

    pipe = QwenImageEditPlusPipeline.from_pretrained(args.model_root, torch_dtype=torch.bfloat16).to(args.device)
    image = pipe(image=images, prompt=prompt, negative_prompt=NEGATIVE_PROMPT,
                 true_cfg_scale=args.true_cfg_scale, num_inference_steps=args.steps,
                 width=args.width, height=args.height,
                 generator=torch.Generator(args.device).manual_seed(args.seed)).images[0]
    output.parent.mkdir(parents=True, exist_ok=True)
    image.save(output)
    print(f"Reference image: {output}")


if __name__ == "__main__":
    main()
