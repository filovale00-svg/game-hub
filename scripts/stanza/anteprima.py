import os
import bpy
B = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")  # cartella di questo script
cp = bpy.context.preferences.addons["cycles"].preferences
cp.compute_device_type = "OPTIX"; cp.refresh_devices()
for d in cp.devices: d.use = (d.type == "OPTIX")
G = {"BASE_DIR": B, "__name__": "__main__"}
exec(compile(open(B + "/build_room.py", encoding="utf8").read(), "build_room.py", "exec"), G)
s = bpy.context.scene
s.cycles.device = "GPU"; s.cycles.samples = 256
s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 1600, 1000, 100
s.render.image_settings.file_format = "WEBP"; s.render.image_settings.quality = 80
s.render.filepath = B + "/web/anteprima.webp"
bpy.ops.render.render(write_still=True)
GIORNO = ("GiornoFinestra", "GiornoSole", "GiornoRiempimento")
SEMPRE = ("LucePC", "LucePCBasso", "LuceBarra", "LuceBarraMuro")
for o in bpy.data.objects:
    if o.type == "LIGHT":
        o.hide_render = o.name not in GIORNO + SEMPRE
for mn in ("LED_Accento", "Esagoni", "Lampada_Fungo"):
    bpy.data.materials[mn].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0
s.render.filepath = B + "/web/anteprima_giorno.webp"
bpy.ops.render.render(write_still=True)
print("ANTEPRIMA FATTA")
