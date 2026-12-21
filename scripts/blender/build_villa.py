"""Sample villa: 2 storeys on a 200 sq yd plot (30 x 60 ft = 9.14 x 18.29 m).

Run inside Blender:
    exec(open("<repo>/scripts/blender/build_villa.py").read(), {"__name__": "__main__", "REPO": "<repo>"})

Builds its own scene ("Sample villa"). Origin = plot centre on the ground; the road side
(front) faces Blender +Y, which is three.js -Z after glTF export.
Collections:
  Villa exterior  -> public/models/villa.glb (rises on the chosen plot)
  Villa interior  -> renders only (360 panoramas per room)
Room list with camera spots goes to src/data/generated/sample-villa.json (export_villa.py).
"""
import bpy, bmesh, math, os
from mathutils import Matrix, Vector

REPO = globals().get("REPO", os.getcwd())

PLOT_W, PLOT_D = 9.144, 18.288                 # 200 sq yd
SIDE, FRONT, REAR = 1.0, 3.0, PLOT_D - 3.0 - 12.0
X0, X1 = -PLOT_W / 2 + SIDE, PLOT_W / 2 - SIDE  # house width 7.14 m
YF = PLOT_D / 2 - FRONT                         # front face
YR = YF - 12.0                                  # rear face
T_EXT, T_INT = 0.23, 0.115
PLINTH, STOREY, SLAB = 0.45, 3.2, 0.15
L0, L1, ROOF = PLINTH, PLINTH + STOREY, PLINTH + 2 * STOREY
STAIR = (1.37, X1, -2.0, 1.34)                  # x0, x1, y0, y1

ROOMS = [  # id, level, (x0, x1, y0, y1), camera spot (x, y)
    ("living", 0, (X0, X1, 1.34, YF), (-0.6, 3.4)),
    ("kitchen", 0, (X0, 0.43, YR, -1.66), (-1.6, -3.6)),
    ("bedroom-1", 1, (X0, X1, 1.34, YF), (-0.4, 3.6)),
    ("bedroom-2", 1, (X0, 0.43, YR, -1.66), (-1.6, -3.9)),
]

# ---------------------------------------------------------------- utils
def srgb(h):
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16)) for i in (1, 3, 5))

M = {}
def mat(key, name, color, rough=0.7, metal=0.0, emit=None, strength=0.0, transmission=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*srgb(color), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*srgb(emit), 1)
        b.inputs["Emission Strength"].default_value = strength
    if transmission:
        b.inputs["Transmission Weight"].default_value = transmission
        b.inputs["IOR"].default_value = 1.45
    M[key] = m

def materials():
    mat("plaster", "Villa · white plaster", "#f2eee8", 0.85)
    mat("grey", "Villa · warm grey plaster", "#bdb5aa", 0.85)
    mat("teak", "Villa · teak cladding", "#8b5a35", 0.55)
    mat("glass", "Villa · window glass", "#a9c3cc", 0.02, 0, transmission=1.0)
    mat("frame", "Villa · window frame", "#2b2a28", 0.4, 0.7)
    mat("floor", "Villa · marble floor", "#e9e3d8", 0.25)
    mat("woodfloor", "Villa · oak floor", "#b08a62", 0.5)
    mat("ceiling", "Villa · ceiling", "#f7f5f0", 0.9)
    mat("fabric", "Villa · sofa fabric", "#8c8379", 0.95)
    mat("rug", "Villa · rug", "#c9b79c", 1.0)
    mat("oak", "Villa · oak", "#a57c52", 0.55)
    mat("walnut", "Villa · walnut", "#5b3d28", 0.5)
    mat("stone", "Villa · quartz counter", "#efebe4", 0.2)
    mat("cabinet", "Villa · cabinet sage", "#7d8a74", 0.6)
    mat("linen", "Villa · bed linen", "#f3efe7", 0.95)
    mat("accent", "Villa · accent cushion", "#c77b4f", 0.9)
    mat("metal", "Villa · brushed brass", "#c9a46a", 0.3, 1.0)
    mat("black", "Villa · black metal", "#1e1d1c", 0.4, 0.6)
    mat("lamp", "Villa · lamp glow", "#fff1d6", 0.4, 0, "#ffd9a0", 8.0)
    mat("grass", "Villa · lawn", "#5e8a44", 0.95)
    mat("paver", "Villa · driveway pavers", "#a59c8f", 0.85)
    mat("plant", "Villa · planter green", "#3f6b35", 0.85)
    mat("tv", "Villa · tv screen", "#0d0f12", 0.15)
    mat("art", "Villa · artwork", "#d4b483", 0.8)

