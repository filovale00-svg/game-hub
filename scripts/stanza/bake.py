# Game Hub - cottura delle luci per il sito.
# Prende la stanza costruita da build_room.py, la divide in gruppi, cuoce la luce in texture
# (strato "base" senza LED colorati e strato "led" con i soli LED, bianchi) ed esporta un .glb.
import bpy, bmesh, os, math, time

BASE = globals().get("BASE_DIR")
OUT = os.path.join(BASE, "web")
os.makedirs(OUT, exist_ok=True)
scena = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()

# ---------------------------------------------------------------- cosa resta vivo nel sito
def escluso(n):
    return (n in ("Schermo", "ScrittaTitolo", "QuadratinoOro", "CampoPassword")
            or n.startswith("Mirino") or n.startswith("PCVetro") or n.endswith("_Poster"))

LUCI_LED = ("LuceMensola1", "LuceMensola2", "LuceMensola1Su", "LuceMensola2Su", "LuceScrivaniaRetro", "LuceEsagoni", "LuceMonitorRetro")
MAT_LED = ("LED_Accento", "Esagoni")

def gruppo_di(o):
    n = o.name
    colls = {c.name for c in o.users_collection}
    root = o
    while root.parent:
        root = root.parent
    if "_Pala" in n:
        return "pc"
    if "PC" in colls:
        return "pc"
    if "Sedia" in colls or n.startswith("Pianta") or n.startswith("VasoTerra"):
        return "extra"
    if "Stanza" in colls or n.startswith("Esagono") or n.startswith("QuadroDx"):
        return "stanza"
    return "scrivania"

# ---------------------------------------------------------------- copie unite per gruppo
def copia_valutata(o):
    e = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)
    me.transform(o.matrix_world)
    nuovo = bpy.data.objects.new("COTTO_" + o.name, me)
    return nuovo

C_COTTO = bpy.data.collections.get("Cotto") or bpy.data.collections.new("Cotto")
if C_COTTO.name not in scena.collection.children:
    scena.collection.children.link(C_COTTO)
