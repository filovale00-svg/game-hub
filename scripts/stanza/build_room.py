# Game Hub - gaming room (Forna). Costruisce la stanza da zero in Blender.
# Unità: metri, Z verso l'alto. Muro di fondo sul piano y=0, muro destro a x=MURO_DX.
import bpy, math, os
from mathutils import Vector, Euler, Matrix

BASE = os.path.dirname(__file__) if "__file__" in dir() else ""
BASE = globals().get("BASE_DIR", BASE)
TEX = os.path.join(BASE, "tex")
ASSETS = os.path.join(BASE, "assets")

PIANO = 0.75          # altezza scrivania
MURO_DX = 1.45        # muro destro
ALTEZZA = 2.7

# ---------------------------------------------------------------- pulizia
def pulisci():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.curves,
                 bpy.data.cameras, bpy.data.images, bpy.data.node_groups):
        for b in list(coll):
            if b.users == 0:
                coll.remove(b)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)

pulisci()
scena = bpy.context.scene

def collezione(nome):
    c = bpy.data.collections.new(nome)
    scena.collection.children.link(c)
    return c

C_STANZA = collezione("Stanza")
C_SCRIVANIA = collezione("Scrivania")
C_PC = collezione("PC")
C_DECOR = collezione("Decorazioni")
C_LUCI = collezione("Luci")

def metti(o, coll):
    for c in o.users_collection:
        c.objects.unlink(o)
    coll.objects.link(o)
    return o

# ---------------------------------------------------------------- materiali
def mat_base(nome, colore=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.get(nome) or bpy.data.materials.new(nome)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*colore, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if "emissione" in kw:
        p.inputs["Emission Color"].default_value = (*kw["emissione"], 1)
        p.inputs["Emission Strength"].default_value = kw.get("forza", 1.0)
    if "vetro" in kw:
        p.inputs["Transmission Weight"].default_value = 1.0
        p.inputs["IOR"].default_value = 1.5
    if "coat" in kw:
        p.inputs["Coat Weight"].default_value = kw["coat"]
        p.inputs["Coat Roughness"].default_value = 0.08
    if "sheen" in kw:
        p.inputs["Sheen Weight"].default_value = kw["sheen"]
    return m

def mat_texture(nome, cartella, scala=1.0, tinta=None, rough_mult=1.0, normal=1.0, coat=0.0):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    p = n["Principled BSDF"]
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scala, scala, scala)
    l.new(tc.outputs["Object"], mp.inputs["Vector"])
    def img(file, colore=True):
        t = n.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.join(TEX, cartella, file), check_existing=True)
        t.projection = "BOX"
        t.projection_blend = 0.25
        if not colore:
            t.image.colorspace_settings.name = "Non-Color"
        l.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t
    d = img("Diffuse.jpg")
    if tinta:
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        l.new(d.outputs["Color"], mix.inputs["A"])
        mix.inputs["B"].default_value = (*tinta, 1)
        l.new(mix.outputs["Result"], p.inputs["Base Color"])
    else:
        l.new(d.outputs["Color"], p.inputs["Base Color"])
    r = img("Rough.jpg", False)
    mr = n.new("ShaderNodeMath"); mr.operation = "MULTIPLY"; mr.inputs[1].default_value = rough_mult
    l.new(r.outputs["Color"], mr.inputs[0]); l.new(mr.outputs[0], p.inputs["Roughness"])
    nm = img("nor_gl.jpg", False)
    nn = n.new("ShaderNodeNormalMap"); nn.inputs["Strength"].default_value = normal
    l.new(nm.outputs["Color"], nn.inputs["Color"]); l.new(nn.outputs["Normal"], p.inputs["Normal"])
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = 0.15
    return m

# Palette di Game Hub: borgogna, oro scuro, nero, bianco caldo
BORGOGNA = (0.42, 0.035, 0.07)
ORO = (0.62, 0.40, 0.13)
LUCE_CALDA = (1.0, 0.62, 0.32)      # circa 2700K

M_MURO = mat_texture("Muro", "painted_plaster_wall", 3.0, tinta=(0.44, 0.38, 0.33), normal=0.35)
M_PAVIMENTO = mat_texture("Parquet", "herringbone_parquet", 2.2, tinta=(0.55, 0.42, 0.33), rough_mult=0.9, normal=0.6, coat=0.2)
M_NOCE = mat_texture("Noce", "black_walnut_veneer_01", 1.0, tinta=(0.85, 0.72, 0.62), rough_mult=0.75, normal=0.3, coat=0.35)
M_TAPPETO = mat_texture("Tappeto", "knitted_fleece", 3.0, tinta=(0.75, 0.70, 0.64), normal=1.0)
M_METALLO_NERO = mat_base("MetalloNero", (0.02, 0.02, 0.022), 0.38, 0.85)
M_PLASTICA_NERA = mat_base("PlasticaNera", (0.018, 0.018, 0.02), 0.45)
M_PLASTICA_BIANCA = mat_base("PlasticaBianca", (0.78, 0.76, 0.73), 0.35)
M_GOMMA = mat_base("Gomma", (0.01, 0.01, 0.01), 0.85)
M_TAPPETINO = mat_base("Tappetino", (0.035, 0.03, 0.03), 0.9, sheen=0.4)
M_VETRO = mat_base("VetroFume", (0.6, 0.6, 0.62), 0.02, vetro=True)
M_SCHERMO_SPENTO = mat_base("SchermoNero", (0.005, 0.005, 0.006), 0.15)
M_ORO = mat_base("Oro", ORO, 0.32, 1.0)
M_TESSUTO_CASSA = mat_base("TelaCassa", (0.03, 0.028, 0.028), 0.95, sheen=0.6)
M_CARTA = mat_base("Carta", (0.80, 0.77, 0.71), 0.85)
M_CORNICE = mat_base("CorniceNera", (0.015, 0.014, 0.014), 0.5)
M_FOGLIA = mat_base("Foglia", (0.04, 0.12, 0.03), 0.55, sheen=0.3)

def led(nome, colore, forza):
    return mat_base(nome, (0.0, 0.0, 0.0), 0.5, emissione=colore, forza=forza)

M_LED = led("LED_Accento", (1.0, 0.07, 0.13), 1.5)         # borgogna, strisce nascoste
M_LED_VENTOLE = led("LED_Ventole", (1.0, 0.86, 0.78), 0.7)
M_LED_BARRA = led("LED_Barra", (1.0, 0.80, 0.62), 8.0)
M_LAMPADA_FUNGO = led("Lampada_Fungo", LUCE_CALDA, 18.0)
M_HEX = led("Esagoni", (1.0, 0.55, 0.30), 0.8)

# ---------------------------------------------------------------- geometria
def box(nome, dim, pos, mat, coll, bevel=0.003, seg=2, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos, rotation=rot)
    o = bpy.context.object
    o.name = nome
    o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        b = o.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = seg
        b.limit_method = "ANGLE"
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth_by_angle()
    return metti(o, coll)

def cilindro(nome, r, h, pos, mat, coll, rot=(0, 0, 0), vert=48, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=pos, rotation=rot, vertices=vert)
    o = bpy.context.object
    o.name = nome
    if bevel:
        b = o.modifiers.new("Bevel", "BEVEL"); b.width = bevel; b.segments = 2; b.limit_method = "ANGLE"
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth_by_angle()
    return metti(o, coll)

def toro(nome, R, r, pos, mat, coll, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=pos, rotation=rot,
                                     major_segments=64, minor_segments=12)
    o = bpy.context.object
    o.name = nome
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return metti(o, coll)

# ---- stanza
box("MuroFondo", (4.2, 0.08, ALTEZZA), (-0.65, -0.04, ALTEZZA / 2), M_MURO, C_STANZA, bevel=0)
box("MuroDestro", (0.08, 4.6, ALTEZZA), (MURO_DX + 0.04, 2.25, ALTEZZA / 2), M_MURO, C_STANZA, bevel=0)
box("MuroSinistro", (0.08, 4.6, ALTEZZA), (-2.79, 2.25, ALTEZZA / 2), M_MURO, C_STANZA, bevel=0)
box("MuroDietro", (4.3, 0.08, ALTEZZA), (-0.65, 4.55, ALTEZZA / 2), M_MURO, C_STANZA, bevel=0)
box("Pavimento", (4.3, 4.6, 0.04), (-0.65, 2.25, -0.02), M_PAVIMENTO, C_STANZA, bevel=0)
box("Soffitto", (4.3, 4.6, 0.04), (-0.65, 2.25, ALTEZZA + 0.02), mat_base("Soffitto", (0.5, 0.47, 0.44), 0.9), C_STANZA, bevel=0)
box("Battiscopa", (4.2, 0.012, 0.08), (-0.65, 0.006, 0.04), mat_base("Battiscopa", (0.5, 0.47, 0.44), 0.6), C_STANZA, bevel=0.001)
box("BattiscopaDx", (0.012, 4.5, 0.08), (MURO_DX - 0.006, 2.25, 0.04), bpy.data.materials["Battiscopa"], C_STANZA, bevel=0.001)

