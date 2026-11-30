"""The VideoRSI director writes a Three.js scene program for a text prompt and renders its proxy video.

A fresh workspace gets the harness (harness/: agent role, session instructions, task contract, camera
contract and skills), the shared Three.js module, the page template and the renderer. A Codex CLI session
running the director model then plans, builds, renders and checks the scene in that workspace. Afterwards
the trusted renderer re-renders the delivered scene into proxy.mp4, the proxy video used by
inference.generate_reference_local and inference.generate_video.
"""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

from . import WIDTH, HEIGHT, FPS, FRAMES, check_video

ROOT = Path(__file__).resolve().parents[1]
HARNESS = ROOT / "harness"
RENDERER = ROOT / "inference" / "render.py"
SOURCE_SUFFIXES = {".js", ".mjs", ".html", ".css", ".json", ".glsl", ".wgsl"}
REQUEST = ("Read {agents} and {task}. Complete only this isolated prompt-to-Three.js task as one "
           "uninterrupted /goal session. No reference video exists. Build, render, directly inspect generated "
           "keyframes/contact sheets against the prompt, refine, and deliver the fresh Candidate without "
           "waiting for user feedback.")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def case_files(root):
    case = root / "case"
    files = sorted(p for p in case.rglob("*") if p.is_file() and p.suffix in SOURCE_SUFFIXES)
    if not (case / "index.html").is_file() or not any(p.suffix in {".js", ".mjs"} for p in files):
        raise ValueError("The candidate needs case/index.html and procedural JavaScript.")
    for path in files:
        if path.is_symlink() or not path.resolve().is_relative_to(case.resolve()):
            raise ValueError("Case sources must not point outside the case directory.")
    return files


def prepare(prompt, output):
    """Fills the empty workspace `output`; returns the files the agent must leave unchanged."""
    if output.exists() and any(output.iterdir()):
        raise FileExistsError(f"Program generation needs an empty directory: {output}")
    output.mkdir(parents=True, exist_ok=True)
    (output / "vendor").mkdir()
    (output / "case").mkdir()
    agents = output / ".github/agents"
    agents.mkdir(parents=True)
    shutil.copyfile(HARNESS / "program.agent.md", agents / "video-prompt-threejs.agent.md")
    shutil.copytree(HARNESS / "skills", output / "skills",
                    ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    for name in ("three.module.js", "LICENSE.threejs"):
        shutil.copyfile(ROOT / "vendor" / name, output / "vendor" / name)
    shutil.copyfile(RENDERER, output / "render.py")
    shutil.copyfile(ROOT / "templates/index.html", output / "case/index.html")
    shutil.copyfile(HARNESS / "program.md", output / "AGENTS.md")
    (output / "prompt.txt").write_text(prompt, encoding="utf-8")
    (output / "prompt.json").write_text(json.dumps({"prompt": prompt}), encoding="utf-8")
    settings = dict(width=WIDTH, height=HEIGHT, fps=FPS, frames=FRAMES)
    (output / "settings.json").write_text(json.dumps(settings), encoding="utf-8")
    task = (HARNESS / "program_header.md").read_text() + "\n" + (HARNESS / "program_contract.md").read_text()
    task = task.replace("@PAIR_INSTRUCTIONS@",
                        "No shared seed case is provided; create the group anchor from scratch.")
    task = task.replace("@CAMERA@", (HARNESS / "camera_contract.md").read_text())
    values = {"WORK": str(output), "WIDTH": str(WIDTH), "HEIGHT": str(HEIGHT), "FPS": str(FPS),
              "FRAMES": str(FRAMES), "DURATION": str(FRAMES / FPS), "PROMPT_SHA": digest(output / "prompt.txt")}
    for key, value in values.items():
        task = task.replace(f"@{key}@", value)
    (output / "TASK.md").write_text(task, encoding="utf-8")
    locked = [output / "AGENTS.md", output / "TASK.md", agents / "video-prompt-threejs.agent.md",
              output / "prompt.txt", output / "prompt.json", output / "settings.json",
              output / "vendor/three.module.js", output / "vendor/LICENSE.threejs"]
    return {path: digest(path) for path in locked}


def codex_command(output, *, codex="codex", model=None, effort="xhigh", sandbox=None):
    """The Codex CLI call for one session. Without `sandbox` the agent runs without approvals or sandbox, so
    run it in a container or VM; with sandbox="workspace-write" its writes stay inside the workspace (the
    renderer still needs network access to its own loopback server)."""
    agent = output / ".github/agents/video-prompt-threejs.agent.md"
    sandboxing = (["--sandbox", sandbox, "-c", 'approval_policy="never"',
                   "-c", "sandbox_workspace_write.network_access=true"]
                  if sandbox else ["--dangerously-bypass-approvals-and-sandbox"])
    command = [codex, "exec", "--cd", str(output), "--skip-git-repo-check", *sandboxing,
               "-c", f'model_reasoning_effort="{effort}"']
    if model:
        command += ["--model", model]
    request = REQUEST.format(agents=output / "AGENTS.md", task=output / "TASK.md")
    return command + [f"Follow {agent} as your role instructions. " + request]


def generate(prompt, output, *, codex="codex", model=None, effort="xhigh", sandbox=None, timeout=None):
    """Writes the scene program for `prompt` into the workspace `output` and renders output/proxy.mp4."""
    output = Path(output).resolve()
    locked = prepare(prompt, output)
    subprocess.run(codex_command(output, codex=codex, model=model, effort=effort, sandbox=sandbox),
                   check=True, timeout=timeout)
    for path, sha in locked.items():
        if digest(path) != sha:
            raise ValueError(f"The agent changed a protected file: {path.relative_to(output)}")
    result = json.loads((output / "result.json").read_text())
    if result.get("status") != "candidate":
        raise ValueError("The agent did not deliver a candidate.")
    case_files(output)
    # Re-render with the trusted renderer, not the workspace copy.
    subprocess.run([sys.executable, str(RENDERER), "video", "--scene", str(output)], check=True)
    check_video(output / "case/reconstruction.mp4")
    if not (output / "case/camera_trajectory.json").is_file():
        raise ValueError("The candidate has no camera trajectory.")
    shutil.copyfile(output / "case/reconstruction.mp4", output / "proxy.mp4")
    return output / "proxy.mp4"