def new_bm():
    return bmesh.new()

def box(bm, x0, x1, y0, y1, z0, z1):
    if x1 - x0 <= 1e-4 or y1 - y0 <= 1e-4 or z1 - z0 <= 1e-4:
        return
    m = Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)

def emit(name, bm, key, col):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    me.materials.append(M[key])
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob

class Parts:
    """Collects boxes per material, then emits one object per material."""
    def __init__(self, prefix, col):
        self.prefix, self.col, self.bms = prefix, col, {}
    def add(self, key, *b):
        box(self.bms.setdefault(key, new_bm()), *b)
    def done(self):
        return [emit(f"{self.prefix} · {k}", bm, k, self.col) for k, bm in self.bms.items()]

# ---------------------------------------------------------------- walls with openings
def wall(P, key, axis, fixed, a0, a1, z0, z1, t, openings=(), glass=None):
    """axis 'x': wall runs along x at y=fixed. openings: (start, width, sill, head) along the run."""
    cuts = sorted(openings)
    pos = a0
    def put(s0, s1, h0, h1):
        if axis == "x":
            P.add(key, s0, s1, fixed - t / 2, fixed + t / 2, h0, h1)
        else:
            P.add(key, fixed - t / 2, fixed + t / 2, s0, s1, h0, h1)
    for start, width, sill, head in cuts:
        s0, s1 = a0 + start, a0 + start + width
        put(pos, s0, z0, z1)
        put(s0, s1, z0, z0 + sill) if sill > 0 else None
        put(s0, s1, z0 + head, z1)
        if glass is not None and sill > 0.05:          # windows get glass + frame; doors stay open
            if axis == "x":
                glass.add("glass", s0, s1, fixed - 0.01, fixed + 0.01, z0 + sill, z0 + head)
                glass.add("frame", s0, s1, fixed - 0.05, fixed + 0.05, z0 + sill - 0.04, z0 + sill)
                glass.add("frame", s0, s1, fixed - 0.05, fixed + 0.05, z0 + head, z0 + head + 0.04)
            else:
                glass.add("glass", fixed - 0.01, fixed + 0.01, s0, s1, z0 + sill, z0 + head)
                glass.add("frame", fixed - 0.05, fixed + 0.05, s0, s1, z0 + sill - 0.04, z0 + sill)
                glass.add("frame", fixed - 0.05, fixed + 0.05, s0, s1, z0 + head, z0 + head + 0.04)
        pos = s1
    put(pos, a1, z0, z1)