# ---- scrivania (piano in noce, gambe in metallo nero)
LARGH = 1.9
X0 = -0.12   # centro scrivania
box("PianoScrivania", (LARGH, 0.75, 0.03), (X0, 0.43, PIANO - 0.015), M_NOCE, C_SCRIVANIA, bevel=0.004, seg=3)
for sx in (-1, 1):
    x = X0 + sx * (LARGH / 2 - 0.08)
    box(f"Gamba{sx}", (0.06, 0.6, 0.03), (x, 0.43, 0.015), M_METALLO_NERO, C_SCRIVANIA)
    box(f"Colonna{sx}", (0.07, 0.05, PIANO - 0.06), (x, 0.43, (PIANO - 0.03) / 2 + 0.01), M_METALLO_NERO, C_SCRIVANIA)
box("Traversa", (LARGH - 0.2, 0.05, 0.06), (X0, 0.43, PIANO - 0.06), M_METALLO_NERO, C_SCRIVANIA)
# alzata per il monitor
box("Alzata", (1.0, 0.24, 0.022), (-0.15, 0.17, PIANO + 0.09), M_NOCE, C_SCRIVANIA, bevel=0.004, seg=3)
for sx in (-1, 1):
    box(f"PiedeAlzata{sx}", (0.018, 0.2, 0.08), (-0.15 + sx * 0.47, 0.17, PIANO + 0.04), M_METALLO_NERO, C_SCRIVANIA)
box("Tappetino", (0.92, 0.38, 0.004), (-0.15, 0.55, PIANO + 0.002), M_TAPPETINO, C_SCRIVANIA, bevel=0.002)

# ---- monitor 27"
MON = Vector((-0.15, 0.15, PIANO + 0.1))   # centrato sotto la mensola
SCR_W, SCR_H = 0.60, 0.338
CENTRO_SCHERMO = Vector((MON.x, 0.135, MON.z + 0.22))
box("MonitorScocca", (SCR_W + 0.012, 0.02, SCR_H + 0.03), CENTRO_SCHERMO + Vector((0, -0.006, -0.008)), M_PLASTICA_NERA, C_SCRIVANIA, bevel=0.004)
box("MonitorRetro", (0.3, 0.04, 0.2), CENTRO_SCHERMO + Vector((0, -0.035, -0.02)), M_PLASTICA_NERA, C_SCRIVANIA, bevel=0.015)
box("MonitorAsta", (0.035, 0.02, 0.2), (MON.x, 0.095, MON.z + 0.09), M_METALLO_NERO, C_SCRIVANIA)
box("MonitorBase", (0.2, 0.15, 0.008), (MON.x, 0.12, MON.z + 0.004), M_METALLO_NERO, C_SCRIVANIA, bevel=0.003)
# schermo: piano emissivo con l'interfaccia (nel sito diventa una texture viva)
bpy.ops.mesh.primitive_plane_add(size=1, location=CENTRO_SCHERMO + Vector((0, 0.0045, 0)), rotation=(math.pi / 2, 0, math.pi))
schermo = bpy.context.object
schermo.name = "Schermo"
schermo.scale = (SCR_W, SCR_H, 1)
bpy.ops.object.transform_apply(scale=True)
M_SCHERMO = bpy.data.materials.new("SchermoAcceso")
M_SCHERMO.use_nodes = True
nt = M_SCHERMO.node_tree
p = nt.nodes["Principled BSDF"]
p.inputs["Base Color"].default_value = (0, 0, 0, 1)
p.inputs["Roughness"].default_value = 0.12
grad = nt.nodes.new("ShaderNodeTexGradient"); grad.gradient_type = "SPHERICAL"
tc = nt.nodes.new("ShaderNodeTexCoord")
mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Location"].default_value = (0.5, 0.5, 0); mp.inputs["Scale"].default_value = (0.8, 1.4, 1)
nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
mp2 = nt.nodes.new("ShaderNodeVectorMath"); mp2.operation = "SUBTRACT"; mp2.inputs[1].default_value = (0.5, 0.5, 0)
nt.links.new(tc.outputs["Generated"], mp2.inputs[0])
mp3 = nt.nodes.new("ShaderNodeVectorMath"); mp3.operation = "MULTIPLY"; mp3.inputs[1].default_value = (1.4, 2.2, 1)
nt.links.new(mp2.outputs[0], mp3.inputs[0])
nt.links.new(mp3.outputs[0], grad.inputs["Vector"])
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.012, 0.004, 0.006, 1)
ramp.color_ramp.elements[1].color = (0.30, 0.035, 0.06, 1)
nt.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], p.inputs["Emission Color"])
p.inputs["Emission Strength"].default_value = 3.0
schermo.data.materials.append(M_SCHERMO)
metti(schermo, C_SCRIVANIA)

# scritte sullo schermo (anteprima: nel sito le disegna il codice)
def testo(nome, s, pos, size, mat, coll, align="CENTER"):
    bpy.ops.object.text_add(location=pos, rotation=(math.pi / 2, 0, math.pi))
    o = bpy.context.object
    o.name = nome
    o.data.body = s
    o.data.size = size
    o.data.align_x = align
    o.data.align_y = "CENTER"
    o.data.materials.append(mat)
    return metti(o, coll)

M_TESTO_SCHERMO = led("TestoSchermo", (1.0, 0.95, 0.9), 6.0)
M_ORO_SCHERMO = led("OroSchermo", (0.85, 0.55, 0.2), 6.0)
zs = CENTRO_SCHERMO.y + 0.006
testo("ScrittaTitolo", "Game Hub", (CENTRO_SCHERMO.x - 0.006, zs, CENTRO_SCHERMO.z + 0.04), 0.05, M_TESTO_SCHERMO, C_SCRIVANIA)
box("QuadratinoOro", (0.011, 0.001, 0.011), (CENTRO_SCHERMO.x - 0.125, zs, CENTRO_SCHERMO.z + 0.03), M_ORO_SCHERMO, C_SCRIVANIA, bevel=0)
box("CampoPassword", (0.2, 0.001, 0.028), (CENTRO_SCHERMO.x, zs, CENTRO_SCHERMO.z - 0.04), led("CampoPw", (0.5, 0.35, 0.33), 0.6), C_SCRIVANIA, bevel=0)
for sx in (-1, 1):
    for sz in (-1, 1):
        box(f"Mirino{sx}{sz}a", (0.022, 0.001, 0.003), (CENTRO_SCHERMO.x + sx * 0.25, zs, CENTRO_SCHERMO.z + sz * 0.13), M_ORO_SCHERMO, C_SCRIVANIA, bevel=0)
        box(f"Mirino{sx}{sz}b", (0.003, 0.001, 0.022), (CENTRO_SCHERMO.x + sx * 0.26, zs, CENTRO_SCHERMO.z + sz * 0.12), M_ORO_SCHERMO, C_SCRIVANIA, bevel=0)

# barra luminosa sopra il monitor
top = CENTRO_SCHERMO.z + SCR_H / 2 + 0.01
cilindro("BarraLuce", 0.011, 0.46, (MON.x, 0.13, top + 0.02), M_METALLO_NERO, C_SCRIVANIA, rot=(0, math.pi / 2, 0))
box("BarraLuceLED", (0.44, 0.006, 0.003), (MON.x, 0.138, top + 0.009), M_LED_BARRA, C_SCRIVANIA, bevel=0)
box("BarraClip", (0.04, 0.05, 0.02), (MON.x, 0.12, top + 0.005), M_METALLO_NERO, C_SCRIVANIA)

