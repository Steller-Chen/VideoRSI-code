# Derived from CodeVideoModel (Apache-2.0). Modified: renamed package `cvm` -> `videorsi` and
# removed the model names that only the scene-generation stage uses. See NOTICE.
"""Canvas, schedule and input checks shared by the VideoRSI inference scripts."""

# MiniMax-H3 canvas: every proxy video must match it exactly.
WIDTH, HEIGHT, FPS, FRAMES = 960, 544, 24, 124
# Native H3 schedule; KEEP_STEPS of the STEPS updates see the proxy video.
STEPS, KEEP_STEPS, SEED = 20, 5, 42


def check_video(path, *, audio=False):
    import json
    import subprocess
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-count_frames", "-show_streams",
        "-of", "json", str(path)]))
    videos = [s for s in info["streams"] if s["codec_type"] == "video"]
    sounds = [s for s in info["streams"] if s["codec_type"] == "audio"]
    if len(videos) != 1 or len(sounds) != int(audio):
        raise ValueError(f"Unexpected video/audio streams in {path}")
    stream = videos[0]
    from fractions import Fraction
    if (stream["width"], stream["height"], int(stream["nb_read_frames"]),
            Fraction(stream["avg_frame_rate"])) != (WIDTH, HEIGHT, FRAMES, FPS):
        raise ValueError(f"Expected {WIDTH}x{HEIGHT}, {FRAMES} frames at {FPS} FPS: {path}")
    if stream["codec_name"] != "h264" or stream["pix_fmt"] != "yuv420p":
        raise ValueError(f"Expected H.264/yuv420p: {path}")