# ---------------------------------------------------------------- building
def shell(ext, glass):
    W = X1 - X0
    for lvl, z in ((0, L0), (1, L1)):
        top = z + STOREY
        if lvl == 0:
            front = [(0.55, 1.1, 0.0, 2.4), (2.1, 4.4, 0.25, 2.7)]          # door + wide living window
            rear = [(0.9, 2.2, 1.0, 2.2), (4.6, 0.9, 1.6, 2.2)]             # kitchen + bath vent
        else:
            front = [(0.5, 5.6, 0.0, 2.7)]                                  # full-height sliders to balcony
            rear = [(0.9, 2.2, 0.9, 2.3), (4.6, 0.9, 1.6, 2.2)]
        wall(ext, "plaster", "x", YF, X0 - T_EXT / 2, X1 + T_EXT / 2, z, top, T_EXT, front, glass)
        wall(ext, "plaster", "x", YR, X0 - T_EXT / 2, X1 + T_EXT / 2, z, top, T_EXT, rear, glass)
        L = YF - YR
        side_l = [(1.2, 1.6, 0.9, 2.3), (6.9, 1.2, 0.9, 2.3)] if lvl == 0 else [(1.2, 1.6, 0.9, 2.3), (7.4, 1.4, 0.9, 2.3)]
        side_r = [(1.4, 1.4, 0.9, 2.3)] if lvl == 0 else [(1.2, 1.6, 0.9, 2.3)]
        wall(ext, "plaster", "y", X0, YR, YF, z, top, T_EXT, side_l, glass)
        wall(ext, "plaster", "y", X1, YR, YF, z, top, T_EXT, side_r, glass)
        # slab under this level (stair void on the first floor)
        if lvl == 0:
            ext.add("grey", X0 - 0.3, X1 + 0.3, YR - 0.3, YF + 0.3, 0, PLINTH)
        else:
            ext.add("grey", X0 - T_EXT / 2, X1 + T_EXT / 2, YR - T_EXT / 2, YF + T_EXT / 2, z - SLAB, z)
    # roof slab + parapet + teak frame around the first-floor front
    ext.add("plaster", X0 - 0.35, X1 + 0.35, YR - 0.35, YF + 1.5, ROOF - SLAB, ROOF + 0.05)
    for (a, b, c, d) in ((X0 - 0.35, X1 + 0.35, YR - 0.35, YR - 0.2), (X0 - 0.35, X1 + 0.35, YF + 1.35, YF + 1.5),
                         (X0 - 0.35, X0 - 0.2, YR - 0.35, YF + 1.5), (X1 + 0.2, X1 + 0.35, YR - 0.35, YF + 1.5)):
        ext.add("plaster", a, b, c, d, ROOF + 0.05, ROOF + 0.95)
    ext.add("teak", X0 - 0.36, X1 + 0.36, YF + 1.2, YF + 1.52, ROOF - SLAB - 0.4, ROOF + 0.96)   # fascia
    ext.add("teak", X1 - 0.05, X1 + 0.3, YF - 0.2, YF + 1.5, L1 - SLAB, ROOF - SLAB)               # side fin
    # balcony slab + glass rail
    ext.add("grey", X0, X1, YF, YF + 1.2, L1 - SLAB, L1)
    glass.add("glass", X0, X1 - 0.06, YF + 1.15, YF + 1.18, L1, L1 + 1.05)
    glass.add("metal", X0, X1 - 0.06, YF + 1.14, YF + 1.19, L1 + 1.05, L1 + 1.09)
    # entrance porch canopy + steps
    ext.add("teak", X0 - 0.2, X0 + 2.4, YF, YF + 1.6, L0 + 2.75, L0 + 2.9)
    for i in range(3):
        ext.add("grey", X0 + 0.3, X0 + 2.0, YF + 0.3 * (3 - i), YF + 0.3 * (4 - i), 0, PLINTH * (i + 1) / 3)

