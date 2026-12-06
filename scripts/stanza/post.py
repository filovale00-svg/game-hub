import bpy, os, glob
B = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")  # cartella di questo script
W = B + "/web"
s = bpy.context.scene
# versioni leggere (metà lato) per telefoni e computer con poca memoria
for f in [f for s in ("base", "led", "lampada", "giorno") for f in glob.glob(W + f"/*_{s}.webp")]:
    im = bpy.data.images.load(f)
    im.scale(max(512, im.size[0] // 2), max(512, im.size[1] // 2))
    im.filepath_raw = f.replace(".webp", "_m.webp")
    im.file_format = "WEBP"
    s.render.image_settings.file_format = "WEBP"
    s.render.image_settings.quality = 82
    im.save(filepath=f.replace(".webp", "_m.webp"), quality=82)
    print("PICCOLA", os.path.basename(f))