# ---- casse
for sx in (-1, 1):
    x = MON.x + sx * 0.43
    c = Vector((x, 0.19, PIANO + 0.122))
    box(f"Cassa{sx}", (0.135, 0.16, 0.22), (c.x, c.y, PIANO + 0.1 + 0.11), M_NOCE, C_SCRIVANIA, bevel=0.006, seg=3)
    box(f"CassaFronte{sx}", (0.125, 0.004, 0.21), (c.x, c.y + 0.08, PIANO + 0.21), M_TESSUTO_CASSA, C_SCRIVANIA, bevel=0.002)
    cilindro(f"Woofer{sx}", 0.045, 0.01, (c.x, c.y + 0.084, PIANO + 0.17), M_GOMMA, C_SCRIVANIA, rot=(math.pi / 2, 0, 0))
    cilindro(f"WooferCono{sx}", 0.02, 0.012, (c.x, c.y + 0.086, PIANO + 0.17), M_PLASTICA_NERA, C_SCRIVANIA, rot=(math.pi / 2, 0, 0))
    cilindro(f"Tweeter{sx}", 0.016, 0.01, (c.x, c.y + 0.084, PIANO + 0.265), M_GOMMA, C_SCRIVANIA, rot=(math.pi / 2, 0, 0))
    toro(f"TweeterAnello{sx}", 0.018, 0.0025, (c.x, c.y + 0.087, PIANO + 0.265), M_ORO, C_SCRIVANIA, rot=(math.pi / 2, 0, 0))

# ---- tastiera e mouse
KB = Vector((-0.18, 0.53, PIANO + 0.004))
box("TastieraBase", (0.36, 0.125, 0.022), (KB.x, KB.y, KB.z + 0.011), M_PLASTICA_BIANCA, C_SCRIVANIA, bevel=0.004, rot=(0.06, 0, 0))
bpy.ops.mesh.primitive_cube_add(size=1, location=(KB.x - 0.152, KB.y + 0.01, KB.z + 0.0))
tasto = bpy.context.object
tasto.name = "Tasti"
tasto.scale = (0.0165, 0.0165, 0.01)
bpy.ops.object.transform_apply(scale=True)
bv = tasto.modifiers.new("Bevel", "BEVEL"); bv.width = 0.002; bv.segments = 2
a1 = tasto.modifiers.new("Righe", "ARRAY"); a1.count = 17; a1.relative_offset_displace = (1.15, 0, 0)
a2 = tasto.modifiers.new("Colonne", "ARRAY"); a2.count = 5; a2.relative_offset_displace = (0, 1.15, 0.12)
M_TASTI = mat_base("Tasti", (0.68, 0.65, 0.61), 0.55)
tasto.data.materials.append(M_TASTI)
tasto.rotation_euler = (0.06, 0, 0)
metti(tasto, C_SCRIVANIA)
box("TastoInvio", (0.03, 0.017, 0.011), (KB.x + 0.155, KB.y + 0.0, KB.z + 0.032), mat_base("TastoBorgogna", BORGOGNA, 0.5), C_SCRIVANIA, bevel=0.002, rot=(0.06, 0, 0))
box("TastoEsc", (0.0165, 0.0165, 0.011), (KB.x - 0.16, KB.y + 0.045, KB.z + 0.036), bpy.data.materials["TastoBorgogna"], C_SCRIVANIA, bevel=0.002, rot=(0.06, 0, 0))
# mouse: ellissoide schiacciato
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0.15, 0.55, PIANO + 0.016), segments=32, ring_count=16)
mouse = bpy.context.object
mouse.name = "Mouse"
mouse.scale = (0.032, 0.058, 0.02)
bpy.ops.object.transform_apply(scale=True)
mouse.data.materials.append(M_PLASTICA_NERA)
bpy.ops.object.shade_smooth()
metti(mouse, C_SCRIVANIA)

# ---- PC: case a doppia camera come nelle reference (vetro laterale grande + vetro frontale, angolo senza montante).
# Il vetro laterale guarda la stanza (+y), il vetro frontale guarda il monitor (-x). Dentro, come in un PC vero:
# scheda madre sulla parete di fondo, scheda video orizzontale sotto la CPU, colonna di 3 ventole accanto alla
# scheda madre (rivolte verso il vetro), 3 ventole sul fondo, 3 sotto il radiatore sul tetto, 1 di scarico sul retro.
# Coordinate del case: L = lunghezza (+ verso il fronte), P = profondità (+ verso il vetro laterale), H = altezza.
PCL, PCW, PCH = 0.40, 0.26, 0.47
PCC = Vector((0.62, 0.075 + PCW / 2, PIANO + 0.02 + PCH / 2))   # in fondo a sinistra, contro il muro
def pcv(L, P, H):
    return PCC + Vector((-L, P, H))
def pcbox(nome, dim, off, mat, bevel=0.003):
    return box(nome, dim, pcv(*off), mat, C_PC, bevel=bevel)
for sl in (-1, 1):
    for sp in (-1, 1):
        pcbox(f"PiedePC{sl}{sp}", (0.05, 0.04, 0.02), (sl * 0.15, sp * 0.09, -PCH / 2 - 0.01), M_METALLO_NERO)
pcbox("PCFondo", (PCL, PCW, 0.025), (0, 0, -PCH / 2 + 0.0125), M_METALLO_NERO)
pcbox("PCTetto", (PCL, PCW, 0.025), (0, 0, PCH / 2 - 0.0125), M_METALLO_NERO)
pcbox("PCRetro", (0.012, PCW, PCH), (-PCL / 2 + 0.006, 0, 0), M_METALLO_NERO)
pcbox("PCParete", (PCL, 0.012, PCH), (0, -PCW / 2 + 0.006, 0), M_METALLO_NERO)
pcbox("PCVetroLato", (PCL - 0.02, 0.005, PCH - 0.05), (0, PCW / 2 - 0.004, 0), M_VETRO, bevel=0.001)
pcbox("PCVetroFronte", (0.005, PCW - 0.02, PCH - 0.05), (PCL / 2 - 0.004, 0, 0), M_VETRO, bevel=0.001)
# scheda madre sulla parete di fondo, con pannello I/O verso il retro
M_SCHEDA = mat_base("SchedaMadre", (0.03, 0.03, 0.032), 0.5, 0.3)
pcbox("SchedaMadre", (0.21, 0.006, 0.26), (-0.075, -0.115, 0.06), M_SCHEDA, bevel=0.001)
pcbox("SchedaIO", (0.03, 0.025, 0.08), (-0.165, -0.1, 0.14), M_METALLO_NERO)
pcbox("SchedaVRM", (0.07, 0.015, 0.02), (-0.09, -0.105, 0.172), M_METALLO_NERO)
pcbox("Cavo24pin", (0.012, 0.02, 0.1), (0.045, -0.105, 0.06), mat_base("CavoGuaina", (0.02, 0.02, 0.022), 0.55))
# scheda video orizzontale sotto la CPU: esce dalla scheda madre verso il vetro, ventole verso il basso
pcbox("GPU", (0.24, 0.12, 0.05), (-0.065, -0.058, -0.035), mat_base("GPUScocca", (0.05, 0.05, 0.055), 0.35, 0.8))
pcbox("GPULed", (0.2, 0.003, 0.008), (-0.065, 0.0035, -0.02), M_LED, bevel=0)
pcbox("StaffePCI", (0.006, 0.12, 0.07), (-0.185, -0.058, -0.05), M_METALLO_NERO, bevel=0.001)
# pompa del liquido sulla CPU con anello luminoso rivolto al vetro, e quattro banchi di RAM
cilindro("PompaCPU", 0.03, 0.03, pcv(-0.07, -0.097, 0.09), M_METALLO_NERO, C_PC, rot=(math.pi / 2, 0, 0))
toro("PompaAnello", 0.024, 0.003, pcv(-0.07, -0.081, 0.09), M_LED_VENTOLE, C_PC, rot=(math.pi / 2, 0, 0))
for i in range(4):
    pcbox(f"RAM{i}", (0.007, 0.03, 0.075), (-0.012 + i * 0.01, -0.097, 0.1), M_METALLO_NERO, bevel=0.001)
    pcbox(f"RAMLed{i}", (0.006, 0.026, 0.004), (-0.012 + i * 0.01, -0.097, 0.139), M_LED_VENTOLE, bevel=0)
# radiatore sul tetto
pcbox("Radiatore", (0.38, 0.12, 0.026), (0, -0.02, PCH / 2 - 0.025 - 0.013), M_METALLO_NERO, bevel=0.002)
# tubi del liquido (curve)
def tubo(nome, punti, r, mat, coll):
    cu = bpy.data.curves.new(nome, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 4
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(punti) - 1)
    for bp, pt in zip(sp.bezier_points, punti):
        bp.co = pt
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    o = bpy.data.objects.new(nome, cu)
    o.data.materials.append(mat)
    coll.objects.link(o)
    return o