def interior(inn):
    # partitions
    for z in (L0, L1):
        top = z + STOREY
        wall(inn, "plaster", "y", 0.43, YR, -1.66, z, top, T_INT, [(0.4, 0.9, 0, 2.1)])          # kitchen/bath
        wall(inn, "plaster", "x", -2.0, 0.43, X1, z, top, T_INT, [(0.2, 0.9, 0, 2.1)])         # bath/stair
        if z == L1:
            wall(inn, "plaster", "x", -1.66, X0, 0.43, z, top, T_INT, [(2.6, 0.9, 0, 2.1)])   # bedroom 2 door
            wall(inn, "plaster", "x", 1.34, X0, STAIR[0], z, top, T_INT, [(3.6, 0.95, 0, 2.1)])  # bedroom 1 door
        else:
            wall(inn, "plaster", "x", -1.66, X0, 0.43, z, top, T_INT, [(0.25, 3.0, 0, 2.4)])  # wide kitchen opening
        wall(inn, "plaster", "y", STAIR[0], STAIR[2], STAIR[3], z, top, T_INT, [(0.2, 1.2, 0, 2.4)] if z == L0 else [])
    # floors and ceilings
    for z in (L0, L1):
        inn.add("floor" if z == L0 else "woodfloor", X0 + 0.11, X1 - 0.11, YR + 0.11, YF - 0.11, z - 0.01, z)
        inn.add("ceiling", X0 + 0.11, X1 - 0.11, YR + 0.11, YF - 0.11, z + STOREY - SLAB - 0.01, z + STOREY - SLAB)
    # stairs (U shape)
    sx0, sx1, sy0, sy1 = STAIR
    mid = (sx0 + sx1) / 2
    n = 9
    for i in range(n):
        h = L0 + STOREY / 2 * (i + 1) / n
        inn.add("oak", sx0 + 0.06, mid - 0.03, sy1 - 0.28 * (i + 1), sy1 - 0.28 * i, h - 0.05, h)
        h2 = L0 + STOREY / 2 + STOREY / 2 * (i + 1) / n
        inn.add("oak", mid + 0.03, sx1 - 0.06, sy0 + 0.6 + 0.28 * i, sy0 + 0.6 + 0.28 * (i + 1), h2 - 0.05, h2)
    inn.add("oak", sx0 + 0.06, sx1 - 0.06, sy0 + 0.06, sy0 + 0.6, L0 + STOREY / 2 - 0.05, L0 + STOREY / 2)

