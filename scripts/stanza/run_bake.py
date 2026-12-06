import os
import bpy, sys, time, traceback, json
B = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")  # cartella di questo script
gruppi = sys.argv[sys.argv.index("--") + 1].split(",") if "--" in sys.argv else ["stanza", "pc", "extra", "scrivania"]
cp = bpy.context.preferences.addons["cycles"].preferences
cp.compute_device_type = "OPTIX"
cp.refresh_devices()
for d in cp.devices:
    d.use = (d.type == "OPTIX")
G = {"BASE_DIR": B, "__name__": "__main__"}
try:
    exec(compile(open(B + "/build_room.py", encoding="utf8").read(), "build_room.py", "exec"), dict(G))
    bpy.context.scene.cycles.device = "GPU"
    exec(compile(open(B + "/bake.py", encoding="utf8").read(), "bake.py", "exec"), G)
    campioni = {"stanza": 384, "pc": 384, "extra": 384, "scrivania": 256}
    for g in gruppi:
        t = G["cuoci"](g, campioni[g])
        print("COTTO", g, t, flush=True)
    d = G["esporta"]()
    print("ESPORTATO", json.dumps(d)[:300], flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=B + "/stanza_cotta.blend")
except Exception:
    traceback.print_exc()
