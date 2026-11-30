"""Records the 4D state of a scene workspace: every tracked object's boxes and the camera pose over time.

The workspace (case/, vendor/, settings.json) is copied to a temporary directory, its Three.js copy gets a render
hook plus probe.js, and the scene is stepped with the same reconstruction.seek() contract that render.py uses.
Every STRIDE-th frame the probe reports each tracked unit's world box, oriented box and screen box, and the
camera pose. The original workspace is never modified.
"""
import functools
import http.server
import json
import shutil
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

HOOK = "this.render = function ( scene, camera ) {"
EXPORTS = "\nglobalThis.__PROBE_THREE = { Box3, Matrix4, Quaternion, Vector3 };\n"
STRIDE = 6


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def prepare(workspace, root):
    shutil.copytree(workspace / "case", root / "case")
    shutil.copytree(workspace / "vendor", root / "vendor")
    three = (root / "vendor/three.module.js").read_text()
    if three.count(HOOK) != 1:
        raise RuntimeError("Unexpected three.js build: render hook not found")
    three = three.replace(HOOK, HOOK + "\n\t\t\tif ( globalThis.__cvmProbe ) globalThis.__cvmProbe( scene, camera, this );")
    (root / "vendor/three.module.js").write_text(three + EXPORTS)
    shutil.copyfile(Path(__file__).with_name("probe.js"), root / "vendor/cvm_probe.js")
    html = (root / "case/index.html").read_text()
    # Before the first script (generated pages need not have a <head>), or at the very top.
    tag = '<script src="../vendor/cvm_probe.js"></script>'
    at = html.find("<script")
    html = html[:at] + tag + html[at:] if at >= 0 else tag + html
    (root / "case/index.html").write_text(html)


def run(workspace, stride=STRIDE):
    """The timeline {fps, frames, stride, errors, samples: [{t, state}]} of the scene in `workspace`."""
    workspace = Path(workspace)
    settings = json.loads((workspace / "settings.json").read_text())
    fps, frames = settings["fps"], settings["frames"]
    with tempfile.TemporaryDirectory(prefix="verify4d-") as tmp:
        root = Path(tmp)
        prepare(workspace, root)
        handler = functools.partial(_Quiet, directory=str(root))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        errors, samples = [], []
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(args=["--disable-dev-shm-usage", "--use-gl=angle",
                                                   "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
                page = browser.new_page(viewport={"width": settings["width"], "height": settings["height"]})
                page.on("pageerror", lambda e: errors.append(str(e)[:300]))
                page.goto(f"http://127.0.0.1:{server.server_port}/case/index.html", wait_until="networkidle")
                page.wait_for_function("() => typeof window.reconstruction?.seek === 'function'", timeout=60000)
                page.evaluate("window.reconstruction.pause && window.reconstruction.pause()")
                for i in range(0, frames, stride):
                    t = i / fps
                    page.evaluate("async t => { await window.reconstruction.seek(t); }", t)
                    state = page.evaluate("globalThis.__cvmProbeFrame ? globalThis.__cvmProbeFrame() : null")
                    samples.append({"t": round(t, 4), "state": state})
                browser.close()
        finally:
            server.shutdown()
    return {"fps": fps, "frames": frames, "stride": stride, "errors": errors, "samples": samples}
