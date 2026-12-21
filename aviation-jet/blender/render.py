"""Rend la scène en images (PNG) pour un format donné.

Exemples :
    # séquence complète 16:9 sur le GPU du Mac (Metal)
    blender -b SILLAGES_jet_G700.blend --python render.py -- --format 16x9 --out rendu/16x9
    # images de contrôle aux 7 moments clés, petite taille
    blender -b SILLAGES_jet_G700.blend --python render.py -- --format 9x16 --keys --scale 40 --samples 32 --out controle

Options : --format 16x9|9x16, --frames 1-300 ou 1,46,97, --keys (les 7 repères du storyboard),
          --scale pourcentage de la résolution, --samples, --cpu, --no-clouds (test rapide), --out dossier.
"""
import os
import sys

import bpy


def parse():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    o = {"format": "16x9", "frames": None, "keys": False, "scale": 100, "samples": None, "cpu": False,
         "out": "rendu", "no_clouds": False}
    i = 0
    while i < len(a):
        k = a[i]
        if k in ("--format", "--frames", "--scale", "--samples", "--out"):
            o[k[2:]] = a[i + 1]; i += 1
        elif k == "--keys":
            o["keys"] = True
        elif k == "--cpu":
            o["cpu"] = True
        elif k == "--no-clouds":
            o["no_clouds"] = True
        i += 1
    return o


def frames_of(o, sc):
    if o["keys"]:
        return [m.frame for m in sorted(sc.timeline_markers, key=lambda m: m.frame)]
    if not o["frames"]:
        return list(range(sc.frame_start, sc.frame_end + 1))
    out = []
    for part in o["frames"].split(","):
        if "-" in part:
            a, b = part.split("-")
            out.extend(range(int(a), int(b) + 1))
        else:
            out.append(int(part))
    return out


def use_gpu():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.get_devices()
        devs = [d for d in prefs.devices if d.type == backend]
        if devs:
            for d in prefs.devices:
                d.use = d.type == backend
            print("GPU :", backend, [d.name for d in devs])
            return True
    return False


def main():
    o = parse()
    sc = bpy.context.scene
    w, h = (1920, 1080) if o["format"] == "16x9" else (1080, 1920)
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = int(o["scale"])
    sc.camera = bpy.data.objects["CAM_" + o["format"]]
    if o["samples"]:
        sc.cycles.samples = int(o["samples"])
    if o["cpu"] or not use_gpu():
        sc.cycles.device = "CPU"
    else:
        sc.cycles.device = "GPU"
    if o["no_clouds"]:
        bpy.data.objects["Mer_de_nuages"].hide_render = True
    os.makedirs(o["out"], exist_ok=True)
    names = {m.frame: m.name for m in sc.timeline_markers}
    for f in frames_of(o, sc):
        sc.frame_set(f)
        label = names.get(f, "").split(" ")[0]
        sc.render.filepath = os.path.join(os.path.abspath(o["out"]), (label + "_" if o["keys"] and label else "") + f"f{f:04d}.png")
        bpy.ops.render.render(write_still=True)
        print("image", f, "->", sc.render.filepath, flush=True)


main()