M_TUBO = mat_base("TuboNero", (0.02, 0.02, 0.02), 0.35, sheen=0.2)
for k, dl in enumerate((0.0, 0.022)):
    tubo(f"TuboAIO{k}", [pcv(-0.06 + dl, -0.082, 0.1), pcv(0.03 + dl, -0.03, 0.135), pcv(0.16 + dl * 0.5, -0.04, 0.19)], 0.006, M_TUBO, C_PC)

def ventola(nome, centro, rot, d=0.12):
    """Ventola 120 mm: cornice, anello LED, mozzo e pale."""
    parti = []
    eul = Euler(rot)
    def off(v):
        v = Vector(v); v.rotate(eul); return centro + v
    fr = box(nome + "_Cornice", (d, d, 0.025), centro, M_PLASTICA_NERA, C_PC, bevel=0.006, rot=rot)
    toro(nome + "_Anello", d * 0.43, 0.004, off((0, 0, 0.0125)), M_LED_VENTOLE, C_PC, rot=rot)
    toro(nome + "_Anello2", d * 0.43, 0.004, off((0, 0, -0.0125)), M_LED_VENTOLE, C_PC, rot=rot)
    cilindro(nome + "_Mozzo", d * 0.16, 0.022, centro, mat_base("MozzoBianco", (0.7, 0.68, 0.66), 0.4), C_PC, rot=rot)
    for i in range(9):
        a = i * 2 * math.pi / 9
        bpy.ops.mesh.primitive_cube_add(size=1)
        pa = bpy.context.object
        pa.name = f"{nome}_Pala{i}"
        pa.scale = (d * 0.27, d * 0.09, 0.002)
        bpy.ops.object.transform_apply(scale=True)
        pa.location = (d * 0.21, 0, 0)
        bpy.ops.object.transform_apply(location=True)
        pa.rotation_euler = (0.45, 0, a)
        bpy.ops.object.transform_apply(rotation=True)
        pa.rotation_euler = rot
        pa.location = centro
        pa.data.materials.append(mat_base("PalaFume", (0.25, 0.24, 0.24), 0.3, vetro=True))
        metti(pa, C_PC)
    return fr

VERSO_VETRO = (-math.pi / 2, 0, 0)     # asse della ventola verso +y, cioè verso il vetro laterale
for i in range(3):   # colonna accanto alla scheda madre, sulla parete di fondo, guarda il vetro
    ventola(f"VentolaLato{i}", pcv(0.128, -PCW / 2 + 0.012 + 0.0135, -0.127 + i * 0.127), VERSO_VETRO)
for i in range(3):   # sul fondo, soffiano verso l'alto
    ventola(f"VentolaFondo{i}", pcv(-0.125 + i * 0.125, 0.0, -PCH / 2 + 0.025 + 0.0135), (0, 0, 0))
for i in range(3):   # sotto il radiatore
    ventola(f"VentolaTetto{i}", pcv(-0.125 + i * 0.125, -0.02, PCH / 2 - 0.051 - 0.0135), (0, 0, 0))
# scarico sul retro, in alto
ventola("VentolaRetro", pcv(-PCL / 2 + 0.012 + 0.0135, -0.02, 0.07), (0, math.pi / 2, 0))
# strisce LED lungo il bordo basso dei due vetri (come nelle reference)
pcbox("PCStrisciaLED", (PCL - 0.04, 0.004, 0.004), (0, PCW / 2 - 0.012, -PCH / 2 + 0.03), M_LED_VENTOLE, bevel=0)
pcbox("PCStrisciaLED2", (0.004, PCW - 0.04, 0.004), (PCL / 2 - 0.012, 0, -PCH / 2 + 0.03), M_LED_VENTOLE, bevel=0)

# ---- mensole sospese in noce con strisce LED nascoste: un profilo nero contro il muro, sotto e sopra,
# con la striscia rivolta verso il muro. Dalla stanza non si vede la striscia, solo la luce che sfuma sul muro.
def mensola(nome, x, z, larg, prof=0.22):
    box(nome, (larg, prof, 0.03), (x, prof / 2, z), M_NOCE, C_DECOR, bevel=0.004, seg=3)
    for lato, dz in (("Sotto", -0.021), ("Sopra", 0.021)):
        box(nome + f"_Profilo{lato}", (larg - 0.06, 0.012, 0.012), (x, 0.016, z + dz), M_METALLO_NERO, C_DECOR, bevel=0.001)
        box(nome + f"_LED{lato}", (larg - 0.08, 0.002, 0.006), (x, 0.0095, z + dz), M_LED, C_DECOR, bevel=0)
    for sx in (-1, 1):
        box(nome + f"_Staffa{sx}", (0.02, prof - 0.03, 0.04), (x + sx * (larg / 2 - 0.12), (prof - 0.03) / 2, z - 0.035), M_METALLO_NERO, C_DECOR)
MENSOLA1 = PIANO + 0.8     # sopra il monitor
MENSOLA2 = PIANO + 1.15
mensola("Mensola1", -0.15, MENSOLA1, 1.35)
mensola("Mensola2", -0.35, MENSOLA2, 1.0)

# libri sulla mensola bassa (colori smorzati, un paio borgogna)
import random
random.seed(7)
colori_libri = [(0.36, 0.05, 0.07), (0.62, 0.55, 0.45), (0.08, 0.08, 0.09), (0.5, 0.1, 0.1), (0.75, 0.70, 0.62),
                (0.2, 0.17, 0.14), (0.42, 0.33, 0.2), (0.06, 0.1, 0.12), (0.7, 0.12, 0.12)]
x = -0.78
for i, colm in enumerate(colori_libri):
    h = random.uniform(0.17, 0.24)
    sp = random.uniform(0.022, 0.038)
    box(f"Libro{i}", (sp, 0.15, h), (x + sp / 2, 0.11, MENSOLA1 + 0.015 + h / 2), mat_base(f"Libro{i}", colm, 0.7), C_DECOR, bevel=0.002)
    x += sp + 0.002
# reggilibro e un libro inclinato
box("LibroInclinato", (0.03, 0.15, 0.2), (x + 0.04, 0.11, MENSOLA1 + 0.1), mat_base("LibroInc", (0.55, 0.47, 0.36), 0.7), C_DECOR, bevel=0.002, rot=(0, 0.35, 0))

# lampada a fungo sulla mensola alta (luce calda pratica)
LF = Vector((-0.08, 0.11, MENSOLA2 + 0.015))
cilindro("FungoBase", 0.03, 0.012, LF + Vector((0, 0, 0.006)), M_PLASTICA_BIANCA, C_DECOR, bevel=0.003)
cilindro("FungoGambo", 0.012, 0.08, LF + Vector((0, 0, 0.05)), M_LAMPADA_FUNGO, C_DECOR)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.075, location=LF + Vector((0, 0, 0.09)), segments=48, ring_count=24)
cap = bpy.context.object
cap.name = "FungoCappello"
cap.scale = (1, 1, 0.75)
bpy.ops.object.transform_apply(scale=True)
bpy.ops.object.mode_set(mode="EDIT")
import bmesh
bm = bmesh.from_edit_mesh(cap.data)
for v in [v for v in bm.verts if v.co.z < -0.005]:
    bm.verts.remove(v)
bmesh.update_edit_mesh(cap.data)
bpy.ops.object.mode_set(mode="OBJECT")
sol = cap.modifiers.new("Spessore", "SOLIDIFY"); sol.thickness = 0.004
cap.data.materials.append(M_LAMPADA_FUNGO)
bpy.ops.object.shade_smooth()
metti(cap, C_DECOR)

# cornice grande sopra la mensola alta (poster: nel sito una copertina dei vostri giochi)
def mat_poster(nome, file):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(BASE, "poster", file), check_existing=True)
    nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.35
    return m

def quadro(nome, centro, w, h, prof=0.025, colore_poster=(0.25, 0.05, 0.07), immagine=None):
    box(nome + "_Cornice", (w, prof, h), centro + Vector((0, prof / 2, 0)), M_CORNICE, C_DECOR, bevel=0.003)
    box(nome + "_Passe", (w - 0.03, 0.002, h - 0.03), centro + Vector((0, prof + 0.001, 0)), M_CARTA, C_DECOR, bevel=0)
    bpy.ops.mesh.primitive_plane_add(size=1, location=centro + Vector((0, prof + 0.0035, 0)), rotation=(math.pi / 2, 0, math.pi))
    pl = bpy.context.object
    pl.name = nome + "_Poster"
    pl.scale = (w - 0.09, h - 0.09, 1)
    bpy.ops.object.transform_apply(scale=True)
    pl.data.materials.append(mat_poster(nome + "_PosterMat", immagine) if immagine else mat_base(nome + "_PosterMat", colore_poster, 0.6))
    metti(pl, C_DECOR)
