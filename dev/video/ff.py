"""ffmpeg helpers: locate ffmpeg, pick an H.264 encoder, detect libass."""
import functools, os, shutil, subprocess


def ffmpeg():
    exe = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
    if not exe:
        raise SystemExit("ffmpeg not found. Install it (macOS: brew install ffmpeg) or set FFMPEG=/path/to/ffmpeg")
    return exe


@functools.lru_cache(None)
def _list(kind):
    return subprocess.run([ffmpeg(), "-hide_banner", "-" + kind], capture_output=True, text=True).stdout


def has_encoder(name): return (" " + name + " ") in _list("encoders")


def has_filter(name): return (" " + name + " ") in _list("filters")


def h264(crf=16):
    """encoder arguments: libx264 if available, else Apple VideoToolbox, else OpenH264"""
    if has_encoder("libx264"):
        return ["-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p"]
    if has_encoder("h264_videotoolbox"):
        return ["-c:v", "h264_videotoolbox", "-b:v", "14M", "-maxrate", "20M", "-profile:v", "high", "-pix_fmt", "yuv420p"]
    if has_encoder("libopenh264"):
        return ["-c:v", "libopenh264", "-b:v", "14M", "-pix_fmt", "yuv420p"]
    raise SystemExit("This ffmpeg has no H.264 encoder (libx264 / h264_videotoolbox). Install a full build: brew install ffmpeg")