for o in list(C_COTTO.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# le pale delle ventole: opache per la cottura (nel sito girano)
pala = bpy.data.materials.get("PalaFume")
if pala:
    p = pala.node_tree.nodes["Principled BSDF"]
    p.inputs["Transmission Weight"].default_value = 0.0
    p.inputs["Base Color"].default_value = (0.08, 0.08, 0.085, 1)

gruppi = {"stanza": [], "scrivania": [], "pc": [], "extra": []}
pale = {}   # nome ventola -> lista di copie
vivi = []
for o in list(bpy.data.objects):
    if o.type not in ("MESH", "CURVE") or o.hide_render or o.users_collection[0] == C_COTTO:
        continue
    if escluso(o.name):
        vivi.append(o)
        continue
    c = copia_valutata(o)
    o.hide_render = True          # l'originale non deve disturbare la cottura
    o.hide_set(True)
    if c.data is None or len(c.data.polygons) == 0:
        bpy.data.objects.remove(c, do_unlink=True)
        continue
    C_COTTO.objects.link(c)
    if "_Pala" in o.name:
        pale.setdefault(o.name.split("_Pala")[0], []).append(c)
    else:
        gruppi[gruppo_di(o)].append(c)

def unisci(oggetti, nome):
    bpy.ops.object.select_all(action="DESELECT")
    for o in oggetti:
        o.select_set(True)
    bpy.context.view_layer.objects.active = oggetti[0]
    if len(oggetti) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = nome
    o.data.name = nome
    return o

uniti = {}
for g, lst in gruppi.items():
    uniti[g] = unisci(lst, "Cotto_" + g)
pale_unite = []
for nome, lst in pale.items():
    o = unisci(lst, "Pale_" + nome)
    # origine al centro della ventola, così nel sito può girare su se stessa
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    pale_unite.append(o)

# ---------------------------------------------------------------- UV di cottura
def uv_cottura(oggetti, margine):
    for o in oggetti:
        uvs = o.data.uv_layers
        if "BakeUV" not in uvs:
            uvs.new(name="BakeUV")
        uvs.active = uvs["BakeUV"]
        if "UVMap" in uvs:
            uvs["UVMap"].active_render = True
    bpy.ops.object.select_all(action="DESELECT")
    for o in oggetti:
        o.select_set(True)
    bpy.context.view_layer.objects.active = oggetti[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margine, area_weight=0.0, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")

RISOLUZIONE = {"stanza": 2048, "scrivania": 4096, "pc": 2048, "extra": 2048}
for g, o in uniti.items():
    if g == "pc":
        uv_cottura([o] + pale_unite, 0.004)
    else:
        uv_cottura([o], 0.002 if RISOLUZIONE[g] >= 4096 else 0.003)

# ---------------------------------------------------------------- strati di luce
luci = [o for o in bpy.data.objects if o.type == "LIGHT"]
colore_luci = {o.name: tuple(o.data.color) for o in luci}
emissioni = {}
for m in bpy.data.materials:
    if m.node_tree and "Principled BSDF" in m.node_tree.nodes:
        p = m.node_tree.nodes["Principled BSDF"]
        emissioni[m.name] = (p.inputs["Emission Strength"].default_value, tuple(p.inputs["Emission Color"].default_value))
mondo = scena.world.node_tree.nodes["Background"].inputs["Strength"]
forza_mondo = mondo.default_value

LUCI_GIORNO = ("GiornoFinestra", "GiornoSole", "GiornoRiempimento")
LUCI_LAMPADA = ("LuceLampada",)
# nel giorno restano accesi solo PC e barra del monitor
LUCI_SEMPRE = ("LucePC", "LucePCBasso", "LuceBarra", "LuceBarraMuro")

def strato(nome):
    """base = sera/notte senza LED e senza lampada; lampada = sola lampada da scrivania;
    led = soli LED (bianchi, il colore lo dà il sito); giorno = luce della finestra + PC e barra."""
    for o in luci:
        o.hide_render = False
        o.data.color = colore_luci[o.name]
    mondo.default_value = forza_mondo
    for mn, (f, c) in emissioni.items():
        p = bpy.data.materials[mn].node_tree.nodes["Principled BSDF"]
        p.inputs["Emission Strength"].default_value = f
        p.inputs["Emission Color"].default_value = c
    def spegni_emissioni(tieni_non_led):
        for mn, (f, c) in emissioni.items():
            p = bpy.data.materials[mn].node_tree.nodes["Principled BSDF"]
            if mn in MAT_LED or (f > 0 and not tieni_non_led):
                p.inputs["Emission Strength"].default_value = 0
    if nome == "base":
        for o in luci:
            if o.name in LUCI_LED + LUCI_GIORNO + LUCI_LAMPADA:
                o.hide_render = True
        spegni_emissioni(True)
    elif nome == "giorno":
        for o in luci:
            o.hide_render = o.name not in LUCI_GIORNO + LUCI_SEMPRE
        spegni_emissioni(True)
        bpy.data.materials["Lampada_Fungo"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0
    elif nome == "lampada":
        mondo.default_value = 0
        for o in luci:
            o.hide_render = o.name not in LUCI_LAMPADA
        spegni_emissioni(False)
    else:  # led
        mondo.default_value = 0
        for o in luci:
            if o.name in LUCI_LED:
                o.data.color = (1, 1, 1)
            else:
                o.hide_render = True
        for mn, (f, c) in emissioni.items():
            p = bpy.data.materials[mn].node_tree.nodes["Principled BSDF"]
            if mn in MAT_LED:
                p.inputs["Emission Color"].default_value = (1, 1, 1, 1)
            elif f > 0:
                p.inputs["Emission Strength"].default_value = 0
# ---------------------------------------------------------------- cottura
def prepara_bersaglio(oggetti, img):
    for o in oggetti:
        for slot in o.material_slots:
            m = slot.material
            if not m or not m.node_tree:
                continue
            nt = m.node_tree
            n = nt.nodes.get("BERSAGLIO") or nt.nodes.new("ShaderNodeTexImage")
            n.name = "BERSAGLIO"
            n.image = img
            n.select = True
            nt.nodes.active = n

def cuoci(g, campioni, strati=("base", "led", "lampada", "giorno")):
    oggetti = [uniti[g]] + (pale_unite if g == "pc" else [])
    r = RISOLUZIONE[g]
    scena.render.engine = "CYCLES"
    scena.cycles.samples = campioni
    b = scena.render.bake
    b.margin = 12
    b.margin_type = "EXTEND"
    b.use_pass_direct = b.use_pass_indirect = True
    b.use_pass_diffuse = b.use_pass_emit = b.use_pass_transmission = True
    b.use_pass_glossy = False
    tempi = {}
    for s in strati:
        t0 = time.time()
        strato(s)
        nome_img = f"{g}_{s}"
        img = bpy.data.images.get(nome_img)
        if img:
            bpy.data.images.remove(img)
        img = bpy.data.images.new(nome_img, r, r, float_buffer=True, alpha=False)
        prepara_bersaglio(oggetti, img)
        bpy.ops.object.select_all(action="DESELECT")
        for o in oggetti:
            o.select_set(True)
        bpy.context.view_layer.objects.active = oggetti[0]
        bpy.ops.object.bake(type="COMBINED")
        # salvo come la vede la camera (AgX), così nel sito basta mostrarla
        st = scena.render.image_settings
        st.file_format = "WEBP"
        st.quality = 88 if s in ("base", "giorno") else 80
        st.color_mode = "RGB"
        img.save_render(os.path.join(OUT, nome_img + ".webp"), scene=scena)
        # libero subito la memoria: le immagini 4096 in virgola mobile pesano molto
        for o in oggetti:
            for slot in o.material_slots:
                n = slot.material.node_tree.nodes.get("BERSAGLIO") if slot.material and slot.material.node_tree else None
                if n: n.image = None
        bpy.data.images.remove(img)
        tempi[s] = round(time.time() - t0, 1)
    ripristina()
    return tempi

def ripristina():
    for o in luci:
        o.hide_render = o.name in LUCI_GIORNO
        o.data.color = colore_luci[o.name]
    mondo.default_value = forza_mondo
    for mn, (f, c) in emissioni.items():
        p = bpy.data.materials[mn].node_tree.nodes["Principled BSDF"]
        p.inputs["Emission Strength"].default_value = f
        p.inputs["Emission Color"].default_value = c

# ---------------------------------------------------------------- esportazione per il sito
import json
from mathutils import Vector, Matrix

def a_three(v):
    """Da Blender (Z in alto) a three.js (Y in alto)."""
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]

def esporta():
    C_EXP = bpy.data.collections.get("Esporta") or bpy.data.collections.new("Esporta")
    if C_EXP.name not in scena.collection.children:
        scena.collection.children.link(C_EXP)
    for o in list(C_EXP.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    esportati = []

    def mat_semplice(nome):
        return bpy.data.materials.get("WEB_" + nome) or bpy.data.materials.new("WEB_" + nome)

    def prepara(o, nome, mat, uv_tieni):
        c = o.copy()
        c.data = o.data.copy()
        c.name = nome
        C_EXP.objects.link(c)
        uvs = c.data.uv_layers
        for l in [l.name for l in uvs if l.name != uv_tieni]:
            uvs.remove(uvs[l])
        if len(uvs):
            uvs[0].name = "UVMap"
        c.data.materials.clear()
        c.data.materials.append(mat)
        for p in c.data.polygons:
            p.material_index = 0
        esportati.append(c)
        return c

    for g, o in uniti.items():
        prepara(o, "Cotto_" + g, mat_semplice(g), "BakeUV")
    ventole = {}
    for o in pale_unite:
        nome = o.name.replace("Pale_", "")
        prepara(o, "Pale_" + nome, mat_semplice("pc"), "BakeUV")
        cornice = bpy.data.objects.get(nome + "_Cornice")
        asse = (cornice.matrix_world.to_3x3() @ Vector((0, 0, 1))).normalized() if cornice else Vector((0, 0, 1))
        ventole[nome] = {"centro": a_three(o.matrix_world.translation), "asse": a_three(asse)}
    for o in vivi:
        if o.type != "MESH":
            continue
        if o.name.startswith("Mirino") or o.name in ("CampoPassword", "QuadratinoOro"):
            continue
        c = copia_valutata(o)
        C_EXP.objects.link(c)
        nome = o.name
        mat = mat_semplice("vetro" if nome.startswith("PCVetro") else nome)
        uvs = c.data.uv_layers
        c.data.materials.clear()
        c.data.materials.append(mat)
        c.name = nome
        esportati.append(c)

    bpy.ops.object.select_all(action="DESELECT")
    for o in esportati:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = esportati[0]
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, "stanza.glb"), export_format="GLB", use_selection=True,
        export_materials="PLACEHOLDER", export_normals=False, export_tangents=False,
        export_texcoords=True, export_yup=True, export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_texcoord_quantization=12)

    # misure utili al codice del sito
    sc = bpy.data.objects["Schermo"]
    vs = [sc.matrix_world @ v.co for v in sc.data.vertices]
    cen = sum(vs, Vector()) / len(vs)
    cam = bpy.data.objects["Camera"]
    mira = bpy.data.objects["Mira"]
    dati = {
        "schermo": {"centro": a_three(cen), "larghezza": round(max(v.x for v in vs) - min(v.x for v in vs), 4),
                    "altezza": round(max(v.z for v in vs) - min(v.z for v in vs), 4)},
        "camera": {"posizione": a_three(cam.location), "mira": a_three(mira.location), "lente_mm": cam.data.lens},
        "ventole": ventole,
        "poster": {o.name: a_three(o.matrix_world.translation) for o in vivi if o.name.endswith("_Poster")},
    }
    with open(os.path.join(OUT, "stanza.json"), "w", encoding="utf8") as f:
        json.dump(dati, f, indent=1)
    return dati