# Due quadri della stessa misura (proporzione delle copertine Steam 2:3), con la cima alla stessa altezza:
# uno appeso sopra il PC, uno appoggiato alla mensola alta e inclinato contro il muro, come in una stanza vera.
QW, QH = 0.27, 0.38
quadro("QuadroMuro", Vector((0.75, 0.0, MENSOLA1 + 0.08)), QW, QH, immagine="1238840.jpg")
_prima = set(bpy.data.objects.keys())
quadro("QuadroMensola", Vector((-0.30, 0.0, MENSOLA2 + 0.015 + QH / 2)), QW, QH, immagine="208650.jpg")
_incl = math.radians(9)
_perno = Vector((-0.30, 0.0, MENSOLA2 + 0.015 + QH))
_m = (Matrix.Translation(_perno - Vector((0, 0, QH * (1 - math.cos(_incl))))) @ Matrix.Rotation(_incl, 4, "X")
      @ Matrix.Translation(-_perno))
for _n in set(bpy.data.objects.keys()) - _prima:
    bpy.data.objects[_n].matrix_world = _m @ bpy.data.objects[_n].matrix_world

# pannelli esagonali luminosi sul muro destro, sopra il PC
def esagono(nome, cy, cz, r=0.11):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=0.025, location=(MURO_DX - 0.0125, cy, cz), rotation=(0, math.pi / 2, 0))
    o = bpy.context.object
    o.name = nome
    o.rotation_euler = (0, math.pi / 2, 0)
    b = o.modifiers.new("Bevel", "BEVEL"); b.width = 0.006; b.segments = 3
    o.data.materials.append(M_PLASTICA_BIANCA)
    o.data.materials.append(M_HEX)
    # faccia frontale emissiva
    for poly in o.data.polygons:
        if poly.normal.x < -0.9:
            poly.material_index = 1
    return metti(o, C_DECOR)
dy = 0.11 * math.sqrt(3) + 0.012
pos_hex = [(0.25, 1.62), (0.25 + dy, 1.62), (0.25 + dy / 2, 1.62 + 0.18), (0.25 + dy * 1.5, 1.62 + 0.18), (0.25 + dy, 1.62 + 0.36), (0.25 + dy * 2, 1.62 + 0.36)]
for i, (cy, cz) in enumerate(pos_hex):
    esagono(f"Esagono{i}", cy, cz)

# tappeto morbido sotto la sedia
box("Tappeto", (1.8, 1.3, 0.012), (-0.2, 1.35, 0.006), M_TAPPETO, C_STANZA, bevel=0.005, seg=3)

# ---------------------------------------------------------------- oggetti Poly Haven (CC0)
def importa(nome, pos, rot_z=0.0, scala=1.0, coll=C_DECOR):
    prima = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, nome, nome + ".gltf"))
    nuovi = [o for o in bpy.data.objects if o not in prima]
    radice = bpy.data.objects.new(nome, None)
    coll.objects.link(radice)
    for o in nuovi:
        metti(o, coll)
        if o.parent is None:
            o.parent = radice
    radice.location = pos
    radice.rotation_euler = (0, 0, rot_z)
    radice.scale = (scala, scala, scala)
    return radice

importa("potted_plant_04", (-0.4, 0.12, MENSOLA1 + 0.015), rot_z=1.2, scala=0.8)
importa("desk_lamp_arm_01", (-0.95, 0.12, PIANO), rot_z=math.radians(-30))

# tazza con sottobicchiere e cavi dietro la scrivania
M_CERAMICA = mat_base("Ceramica", (0.72, 0.68, 0.62), 0.25, coat=0.6)
cilindro("Sottobicchiere", 0.045, 0.006, (0.5, 0.55, PIANO + 0.003), M_NOCE, C_SCRIVANIA, bevel=0.002)
cilindro("Tazza", 0.036, 0.085, (0.5, 0.55, PIANO + 0.0485), M_CERAMICA, C_SCRIVANIA, bevel=0.004)
cilindro("Caffe", 0.032, 0.002, (0.5, 0.55, PIANO + 0.08), mat_base("Caffe", (0.03, 0.012, 0.005), 0.05), C_SCRIVANIA)
toro("Manico", 0.022, 0.006, (0.54, 0.55, PIANO + 0.05), M_CERAMICA, C_SCRIVANIA, rot=(math.pi / 2, 0, 0))
M_CAVO = mat_base("Cavo", (0.012, 0.012, 0.012), 0.5)
tubo("CavoMonitor", [Vector((MON.x, 0.085, MON.z + 0.15)), Vector((MON.x + 0.02, 0.05, PIANO + 0.02)), Vector((MON.x + 0.1, 0.03, PIANO - 0.2)), Vector((MON.x + 0.25, 0.02, 0.0))], 0.003, M_CAVO, C_SCRIVANIA)
for sx in (-1, 1):
    tubo(f"CavoCassa{sx}", [Vector((MON.x + sx * 0.43, 0.12, PIANO + 0.12)), Vector((MON.x + sx * 0.38, 0.04, PIANO + 0.01)), Vector((MON.x + sx * 0.3, 0.025, PIANO - 0.3)), Vector((MON.x + sx * 0.15, 0.02, 0.0))], 0.0025, M_CAVO, C_SCRIVANIA)
tubo("CavoLampada", [Vector((-0.95, 0.05, PIANO + 0.05)), Vector((-0.93, 0.02, PIANO - 0.1)), Vector((-0.9, 0.02, 0.0))], 0.0025, M_CAVO, C_SCRIVANIA)


# ================================================================ SEDIA DA GAMING (fatta su misura)
C_SEDIA = collezione("Sedia")
def mat_pelle(nome, colore, rough=0.42):
    m = mat_base(nome, colore, rough, sheen=0.15)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    noise = nt.nodes.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 180; noise.inputs["Detail"].default_value = 6
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.08
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], p.inputs["Normal"])
    return m
M_PELLE = mat_pelle("PelleNera", (0.018, 0.017, 0.018))
M_PELLE_BORGOGNA = mat_pelle("PelleBorgogna", (0.15, 0.014, 0.026), 0.4)

sedia = bpy.data.objects.new("SediaGaming", None)
C_SEDIA.objects.link(sedia)
def pezzo(o):
    o.parent = sedia
    return o
# base a stella con 5 razze e rotelle
for i in range(5):
    a = i * 2 * math.pi / 5
    d = Vector((math.cos(a), math.sin(a), 0))
    pezzo(box(f"SediaRazza{i}", (0.3, 0.045, 0.035), tuple(d * 0.15 + Vector((0, 0, 0.085))), M_METALLO_NERO, C_SEDIA, bevel=0.01, rot=(0, -0.08, a)))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03, location=tuple(d * 0.3 + Vector((0, 0, 0.032))), segments=24, ring_count=12)
    r = bpy.context.object; r.name = f"SediaRotella{i}"; r.scale = (1, 0.7, 1); r.data.materials.append(M_PLASTICA_NERA)
    bpy.ops.object.shade_smooth(); metti(r, C_SEDIA); pezzo(r)
pezzo(cilindro("SediaMozzo", 0.045, 0.06, (0, 0, 0.1), M_METALLO_NERO, C_SEDIA, bevel=0.01))
pezzo(cilindro("SediaPistone", 0.024, 0.26, (0, 0, 0.25), mat_base("Cromo", (0.8, 0.8, 0.8), 0.15, 1.0), C_SEDIA))
pezzo(box("SediaMeccanismo", (0.22, 0.25, 0.05), (0, 0, 0.39), M_METALLO_NERO, C_SEDIA, bevel=0.01))
# seduta con bordi rialzati
pezzo(box("SediaSeduta", (0.52, 0.5, 0.1), (0, 0, 0.46), M_PELLE, C_SEDIA, bevel=0.035, seg=4))
for sx in (-1, 1):
    pezzo(box(f"SediaBordo{sx}", (0.07, 0.48, 0.07), (sx * 0.24, 0.0, 0.52), M_PELLE_BORGOGNA, C_SEDIA, bevel=0.03, seg=4))
