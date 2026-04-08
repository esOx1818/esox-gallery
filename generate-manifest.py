#!/usr/bin/env python3
"""
ESOX Manifest Generator
Scans ./photos/ for .jpeg files, generates thumbnails and blur placeholders,
and writes photos.json.

Usage:
    python3 generate-manifest.py                # default: ./photos/
    python3 generate-manifest.py --dir ./photos/

Requires: pip install Pillow
"""

import argparse
import base64
import io
import json
import os
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    print("ERROR: Pillow is required.")
    print("Install it with: pip install Pillow")
    sys.exit(1)

THUMB_WIDTH = 600
THUMB_QUALITY = 80
BLUR_WIDTH = 20
BLUR_QUALITY = 60


def make_thumbnail(src: Path, dest: Path) -> bool:
    """Generate a 600px-wide thumbnail. Returns True if generated, False if skipped."""
    if dest.exists() and dest.stat().st_mtime >= src.stat().st_mtime:
        return False
    img = Image.open(src)
    ratio = THUMB_WIDTH / img.width
    img = img.resize((THUMB_WIDTH, int(img.height * ratio)), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    img.save(dest, "JPEG", quality=THUMB_QUALITY)
    return True


def make_blur(src: Path) -> str:
    """Generate a tiny base64 blur placeholder (20px wide)."""
    img = Image.open(src)
    ratio = BLUR_WIDTH / img.width
    img = img.resize((BLUR_WIDTH, int(img.height * ratio)), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=BLUR_QUALITY)
    b64 = base64.b64encode(buf.getvalue()).decode()
    return f"data:image/jpeg;base64,{b64}"


def extract_year(filename: str) -> str:
    """Extract year from ESOX filename convention. Returns '0000' for malformed names."""
    parts = filename.replace('.jpeg', '').replace('.jpg', '').split('_')
    if len(parts) >= 5:
        try:
            int(parts[3])
            return parts[3]
        except ValueError:
            pass
    return '0000'


def main():
    parser = argparse.ArgumentParser(description="ESOX: Generate manifest + thumbnails")
    parser.add_argument("--dir", default="./photos/", help="Photo directory (default: ./photos/)")
    args = parser.parse_args()

    photo_dir = Path(args.dir)
    if not photo_dir.exists():
        print(f"ERROR: Directory not found: {photo_dir}")
        sys.exit(1)

    # Find all .jpeg files
    files = sorted([
        f for f in photo_dir.iterdir()
        if f.suffix.lower() in ('.jpeg', '.jpg')
    ])

    if not files:
        # Write empty manifest
        with open('./photos.json', 'w') as out:
            json.dump({"photos": []}, out, indent=2)
        print("No photos found. Wrote empty photos.json")
        return

    # Sort: year descending, then filename alphabetically
    files.sort(key=lambda f: (-int(extract_year(f.name) or '0'), f.name))

    print(f"ESOX Manifest: processing {len(files)} photos from {photo_dir}")
    print("-" * 50)

    manifest = []
    thumbs_generated = 0
    thumbs_skipped = 0

    for f in files:
        # Thumbnail
        thumb_path = photo_dir / 'thumbs' / f.name
        if make_thumbnail(f, thumb_path):
            thumbs_generated += 1
            status = "THUMB"
        else:
            thumbs_skipped += 1
            status = "skip"

        # Blur placeholder
        blur = make_blur(f)

        manifest.append({
            "file": f.name,
            "blur": blur
        })

        print(f"  [{status:>5}] {f.name}")

    # Write manifest
    with open('./photos.json', 'w') as out:
        json.dump({"photos": manifest}, out, indent=2)

    print("-" * 50)
    print(f"Done!")
    print(f"  Thumbnails generated: {thumbs_generated}")
    print(f"  Thumbnails skipped:   {thumbs_skipped} (already up to date)")
    print(f"  Manifest written:     ./photos.json ({len(manifest)} photos)")


if __name__ == "__main__":
    main()
