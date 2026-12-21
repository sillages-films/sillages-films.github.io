"""Planche des 7 images clés (Pillow) : python3 planche.py dossier_images sortie.jpg [colonnes]"""
import glob
import os
import sys

from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 2
fs = sorted(glob.glob(os.path.join(src, "K*.png")))
ims = [Image.open(f).convert("RGB") for f in fs]
w, h = ims[0].size
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGB", (w * cols, (h + 22) * rows), (232, 231, 227))
d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(zip(fs, ims)):
    x, y = (i % cols) * w, (i // cols) * (h + 22)
    sheet.paste(im, (x, y))
    d.text((x + 6, y + h + 5), os.path.basename(f).split("_")[0], fill=(42, 40, 38))
sheet.save(out, quality=90)