# schienale alto inclinato all'indietro (verso +y, cioè verso la telecamera)
incl = 0.16
def schienale(nome, dim, off, mat, bevel=0.035):
    v = Vector(off); v.rotate(Euler((incl, 0, 0)))
    return pezzo(box(nome, dim, tuple(Vector((0, 0.24, 0.5)) + v), mat, C_SEDIA, bevel=bevel, seg=4, rot=(incl, 0, 0)))
schienale("SediaSchienale", (0.5, 0.1, 0.82), (0, 0, 0.45), M_PELLE)
for sx in (-1, 1):
    schienale(f"SediaFianco{sx}", (0.08, 0.14, 0.7), (sx * 0.24, -0.02, 0.38), M_PELLE_BORGOGNA, bevel=0.035)
schienale("SediaRetroPannello", (0.3, 0.012, 0.5), (0, 0.052, 0.45), M_PELLE_BORGOGNA, bevel=0.01)
schienale("SediaCuscinoTesta", (0.28, 0.08, 0.13), (0, -0.08, 0.76), M_PELLE, bevel=0.04)
schienale("SediaCuscinoLombare", (0.32, 0.08, 0.16), (0, -0.08, 0.15), M_PELLE, bevel=0.04)
# braccioli
for sx in (-1, 1):
    pezzo(box(f"SediaBraccioloAsta{sx}", (0.04, 0.06, 0.2), (sx * 0.3, 0.02, 0.6), M_METALLO_NERO, C_SEDIA, bevel=0.008))
    pezzo(box(f"SediaBracciolo{sx}", (0.09, 0.26, 0.035), (sx * 0.3, -0.02, 0.71), M_PLASTICA_NERA, C_SEDIA, bevel=0.015, seg=3))
    pezzo(box(f"SediaSupporto{sx}", (0.04, 0.2, 0.03), (sx * 0.27, 0.02, 0.5), M_METALLO_NERO, C_SEDIA, bevel=0.008))
sedia.location = (-0.72, 1.18, 0)
sedia.rotation_euler = (0, 0, math.radians(52))

# ================================================================ DETTAGLI DI VITA
# --- edera che scende dalle mensole (foglie a cuore su steli sottili)
import bmesh
def mesh_foglia():
    me = bpy.data.meshes.new("Foglia")
    bm = bmesh.new()
    pts = []
    for i in range(14):
        t = i / 14 * 2 * math.pi
        r = 0.5 + 0.5 * abs(math.sin(t / 2)) ** 0.6
        pts.append(bm.verts.new((math.sin(t) * r * 0.5, (math.cos(t) * r + 0.4) * 0.5, 0)))
    c = bm.verts.new((0, 0.15, 0.03))
    for i in range(14):
        bm.faces.new((c, pts[i], pts[(i + 1) % 14]))
    bm.to_mesh(me); bm.free()
    return me
ME_FOGLIA = mesh_foglia()
M_FOGLIA_EDERA = mat_base("FogliaEdera", (0.08, 0.2, 0.05), 0.4, sheen=0.25)
M_FOGLIA_EDERA.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.15
ME_FOGLIA.materials.append(M_FOGLIA_EDERA)
M_STELO = mat_base("Stelo", (0.06, 0.08, 0.03), 0.6)

def edera(nome, inizio, lunghezza, ondeggio, seme, coll=C_DECOR):
    random.seed(seme)
    n = 7
    punti = []
    for i in range(n):
        t = i / (n - 1)
        punti.append(Vector((inizio.x + math.sin(t * 3 + seme) * ondeggio, inizio.y + 0.02 + t * 0.05, inizio.z - t * lunghezza)))
    st = tubo(nome + "_Stelo", punti, 0.0018, M_STELO, coll)
    foglie = []
    k = 0
    for i in range(n - 1):
        a, b = punti[i], punti[i + 1]
        for j in range(4):
            t = j / 4
            p = a.lerp(b, t)
            o = bpy.data.objects.new(f"{nome}_F{k}", ME_FOGLIA)
            s = random.uniform(0.045, 0.075) * (1 - 0.35 * (i / n))
            o.scale = (s, s, s)
            o.location = p + Vector((random.uniform(-0.035, 0.035), random.uniform(0.0, 0.03), random.uniform(-0.01, 0.01)))
            o.rotation_euler = (random.uniform(-1.9, -1.1), random.uniform(-0.6, 0.6), random.uniform(-0.9, 0.9) + math.pi)
            coll.objects.link(o)
            foglie.append(o)
            k += 1
    # unisco le foglie in un solo oggetto (più leggero)
    bpy.ops.object.select_all(action="DESELECT")
    for o in foglie:
        o.select_set(True)
    bpy.context.view_layer.objects.active = foglie[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.join()
    foglie[0].name = nome + "_Foglie"
    return foglie[0]

# vasetti con l'edera
M_VASO = mat_base("VasoCeramica", (0.7, 0.66, 0.6), 0.3, coat=0.4)
M_VASO_NERO = mat_base("VasoNero", (0.03, 0.03, 0.03), 0.35, coat=0.4)
M_TERRA = mat_base("Terra", (0.05, 0.035, 0.025), 0.95)
def vasetto(nome, pos, r=0.055, h=0.09, mat=M_VASO):
    cilindro(nome, r, h, pos + Vector((0, 0, h / 2)), mat, C_DECOR, bevel=0.004)
    cilindro(nome + "_Terra", r * 0.9, 0.004, pos + Vector((0, 0, h - 0.008)), M_TERRA, C_DECOR)
vasetto("VasoEdera1", Vector((0.08, 0.13, MENSOLA2 + 0.015)), mat=M_VASO_NERO)
edera("Edera1a", Vector((0.1, 0.2, MENSOLA2 + 0.09)), 0.34, 0.03, 1)
edera("Edera1b", Vector((0.05, 0.21, MENSOLA2 + 0.08)), 0.24, 0.02, 4)
edera("Edera1c", Vector((0.13, 0.2, MENSOLA2 + 0.07)), 0.3, 0.03, 9)
vasetto("VasoEdera2", Vector((0.4, 0.12, MENSOLA1 + 0.015)), r=0.05, h=0.08)
edera("Edera2a", Vector((0.39, 0.17, MENSOLA1 + 0.08)), 0.36, 0.03, 2)
edera("Edera2b", Vector((0.37, 0.18, MENSOLA1 + 0.07)), 0.3, 0.025, 6)

# --- cuffie sul supporto (a destra del monitor, nella foto)
CF = Vector((-0.8, 0.3, PIANO))
cilindro("SupportoCuffieBase", 0.055, 0.012, CF + Vector((0, 0, 0.006)), M_METALLO_NERO, C_SCRIVANIA, bevel=0.003)
cilindro("SupportoCuffieAsta", 0.007, 0.25, CF + Vector((0, 0, 0.135)), M_METALLO_NERO, C_SCRIVANIA)
box("SupportoCuffieTesta", (0.09, 0.03, 0.012), CF + Vector((0, 0, 0.262)), M_METALLO_NERO, C_SCRIVANIA, bevel=0.005)
bpy.ops.mesh.primitive_torus_add(major_radius=0.085, minor_radius=0.011, location=CF + Vector((0, 0, 0.19)), rotation=(math.pi / 2, 0, 0), major_segments=48, minor_segments=12)
arco = bpy.context.object; arco.name = "CuffieArchetto"
bpy.ops.object.mode_set(mode="EDIT")
bm = bmesh.from_edit_mesh(arco.data)
for v in [v for v in bm.verts if v.co.y < -0.02]:   # tengo solo la metà superiore: la y locale diventa l'alto
    bm.verts.remove(v)
bmesh.update_edit_mesh(arco.data)
bpy.ops.object.mode_set(mode="OBJECT")
arco.data.materials.append(M_PELLE); bpy.ops.object.shade_smooth(); metti(arco, C_SCRIVANIA)
for sx in (-1, 1):
    cilindro(f"CuffiaPadiglione{sx}", 0.045, 0.035, CF + Vector((sx * 0.085, 0, 0.16)), M_PLASTICA_NERA, C_SCRIVANIA, rot=(0, math.pi / 2, 0), bevel=0.01)
    toro(f"CuffiaCuscino{sx}", 0.036, 0.012, CF + Vector((sx * 0.068, 0, 0.16)), M_PELLE, C_SCRIVANIA, rot=(0, math.pi / 2, 0))
    toro(f"CuffiaAnelloOro{sx}", 0.04, 0.002, CF + Vector((sx * 0.103, 0, 0.16)), M_ORO, C_SCRIVANIA, rot=(0, math.pi / 2, 0))

# --- controller bianco sul tappetino
CT = Vector((-0.5, 0.63, PIANO + 0.006))
ctr = bpy.data.objects.new("Controller", None); C_SCRIVANIA.objects.link(ctr)
def pz(o): o.parent = ctr; return o
pz(box("ControllerCorpo", (0.12, 0.06, 0.03), (0, 0, 0.02), M_PLASTICA_BIANCA, C_SCRIVANIA, bevel=0.014, seg=4))
for sx in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03, location=(sx * 0.055, 0.025, 0.016), segments=24, ring_count=12)
    g = bpy.context.object; g.name = f"ControllerImpugnatura{sx}"; g.scale = (0.9, 1.4, 0.65)
    g.data.materials.append(M_PLASTICA_BIANCA); bpy.ops.object.shade_smooth(); metti(g, C_SCRIVANIA); pz(g)
    pz(cilindro(f"ControllerStick{sx}", 0.011, 0.012, (sx * 0.028, 0.012 * sx, 0.04), M_PLASTICA_NERA, C_SCRIVANIA, bevel=0.003))
