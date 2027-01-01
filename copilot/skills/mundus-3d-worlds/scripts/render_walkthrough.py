#!/usr/bin/env python3
"""Render an H.264 MP4 walkthrough video from a Mundus world.ply using Fornax on XPU/CUDA."""

from __future__ import annotations

import argparse
import math
import subprocess
import time
from pathlib import Path

import numpy as np
import torch
from fornax.rendering import rasterization
from fornax.training.save import load_ply


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Render a walkthrough MP4 from a Mundus world.ply.")
    parser.add_argument("--ply", type=Path, required=True, help="Path to world.ply")
    parser.add_argument("--out", type=Path, required=True, help="Output .mp4 path")
    parser.add_argument("--mode", choices=("orbit", "dolly"), default="orbit", help="Camera motion style")
    parser.add_argument("--seconds", type=float, default=12.0, help="Video duration in seconds")
    parser.add_argument("--fps", type=int, default=30, help="Frames per second")
    parser.add_argument("--width", type=int, default=1280, help="Frame width")
    parser.add_argument("--height", type=int, default=720, help="Frame height")
    parser.add_argument("--radius", type=float, default=0.6, help="Camera translation amplitude in metres")
    parser.add_argument("--fov", type=float, default=75.0, help="Horizontal field of view in degrees")
    return parser.parse_args()


def camera_pose(t: float, mode: str, radius: float) -> np.ndarray:
    """Compute a c2w 4x4 pose in Mundus coordinates (+X right, +Y down, +Z forward)."""
    if mode == "orbit":
        yaw = 2.0 * math.pi * t
        pitch = math.radians(7.0 * math.sin(4.0 * math.pi * t) - 3.0)
        tx = radius * math.sin(2.0 * math.pi * t)
        tz = radius * (1.0 - math.cos(2.0 * math.pi * t))
        ty = 0.08 * math.sin(4.0 * math.pi * t)
    else:  # dolly: forward/back push with gentle left-right sway and look-around
        yaw = math.radians(35.0 * math.sin(2.0 * math.pi * t))
        pitch = math.radians(5.0 * math.sin(4.0 * math.pi * t) - 3.0)
        tx = radius * 0.7 * math.sin(2.0 * math.pi * t)
        tz = radius * (1.0 - math.cos(2.0 * math.pi * t))
        ty = 0.06 * math.sin(2.0 * math.pi * t)

    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    r_yaw = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]], dtype=np.float32)
    r_pitch = np.array([[1.0, 0.0, 0.0], [0.0, cp, -sp], [0.0, sp, cp]], dtype=np.float32)
    c2w = np.eye(4, dtype=np.float32)
    c2w[:3, :3] = r_yaw @ r_pitch
    c2w[:3, 3] = [tx, ty, tz]
    return c2w


def main() -> None:
    args = parse_args()
    device = torch.device("xpu:0" if getattr(torch, "xpu", None) and torch.xpu.is_available() else "cuda:0")

    t0 = time.perf_counter()
    data = load_ply(str(args.ply))
    means = data["means"].to(device)
    quats = data["quats"].to(device)
    scales = data["scales"].exp().to(device)
    opacities = data["opacities"].sigmoid().to(device)
    sh0 = data["sh0"].to(device)
    shN = data["shN"].to(device)
    colors = torch.cat([sh0, shN], dim=1) if shN.shape[1] > 0 else sh0
    sh_deg = int(round(colors.shape[1] ** 0.5)) - 1

    width, height = args.width, args.height
    n_frames = max(1, int(round(args.seconds * args.fps)))
    focal = width / (2.0 * math.tan(math.radians(args.fov) / 2.0))
    K = torch.tensor([[[focal, 0.0, width / 2.0], [0.0, focal, height / 2.0], [0.0, 0.0, 1.0]]], device=device)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-f", "rawvideo", "-vcodec", "rawvideo",
        "-s", f"{width}x{height}", "-pix_fmt", "rgb24", "-r", str(args.fps),
        "-i", "-", "-an", "-vcodec", "libx264", "-crf", "18",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(args.out),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None and proc.stderr is not None

    with torch.no_grad():
        for i in range(n_frames):
            c2w = camera_pose(i / n_frames, args.mode, args.radius)
            w2c = torch.linalg.inv(torch.from_numpy(c2w).to(device))[None]
            rgb, _, _ = rasterization(
                means, quats, scales, opacities, colors, w2c, K, width, height, sh_degree=sh_deg, packed=False
            )
            frame = rgb[0].clamp(0, 1).mul(255).byte().cpu().numpy()
            proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode(errors="replace")
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg failed ({ret}): {stderr}")

    size_mb = args.out.stat().st_size / (1 << 20)
    print(f"Rendered {n_frames} frames ({width}x{height} @ {args.fps}fps) in {time.perf_counter() - t0:.2f}s -> {args.out} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
