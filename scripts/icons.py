#!/usr/bin/env python3
"""Draws the app's icons: a flower, half coloured in. Needs Pillow."""
import math, pathlib
from PIL import Image, ImageDraw

out, S = pathlib.Path(__file__).resolve().parent.parent / "site/icons", 2048
image = Image.new("RGB", (S, S), "#fdfbf6")
draw = ImageDraw.Draw(image)
petals = ["#ff5a5f", "#ff9f1c", "#ffd23f", "#ffffff", "#ffffff", "#ffffff", "#3a86ff", "#9b5de5"]
line, w, c = "#2f3542", 34, S / 2


def ellipse(x, y, a, b, turn, steps=240):
    return [(x + a * math.cos(t) * math.cos(turn) - b * math.sin(t) * math.sin(turn), y + a * math.cos(t) * math.sin(turn) + b * math.sin(t) * math.cos(turn))
            for t in (2 * math.pi * i / steps for i in range(steps + 1))]


for i, colour in enumerate(petals):
    turn = math.pi * (2 * i / len(petals) - 0.5)
    shape = ellipse(c + math.cos(turn) * 545, c + math.sin(turn) * 545, 335, 205, turn)
    draw.polygon(shape, fill=colour)
    draw.line(shape, fill=line, width=w, joint="curve")
middle = ellipse(c, c, 255, 255, 0)
draw.polygon(middle, fill="#2a9d8f")
draw.line(middle, fill=line, width=w, joint="curve")
out.mkdir(exist_ok=True)
for size in (180, 192, 512):
    image.resize((size, size), Image.Resampling.LANCZOS).save(out / f"icon-{size}.png", optimize=True)