for i, (dx, dy) in enumerate(((0.045, -0.012), (0.057, 0.0), (0.045, 0.012), (0.033, 0.0))):
    pz(cilindro(f"ControllerTasto{i}", 0.0045, 0.006, (dx, dy - 0.004, 0.037), bpy.data.materials["TastoBorgogna"] if i == 0 else M_PLASTICA_NERA, C_SCRIVANIA))
ctr.location = CT
ctr.rotation_euler = (0, 0, math.radians(160))

# --- console portatile su un supportino, sulla mensola bassa (forma generica, non un modello reale)
cons = bpy.data.objects.new("ConsolePortatile", None); C_DECOR.objects.link(cons)
for o in (box("ConsoleSupportoBase", (0.08, 0.05, 0.008), (0, 0, 0.004), M_PLASTICA_NERA, C_DECOR, bevel=0.002),
          box("ConsoleSupportoSchiena", (0.06, 0.008, 0.055), (0, -0.016, 0.034), M_PLASTICA_NERA, C_DECOR, bevel=0.002, rot=(0.25, 0, 0))):
    o.parent = cons
corpo = bpy.data.objects.new("ConsoleCorpo", None); C_DECOR.objects.link(corpo)
corpo.parent = cons; corpo.location = (0, 0.004, 0.047); corpo.rotation_euler = (0.25, 0, 0)
M_SCHERMO_CONSOLE = mat_base("SchermoConsole", (0.012, 0.01, 0.012), 0.08)
pezzi = [box("ConsoleScocca", (0.17, 0.018, 0.075), (0, 0, 0), M_PLASTICA_BIANCA, C_DECOR, bevel=0.012, seg=3),
         box("ConsoleSchermo", (0.088, 0.002, 0.052), (0, 0.009, 0.003), M_SCHERMO_CONSOLE, C_DECOR, bevel=0.001),
         box("ConsoleCroce1", (0.018, 0.004, 0.006), (-0.063, 0.0095, 0.01), M_PLASTICA_NERA, C_DECOR, bevel=0.001),
         box("ConsoleCroce2", (0.006, 0.004, 0.018), (-0.063, 0.0095, 0.01), M_PLASTICA_NERA, C_DECOR, bevel=0.001)]
for i, (dx, dz) in enumerate(((0.008, 0), (-0.008, 0), (0, 0.008), (0, -0.008))):
    pezzi.append(cilindro(f"ConsoleTasto{i}", 0.0035, 0.004, (0.063 + dx, 0.0095, 0.01 + dz),
                          bpy.data.materials["TastoBorgogna"] if i == 0 else M_PLASTICA_NERA, C_DECOR, rot=(math.pi / 2, 0, 0)))
for sx in (-1, 1):
    pezzi.append(cilindro(f"ConsoleStick{sx}", 0.0065, 0.005, (sx * 0.063, 0.01, -0.02), M_PLASTICA_NERA, C_DECOR, rot=(math.pi / 2, 0, 0)))
for o in pezzi:
    o.parent = corpo
cons.location = (0.06, 0.1, MENSOLA1 + 0.015)
cons.rotation_euler = (0, 0, math.radians(-8))

# --- custodie di videogiochi in piedi (copertine generiche nei colori di Game Hub) e una appoggiata
colori_custodie = [BORGOGNA, (0.03, 0.03, 0.035), (0.75, 0.70, 0.62), (0.45, 0.3, 0.1), (0.1, 0.12, 0.16)]
for i, colm in enumerate(colori_custodie):
    xc = 0.19 + i * 0.0155
    box(f"Custodia{i}", (0.014, 0.135, 0.19), (xc, 0.105, MENSOLA1 + 0.015 + 0.095), mat_base(f"Custodia{i}", colm, 0.35, coat=0.5), C_DECOR, bevel=0.0015)
    box(f"CustodiaBanda{i}", (0.0142, 0.004, 0.024), (xc, 0.172, MENSOLA1 + 0.015 + 0.17), M_ORO if i % 2 == 0 else M_PLASTICA_BIANCA, C_DECOR, bevel=0)
box("CustodiaAppoggiata", (0.014, 0.135, 0.19), (0.295, 0.105, MENSOLA1 + 0.015 + 0.093), mat_base("CustodiaApp", (0.5, 0.1, 0.1), 0.35, coat=0.5), C_DECOR, bevel=0.0015, rot=(0, -0.3, 0))


# --- blocchetto di appunti con penna e foglietti adesivi
box("Blocchetto", (0.1, 0.14, 0.008), (-0.8, 0.6, PIANO + 0.004), M_CARTA, C_SCRIVANIA, bevel=0.001, rot=(0, 0, 0.25))
for i in range(6):
    box(f"Riga{i}", (0.07, 0.001, 0.0005), (-0.8 + 0.003 * i, 0.56 + 0.014 * i, PIANO + 0.0085), mat_base("Inchiostro", (0.15, 0.15, 0.2), 0.6), C_SCRIVANIA, bevel=0, rot=(0, 0, 0.25))
cilindro("Penna", 0.004, 0.13, (-0.74, 0.6, PIANO + 0.012), M_PLASTICA_NERA, C_SCRIVANIA, rot=(math.pi / 2, 0, 0.5))
box("PostIt", (0.05, 0.05, 0.001), (0.04, 0.1, PIANO + 0.25), mat_base("PostItGiallo", (0.85, 0.66, 0.2), 0.8), C_SCRIVANIA, bevel=0, rot=(math.pi / 2, 0, 0.06))

# --- collezionabili sulla mensola alta (figure stilizzate, non personaggi reali)
def figura(nome, pos, corpo, testa, accento, rot=0.0):
    r = bpy.data.objects.new(nome, None); C_DECOR.objects.link(r)
    for o in (box(nome + "_Base", (0.045, 0.045, 0.008), (0, 0, 0.004), M_PLASTICA_NERA, C_DECOR, bevel=0.002),
              box(nome + "_Corpo", (0.032, 0.024, 0.045), (0, 0, 0.032), mat_base(nome + "_C", corpo, 0.5), C_DECOR, bevel=0.008, seg=3),
              box(nome + "_Testa", (0.05, 0.044, 0.046), (0, 0, 0.078), mat_base(nome + "_T", testa, 0.45), C_DECOR, bevel=0.014, seg=4),
              box(nome + "_Accento", (0.052, 0.046, 0.012), (0, 0, 0.096), mat_base(nome + "_A", accento, 0.45), C_DECOR, bevel=0.005, seg=3)):
        o.parent = r
    r.location = pos; r.rotation_euler = (0, 0, rot + math.pi)
figura("Figura1", (-0.76, 0.12, MENSOLA2 + 0.015), (0.04, 0.04, 0.045), (0.75, 0.6, 0.5), BORGOGNA, 0.2)
figura("Figura2", (-0.1, 0.12, MENSOLA1 + 0.015), (0.42, 0.04, 0.06), (0.8, 0.66, 0.55), (0.03, 0.03, 0.03), -0.25)
# pila di libri orizzontali sulla mensola alta
for i, colm in enumerate(((0.08, 0.08, 0.09), (0.55, 0.47, 0.36), (0.36, 0.05, 0.07))):
    box(f"LibroPila{i}", (0.16 - i * 0.01, 0.12, 0.025), (-0.52, 0.1, MENSOLA2 + 0.028 + i * 0.026), mat_base(f"LibroPila{i}", colm, 0.7), C_DECOR, bevel=0.002, rot=(0, 0, 0.05 * i))