def furniture(f):
    z = L0
    # ---- living (front, ground)
    f.add("rug", -2.9, 1.2, 2.2, 5.0, z, z + 0.015)
    f.add("fabric", -2.8, 0.6, 4.95, 5.85, z, z + 0.42)           # sofa seat
    f.add("fabric", -2.8, 0.6, 5.65, 5.9, z, z + 0.85)            # back
    f.add("fabric", -2.8, -2.55, 4.95, 5.9, z, z + 0.62)          # arms
    f.add("fabric", 0.35, 0.6, 4.95, 5.9, z, z + 0.62)
    f.add("accent", -2.4, -1.9, 5.45, 5.65, z + 0.42, z + 0.8)
    f.add("accent", -0.1, 0.4, 5.45, 5.65, z + 0.42, z + 0.8)
    f.add("walnut", -1.7, -0.2, 3.6, 4.3, z + 0.3, z + 0.36)      # coffee table
    f.add("black", -1.65, -1.6, 3.65, 3.7, z, z + 0.3); f.add("black", -0.3, -0.25, 4.2, 4.25, z, z + 0.3)
    f.add("walnut", -3.1, 0.9, 1.5, 1.95, z, z + 0.5)             # TV console
    f.add("tv", -2.1, -0.1, 1.55, 1.6, z + 1.0, z + 2.13)
    f.add("fabric", 1.6, 2.4, 3.2, 4.0, z, z + 0.45)              # lounge chair
    f.add("fabric", 2.3, 2.45, 3.2, 4.0, z, z + 0.8)
    f.add("plant", 2.9, 3.3, 5.4, 5.8, z, z + 1.2)
    f.add("art", -3.43, -3.4, 2.6, 4.4, z + 1.2, z + 2.2)
    # dining (open plan)
    f.add("oak", -2.9, -0.7, -1.2, 0.2, z + 0.72, z + 0.77)
    for cx in (-2.5, -1.8, -1.1):
        for cy, s in ((-1.55, 1), (0.55, -1)):
            f.add("walnut", cx - 0.22, cx + 0.22, cy - 0.22, cy + 0.22, z + 0.42, z + 0.46)
            f.add("walnut", cx - 0.22, cx + 0.22, cy + 0.2 * s - 0.03, cy + 0.2 * s + 0.03, z + 0.46, z + 0.9)
    f.add("lamp", -2.0, -1.6, -0.7, -0.3, z + 2.3, z + 2.45)      # pendant
    # ---- kitchen (rear left, ground): L counter + tall units + island
    f.add("cabinet", X0 + 0.12, 0.3, YR + 0.12, YR + 0.72, z, z + 0.86)
    f.add("stone", X0 + 0.12, 0.3, YR + 0.12, YR + 0.75, z + 0.86, z + 0.9)
    f.add("cabinet", X0 + 0.12, X0 + 0.72, YR + 0.72, -2.2, z, z + 0.86)
    f.add("stone", X0 + 0.12, X0 + 0.75, YR + 0.72, -2.2, z + 0.86, z + 0.9)
    f.add("cabinet", X0 + 0.12, 0.3, YR + 0.12, YR + 0.47, z + 1.55, z + 2.3)       # wall cabinets
    f.add("black", -1.6, -0.9, YR + 0.2, YR + 0.65, z + 0.9, z + 0.92)            # hob
    f.add("cabinet", -0.6, 0.3, -2.3, -1.75, z, z + 2.2)                           # tall unit/fridge
    f.add("stone", -2.2, -0.9, -4.3, -3.4, z, z + 0.9)                             # island
    f.add("lamp", -1.8, -1.3, -3.95, -3.75, z + 2.4, z + 2.5)
    # ---- bedroom 1 (front, first floor)
    z = L1
    f.add("rug", -2.6, 0.8, 2.2, 4.6, z, z + 0.015)
    f.add("walnut", -2.6, 0.6, 1.5, 1.65, z, z + 1.2)             # headboard
    f.add("oak", -2.4, 0.4, 1.65, 3.75, z, z + 0.35)              # bed base
    f.add("linen", -2.35, 0.35, 1.7, 3.75, z + 0.35, z + 0.6)
    f.add("accent", -2.35, 0.35, 3.1, 3.6, z + 0.6, z + 0.63)     # throw
    f.add("linen", -2.1, -1.2, 1.75, 2.15, z + 0.6, z + 0.75); f.add("linen", -0.6, 0.3, 1.75, 2.15, z + 0.6, z + 0.75)
    for x in (-3.15, 0.75):
        f.add("walnut", x, x + 0.45, 1.55, 2.0, z, z + 0.5); f.add("lamp", x + 0.12, x + 0.33, 1.65, 1.88, z + 0.5, z + 0.8)
    f.add("oak", 2.0, X1 - 0.12, 1.5, 3.6, z, z + 2.4)            # wardrobe
    f.add("fabric", 1.7, 2.5, 4.7, 5.5, z, z + 0.45)              # reading chair
    f.add("plant", -3.3, -2.9, 5.4, 5.8, z, z + 1.1)
    # ---- bedroom 2 (rear left, first floor)
    f.add("walnut", X0 + 0.12, X0 + 0.27, -4.7, -2.7, z, z + 1.1)
    f.add("oak", X0 + 0.27, X0 + 2.3, -4.6, -2.8, z, z + 0.35)
    f.add("linen", X0 + 0.27, X0 + 2.25, -4.55, -2.85, z + 0.35, z + 0.58)
    f.add("accent", X0 + 1.6, X0 + 2.0, -4.55, -2.85, z + 0.58, z + 0.61)
    f.add("oak", -0.6, 0.3, YR + 0.12, YR + 0.62, z, z + 2.3)    # wardrobe
    f.add("oak", X0 + 0.3, X0 + 1.5, -2.2, -1.75, z + 0.72, z + 0.76)  # study desk
    f.add("lamp", X0 + 0.4, X0 + 0.6, -2.1, -1.9, z + 0.76, z + 1.1)

