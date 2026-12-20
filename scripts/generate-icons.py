"""Generate the extension's PNG icons from one high-resolution master.

Usage: python3 scripts/generate-icons.py
Requires Pillow. The checked-in PNGs under public/icon are the generated output.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "icon"
SIZES = (16, 32, 48, 96, 128)
MASTER = 512


def lerp_color(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))  # type: ignore[return-value]


def gradient_master() -> Image.Image:
    stops = ((99, 102, 241), (124, 58, 237), (45, 212, 191))
    image = Image.new("RGB", (MASTER, MASTER))
    pixels = image.load()
    for y in range(MASTER):
        for x in range(MASTER):
            t = (x + y) / (2 * (MASTER - 1))
            if t <= 0.5:
                color = lerp_color(stops[0], stops[1], t / 0.5)
            else:
                color = lerp_color(stops[1], stops[2], (t - 0.5) / 0.5)
            pixels[x, y] = color
    return image.convert("RGBA")


def build_icon() -> Image.Image:
    icon = gradient_master()

    # Soft light from the top-left corner.
    glow = Image.new("RGBA", (MASTER, MASTER), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((-140, -200, 360, 280), fill=(255, 255, 255, 60))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    icon = Image.alpha_composite(icon, glow)

    mask = Image.new("L", (MASTER, MASTER), 0)
    ImageDraw.Draw(mask).rounded_rectangle((6, 6, MASTER - 6, MASTER - 6), radius=118, fill=255)
    icon.putalpha(mask)

    draw = ImageDraw.Draw(icon)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 300)
    except OSError:
        font = ImageFont.truetype("/System/Library/Fonts/STHeiti Light.ttc", 300)

    shadow = Image.new("RGBA", (MASTER, MASTER), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text(
        (MASTER // 2, MASTER // 2 + 10), "译", font=font, anchor="mm", fill=(15, 23, 42, 110)
    )
    icon = Image.alpha_composite(icon, shadow.filter(ImageFilter.GaussianBlur(10)))
    ImageDraw.Draw(icon).text(
        (MASTER // 2, MASTER // 2), "译", font=font, anchor="mm", fill=(255, 255, 255, 255)
    )
    return icon


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    master = build_icon()
    for size in SIZES:
        resized = master.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(OUT_DIR / f"{size}.png")
        print(f"wrote public/icon/{size}.png")


if __name__ == "__main__":
    main()
