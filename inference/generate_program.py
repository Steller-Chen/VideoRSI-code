"""Write a Three.js scene program for a text prompt with the VideoRSI director and render its proxy video.

The director runs as a Codex CLI session against an OpenAI-compatible endpoint that serves the director model
(see README.md). The workspace keeps the scene program (case/), the agent's plan and notes, and proxy.mp4.
"""
import argparse
from pathlib import Path


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--prompt")
    inputs.add_argument("--prompt-file", type=Path)
    parser.add_argument("--output", type=Path, required=True, help="Empty or new workspace directory.")
    parser.add_argument("--codex", default="codex", help="Codex CLI executable (default: codex on PATH).")
    parser.add_argument("--model", help="Model name passed to Codex (default: the one in the Codex config).")
    parser.add_argument("--effort", default="xhigh", choices=("low", "medium", "xhigh"),
                        help="Reasoning effort (default: xhigh).")
    parser.add_argument("--sandbox", choices=("workspace-write",),
                        help="Run the agent in Codex's workspace-write sandbox instead of without one.")
    parser.add_argument("--timeout-min", type=float, help="Stop the agent session after this many minutes.")
    args = parser.parse_args(argv)
    prompt = (args.prompt_file.expanduser().read_text(encoding="utf-8")
              if args.prompt_file else args.prompt).strip()
    if not prompt:
        parser.error("The prompt must not be empty.")
    from videorsi.program import generate
    output = args.output.expanduser().resolve()
    proxy = generate(prompt, output, codex=args.codex, model=args.model, effort=args.effort,
                     sandbox=args.sandbox, timeout=60 * args.timeout_min if args.timeout_min else None)
    print(f"Scene program: {output / 'case'}")
    print(f"Proxy video: {proxy}")


if __name__ == "__main__":
    main()
