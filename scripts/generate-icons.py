#!/usr/bin/env python3
"""Generate the PNG app icons shipped with easy-pwa.

Run `npm run icons` after editing the design. Requires Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"

TEAL = (31, 111, 92, 255)
PAPER = (246, 245, 241, 255)

# Lightning bolt, taken from the 64x64 viewBox of the project mark.
BOLT = [
    (36.5, 13.0),
    (22.0, 35.5),
    (29.6, 35.5),
    (27.5, 51.0),
    (42.0, 28.5),
    (34.4, 28.5),
]
CENTER = (32.0, 32.0)
SUPERSAMPLE = 4


def render(size: int, *, rounded: bool) -> Image.Image:
    px = size * SUPERSAMPLE
    image = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    if rounded:
        draw.rounded_rectangle(
            (0, 0, px - 1, px - 1), radius=round(px * 14 / 64), fill=TEAL
        )
    else:
        draw.rectangle((0, 0, px, px), fill=TEAL)

    scale = px / 64
    points = [
        ((x - CENTER[0]) * scale + px / 2, (y - CENTER[1]) * scale + px / 2)
        for x, y in BOLT
    ]
    draw.polygon(points, fill=PAPER)

    return image.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    render(192, rounded=True).save(OUT / "icon-192.png", optimize=True)
    render(512, rounded=True).save(OUT / "icon-512.png", optimize=True)
    render(512, rounded=False).save(OUT / "icon-maskable-512.png", optimize=True)
    render(180, rounded=False).save(OUT / "icon-180.png", optimize=True)
    print(f"Wrote icons to {OUT}")


if __name__ == "__main__":
    main()
