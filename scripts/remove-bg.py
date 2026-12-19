#!/usr/bin/env python3
"""
remove-bg.py — Remove opaque backgrounds from game sprite PNG files.

Samples the 4 corners to determine the background color (majority vote),
then replaces all pixels within a Euclidean RGB distance threshold of that
color with full transparency.

Usage:
    python scripts/remove-bg.py assets/weapons
    python scripts/remove-bg.py assets/weapons --threshold 40
    python scripts/remove-bg.py assets/cp_sprites --out-dir assets/cp_sprites/transparent
"""

import argparse
import math
import os
import sys
from collections import Counter
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    print("ERROR: Pillow is not installed. Run: pip install Pillow")
    sys.exit(1)


def color_distance(c1: tuple, c2: tuple) -> float:
    """Euclidean distance in RGB space (ignores alpha)."""
    return math.sqrt(
        (c1[0] - c2[0]) ** 2 +
        (c1[1] - c2[1]) ** 2 +
        (c1[2] - c2[2]) ** 2
    )


def sample_background_color(img: Image.Image) -> tuple:
    """
    Sample the 4 corners of the image and return the majority background color.
    Returns an (R, G, B) tuple.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size

    # Guard against very small images
    x_max = max(w - 1, 0)
    y_max = max(h - 1, 0)

    corners = [
        rgba.getpixel((0, 0)),
        rgba.getpixel((x_max, 0)),
        rgba.getpixel((0, y_max)),
        rgba.getpixel((x_max, y_max)),
    ]

    # Strip alpha from each corner sample for comparison purposes
    corners_rgb = [c[:3] for c in corners]

    # Majority vote: group corners that are within 15px of each other
    # to handle slight anti-aliasing on corners
    groups: list[list[tuple]] = []
    for color in corners_rgb:
        placed = False
        for group in groups:
            if color_distance(color, group[0]) < 15:
                group.append(color)
                placed = True
                break
        if not placed:
            groups.append([color])

    # Pick the largest group
    largest_group = max(groups, key=len)

    # Average the colors in that group for a smoother result
    r = round(sum(c[0] for c in largest_group) / len(largest_group))
    g = round(sum(c[1] for c in largest_group) / len(largest_group))
    b = round(sum(c[2] for c in largest_group) / len(largest_group))

    return (r, g, b)


def remove_background(img: Image.Image, bg_color: tuple, threshold: float) -> Image.Image:
    """
    Flood-fill from all 4 corners: remove connected background pixels within
    `threshold` Euclidean RGB distance of `bg_color`. Only pixels reachable
    from a corner through similarly-colored pixels are made transparent.
    This preserves dark pixels that are isolated inside the artwork.
    """
    from collections import deque

    rgba = img.convert("RGBA")
    pixels = rgba.load()
    w, h = rgba.size
    visited = [[False] * h for _ in range(w)]

    queue = deque()
    for cx, cy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        r, g, b, a = pixels[cx, cy]
        if color_distance((r, g, b), bg_color) <= threshold and not visited[cx][cy]:
            visited[cx][cy] = True
            queue.append((cx, cy))

    while queue:
        x, y = queue.popleft()
        pixels[x, y] = (pixels[x, y][0], pixels[x, y][1], pixels[x, y][2], 0)
        for nx, ny in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)]:
            if 0 <= nx < w and 0 <= ny < h and not visited[nx][ny]:
                r, g, b, a = pixels[nx, ny]
                if color_distance((r, g, b), bg_color) <= threshold:
                    visited[nx][ny] = True
                    queue.append((nx, ny))

    return rgba


def process_file(
    input_path: Path,
    output_path: Path,
    threshold: float,
) -> None:
    """Load, process, and save a single PNG file."""
    img = Image.open(input_path)

    bg_color = sample_background_color(img)
    result = remove_background(img, bg_color, threshold)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    result.save(output_path, format="PNG")

    hex_color = "#{:02x}{:02x}{:02x}".format(*bg_color)
    print(f"  {input_path.name} (bg: {hex_color})")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Remove opaque backgrounds from game sprite PNG files.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument(
        "folder",
        nargs="?",
        default="assets/weapons",
        help="Folder containing PNG files to process (default: assets/weapons)",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=40.0,
        metavar="N",
        help="Color distance threshold in RGB space (default: 40)",
    )
    parser.add_argument(
        "--out-dir",
        metavar="DIR",
        default=None,
        help=(
            "Output directory for processed files. "
            "If omitted, files are overwritten in place."
        ),
    )
    args = parser.parse_args()

    input_dir = Path(args.folder)
    if not input_dir.exists():
        print(f"ERROR: Folder not found: {input_dir}")
        sys.exit(1)
    if not input_dir.is_dir():
        print(f"ERROR: Not a directory: {input_dir}")
        sys.exit(1)

    png_files = sorted(input_dir.glob("*.png"))
    if not png_files:
        print(f"No PNG files found in: {input_dir}")
        sys.exit(0)

    out_dir = Path(args.out_dir) if args.out_dir else None

    print(f"Processing {len(png_files)} PNG file(s) from '{input_dir}'")
    print(f"Threshold : {args.threshold}")
    print(f"Output    : {'in-place (overwrite)' if out_dir is None else str(out_dir)}")
    print()

    success_count = 0
    error_count = 0

    for png_path in png_files:
        output_path = (out_dir / png_path.name) if out_dir else png_path
        try:
            process_file(png_path, output_path, args.threshold)
            success_count += 1
        except Exception as exc:
            print(f"  ERROR processing {png_path.name}: {exc}")
            error_count += 1

    print()
    print(f"Done. {success_count} processed, {error_count} error(s).")


if __name__ == "__main__":
    main()