def site_bits(ext):
    hw, hd = PLOT_W / 2, PLOT_D / 2
    ext.add("grass", -hw, hw, -hd, hd, -0.02, 0.0)
    ext.add("paver", 1.2, X1 + 0.6, YF, hd, 0.0, 0.02)                 # driveway
    ext.add("paver", X0 + 0.3, X0 + 2.0, YF + 1.2, hd, 0.0, 0.02)       # path to door
    # compound wall with a gate opening at the driveway + pedestrian gate
    for (a, b, c, d) in ((-hw, -hw + 0.2, -hd, hd), (hw - 0.2, hw, -hd, hd), (-hw, hw, -hd, -hd + 0.2)):
        ext.add("grey", a, b, c, d, 0, 1.5)
    ext.add("grey", -hw, X0 + 0.3, hd - 0.2, hd, 0, 1.2)
    ext.add("grey", X0 + 2.0, 1.2, hd - 0.2, hd, 0, 1.2)
    ext.add("black", 1.2, X1 + 0.6, hd - 0.12, hd - 0.08, 0, 1.3)       # sliding gate
    for i in range(5):
        ext.add("plant", -hw + 0.3, -hw + 1.0, -hd + 1 + i * 1.6, -hd + 1.7 + i * 1.6, 0, 0.8)

def villa_scene():
    sc = bpy.data.scenes.get("Sample villa") or bpy.data.scenes.new("Sample villa")
    for o in list(sc.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for c in list(sc.collection.children):
        bpy.data.collections.remove(c)
    return sc

def lights(sc, col):
    sun = bpy.data.lights.new("Villa sun", "SUN"); sun.energy = 4.0; sun.color = (1, 0.9, 0.78); sun.angle = math.radians(1)
    so = bpy.data.objects.new("Villa sun", sun); so.rotation_euler = (math.radians(55), 0, math.radians(-150)); col.objects.link(so)
    for rid, lvl, (x0, x1, y0, y1), _ in ROOMS:
        z = (L0 if lvl == 0 else L1) + STOREY - SLAB - 0.05
        a = bpy.data.lights.new(f"Ceiling light · {rid}", "AREA")
        a.shape = "RECTANGLE"; a.size = (x1 - x0) * 0.6; a.size_y = (y1 - y0) * 0.6
        a.energy = 22 * (x1 - x0) * (y1 - y0); a.color = (1, 0.88, 0.72)
        ao = bpy.data.objects.new(a.name, a); ao.location = ((x0 + x1) / 2, (y0 + y1) / 2, z); col.objects.link(ao)
    w = bpy.data.worlds.get("Villa sky") or bpy.data.worlds.new("Villa sky")
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*srgb("#cfe0ee"), 1); bg.inputs["Strength"].default_value = 1.2
    sc.world = w

def build():
    materials()
    sc = villa_scene()
    ext_c = bpy.data.collections.new("Villa exterior (→ villa.glb)"); sc.collection.children.link(ext_c)
    int_c = bpy.data.collections.new("Villa interior (renders only)"); sc.collection.children.link(int_c)
    light_c = bpy.data.collections.new("Villa lights"); sc.collection.children.link(light_c)
    ext, glass = Parts("Villa", ext_c), Parts("Villa windows", ext_c)
    shell(ext, glass); site_bits(ext)
    inn = Parts("Villa interior", int_c)
    interior(inn)
    fur = Parts("Villa furniture", int_c)
    furniture(fur)
    for p in (ext, glass, inn, fur):
        p.done()
    lights(sc, light_c)
    sc.render.engine = "CYCLES"
    print("villa", {c.name: len(c.objects) for c in (ext_c, int_c, light_c)})
    return sc

if __name__ == "__main__":
    build()