# --- pianta grande a terra (procedurale: niente trasparenze, più leggera per il sito)
PT = Vector((-1.5, 0.4, 0))
cilindro("VasoTerra", 0.15, 0.34, PT + Vector((0, 0, 0.17)), M_VASO_NERO, C_DECOR, bevel=0.01)
cilindro("VasoTerra_Terra", 0.135, 0.01, PT + Vector((0, 0, 0.33)), M_TERRA, C_DECOR)
random.seed(21)
foglie_terra = []
for i in range(11):
    a = i / 11 * 2 * math.pi + random.uniform(-0.2, 0.2)
    alt = random.uniform(0.55, 1.05)
    dir = Vector((math.cos(a), math.sin(a), 0))
    p0 = PT + Vector((0, 0, 0.32))
    p1 = p0 + dir * 0.06 + Vector((0, 0, alt * 0.5))
    p2 = p0 + dir * random.uniform(0.18, 0.32) + Vector((0, 0, alt))
    tubo(f"PiantaStelo{i}", [p0, p1, p2], 0.004, M_STELO, C_DECOR)
    for j in range(3):
        t = 0.55 + j * 0.2
        pos = p1.lerp(p2, (t - 0.5) * 2) if t > 0.5 else p0.lerp(p1, t * 2)
        o = bpy.data.objects.new(f"PiantaFoglia{i}_{j}", ME_FOGLIA)
        sc = random.uniform(0.13, 0.2) * (0.7 + 0.3 * j / 2)
        o.scale = (sc, sc, sc)
        o.location = pos + dir * 0.03
        o.rotation_euler = (random.uniform(-0.9, -0.3), random.uniform(-0.4, 0.4), a - math.pi / 2 + random.uniform(-0.5, 0.5))
        C_DECOR.objects.link(o)
        foglie_terra.append(o)
bpy.ops.object.select_all(action="DESELECT")
for o in foglie_terra:
    o.select_set(True)
bpy.context.view_layer.objects.active = foglie_terra[0]
bpy.ops.object.make_single_user(object=True, obdata=True)
bpy.ops.object.join()
foglie_terra[0].name = "PiantaTerra_Foglie"

# ---------------------------------------------------------------- luci
def luce(nome, tipo, pos, energia, colore, rot=(0, 0, 0), **kw):
    d = bpy.data.lights.new(nome, tipo)
    d.energy = energia
    d.color = colore
    for k, v in kw.items():
        setattr(d, k, v)
    o = bpy.data.objects.new(nome, d)
    o.location = pos
    o.rotation_euler = rot
    o.visible_camera = False
    o.visible_transmission = False
    C_LUCI.objects.link(o)
    return o

# barra del monitor: luce verso il basso e un alone sul muro
luce("LuceBarra", "AREA", (MON.x, 0.15, top + 0.005), 4, (1.0, 0.82, 0.65), shape="RECTANGLE", size=0.44, size_y=0.01)
luce("LuceBarraMuro", "AREA", (MON.x, 0.11, top + 0.02), 1.2, (1.0, 0.78, 0.6), rot=(math.radians(-110), 0, 0), shape="RECTANGLE", size=0.44, size_y=0.01)
# LED nascosti nelle mensole (borgogna): radenti al muro, sotto verso il basso e sopra verso l'alto,
# così sul muro resta una sfumatura che si spegne piano invece di una macchia piena
for n, xm, zm, lg, e in (("1", -0.15, MENSOLA1, 1.27, 1.3), ("2", -0.35, MENSOLA2, 0.92, 1.0)):
    luce("LuceMensola" + n, "AREA", (xm, 0.05, zm - 0.03), e, (1.0, 0.07, 0.13), rot=(math.radians(-38), 0, 0), shape="RECTANGLE", size=lg, size_y=0.05)
    luce("LuceMensola" + n + "Su", "AREA", (xm, 0.05, zm + 0.04), e * 0.5, (1.0, 0.07, 0.13), rot=(math.radians(-142), 0, 0), shape="RECTANGLE", size=lg, size_y=0.05)
# striscia nascosta sotto il bordo dietro della scrivania: alone sul muro e sul pavimento dietro
luce("LuceScrivaniaRetro", "AREA", (-0.12, 0.045, PIANO - 0.035), 2.0, (1.0, 0.07, 0.13), rot=(math.radians(-55), 0, 0), shape="RECTANGLE", size=1.75, size_y=0.01)
# lampada a fungo
luce("LuceFungo", "POINT", LF + Vector((0, 0, 0.07)), 14, LUCE_CALDA, shadow_soft_size=0.05)
# lampada da scrivania: lo spot parte dalla lampadina del modello (misurata in Blender) e punta
# dove guarda il paralume, cioè avanti e in basso verso il bordo della scrivania
DIR_LAMPADA = Vector((-0.006, 0.48, -0.877)).normalized()
luce("LuceLampada", "SPOT", Vector((-0.864, 0.274, 1.439)) + DIR_LAMPADA * 0.03, 30, LUCE_CALDA,
     rot=DIR_LAMPADA.to_track_quat("-Z", "Y").to_euler(),
     spot_size=math.radians(70), spot_blend=0.6, shadow_soft_size=0.03)
# dentro il PC
lpc = luce("LucePC", "AREA", pcv(0, 0.04, 0.145), 4, (1.0, 0.92, 0.88), rot=(0, 0, 0), size=0.3, size_y=0.12)
lpc2 = luce("LucePCBasso", "AREA", pcv(0, 0.04, -0.17), 2.5, (1.0, 0.92, 0.88), rot=(math.pi, 0, 0), size=0.3, size_y=0.12)
# striscia LED dietro al monitor: alone sul muro (nel sito prende il colore dei LED)
luce("LuceMonitorRetro", "AREA", (MON.x, 0.09, CENTRO_SCHERMO.z + 0.02), 1.6, (1.0, 0.07, 0.13), rot=(-math.pi / 2, 0, 0), shape="RECTANGLE", size=0.5, size_y=0.26)
# esagoni
luce("LuceEsagoni", "AREA", (MURO_DX - 0.05, 0.45, 1.8), 1.5, (1.0, 0.6, 0.36), rot=(0, math.radians(-90), 0), shape="RECTANGLE", size=0.4, size_y=0.6)
# riempimento molto morbido: lampada da soffitto spenta, solo un po' di luce di stanza
luce("Riempimento", "AREA", (-0.6, 2.6, 2.3), 14, (1.0, 0.72, 0.5), rot=(math.radians(40), 0, 0), size=1.5)
# luce del giorno (finestra sul muro sinistro, fuori inquadratura): usata solo per lo strato "giorno"
for _l in (luce("GiornoFinestra", "AREA", (-2.72, 1.5, 1.55), 620, (0.93, 0.96, 1.0), rot=(0, math.radians(-90), 0),
                shape="RECTANGLE", size=1.3, size_y=1.5),
           luce("GiornoSole", "AREA", (-2.6, 0.9, 1.9), 260, (1.0, 0.9, 0.78), rot=(0, math.radians(-62), math.radians(-12)),
                shape="RECTANGLE", size=0.5, size_y=0.9),
           luce("GiornoRiempimento", "AREA", (-0.6, 2.2, 2.45), 38, (0.96, 0.97, 1.0), size=3.0)):
    _l.hide_render = True

# ---------------------------------------------------------------- camera e render
cam_d = bpy.data.cameras.new("Camera")
cam_d.lens = 31
cam_d.sensor_width = 36
cam = bpy.data.objects.new("Camera", cam_d)
scena.collection.objects.link(cam)
cam.location = (0.3, 3.05, 1.5)
mira = bpy.data.objects.new("Mira", None)
scena.collection.objects.link(mira)
mira.location = (-0.12, 0.2, 1.32)
t = cam.constraints.new("TRACK_TO"); t.target = mira; t.track_axis = "TRACK_NEGATIVE_Z"; t.up_axis = "UP_Y"
cam_d.dof.use_dof = True
cam_d.dof.focus_object = mira
cam_d.dof.aperture_fstop = 2.8
scena.camera = cam

w = scena.world or bpy.data.worlds.new("World")
scena.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.01, 0.008, 0.007, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5

r = scena.render
r.engine = "CYCLES"
scena.cycles.device = "GPU"
scena.cycles.samples = 192
scena.cycles.use_denoising = True
scena.cycles.max_bounces = 8
r.resolution_x, r.resolution_y = 1600, 1000
r.resolution_percentage = 100
scena.view_settings.view_transform = "AgX"
scena.view_settings.look = "AgX - Medium High Contrast"
scena.view_settings.exposure = 0.45
