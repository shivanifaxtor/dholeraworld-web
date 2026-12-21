"""Build the DWC-2 site base in Blender from assets/blender/<project>.site-geo.json.

Run inside Blender (MCP or Text editor):
    exec(open("<repo>/scripts/blender/build_site.py").read(), {"__name__": "__main__", "REPO": "<repo>", "PROJECT": "dwc-2"})

Everything is driven by the JSON (made by prepare_site.py from the CAD data); no
site coordinates live here. Plots are NOT modelled: R3F draws them on the pads.
Blender frame: X east, Y north, Z up (glTF export turns this into three.js Y-up).
"""
import bpy, bmesh, json, math, os
from mathutils import Vector, Matrix

REPO = globals().get("REPO", os.getcwd())
PROJECT = globals().get("PROJECT", "dwc-2")
GEO = json.load(open(os.path.join(REPO, f"assets/blender/{PROJECT}.site-geo.json")))

# Heights (m). Pads sit on top of the asphalt like a kerbed footpath.
H = {"land": -0.3, "asphalt": 0.0, "marking": 0.012, "pad": 0.15, "green": 0.12, "common": 0.1,
     "wall": 1.8, "wall_t": 0.23}

# ---------------------------------------------------------------- scene
def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for b in list(block):
            if b.users == 0:
                block.remove(b)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)

def collection(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c

# ---------------------------------------------------------------- materials
def mat(name, color, rough=0.8, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*srgb(color), 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*srgb(emit), 1)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED" if hasattr(m, "surface_render_method") else None
    return m

def srgb(hex_):
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(hex_[i:i + 2], 16)) for i in (1, 3, 5))

M = {}
KEEPOUT = []   # (centre, rot, half_u, half_v): no trees inside (building, parking)

def blocked(x, y):
    for (cx, cy), rot, hu, hv in KEEPOUT:
        dx, dy = x - cx, y - cy
        u = dx * math.cos(rot) + dy * math.sin(rot)
        v = -dx * math.sin(rot) + dy * math.cos(rot)
        if abs(u) < hu and abs(v) < hv:
            return True
    return False

def materials():
    M.update({
        "land": mat("Land · dry earth", "#b5a184", 0.95),
        "asphalt": mat("Asphalt", "#3a3a3d", 0.9),
        "marking": mat("Road marking", "#f2efe6", 0.6),
        "pad": mat("Footpath · concrete", "#c9c1b4", 0.85),
        "grass": mat("Grass", "#5f8a45", 0.95),
        "plaza": mat("Plaza · sandstone", "#d3c3a5", 0.8),
        "wall": mat("Boundary wall · plaster", "#e7dfd2", 0.85),
        "coping": mat("Wall coping · stone", "#bfae90", 0.7),
        "stone": mat("Gate · sandstone", "#d9c8a8", 0.7),
        "gold": mat("Gate · brass", "#c9a46a", 0.35, 1.0),
        "dark": mat("Metal · charcoal", "#2a2826", 0.45, 0.8),
        "post": mat("Lamp post · charcoal", "#2a2826", 0.45, 0.8),
        "lamp": mat("Lamp · warm", "#fff2d6", 0.3, 0, "#ffd9a0", 6.0),
        "plaster": mat("Building · white plaster", "#f1ede6", 0.8),
        "glass": mat("Glass · tinted", "#26323a", 0.08, 0.2),
        "wood": mat("Timber · teak", "#8a5a36", 0.6),
        "trunk": mat("Tree trunk", "#5b4636", 0.9),
        "leaf": mat("Foliage", "#3f6b35", 0.85),
        "leaf2": mat("Foliage · light", "#6f8f3d", 0.85),
        "parking": mat("Parking · pavers", "#77736d", 0.9),
    })

# ---------------------------------------------------------------- mesh helpers
def link(obj, col):
    col.objects.link(obj)
    return obj

def polygon_obj(name, rings, z, material, col, extrude=0.0):
    """Filled polygons with holes (scanfill), top at height z; `extrude` adds kerb sides down to z - extrude."""
    bm = bmesh.new()
    for r in rings:
        edges = []
        for loop in [r["outer"], *r["holes"]]:
            vs = [bm.verts.new((x, y, 0)) for x, y in loop]
            edges += [bm.edges.new((a, b)) for a, b in zip(vs, vs[1:] + vs[:1])]
        bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    if extrude:
        res = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
        bmesh.ops.translate(bm, vec=(0, 0, extrude), verts=[g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)])
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context="FACES")
    ob = mesh_obj(name, bm, material, col)
    ob.location.z = z - extrude
    return ob

def to_mesh(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active

def mesh_obj(name, bm, material, col):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    return link(ob, col)

def box(bm, centre, size, rot_z=0.0):
    """Add an oriented box to a bmesh. centre=(x,y,z) of the box centre."""
    r = Matrix.Rotation(rot_z, 4, "Z")
    t = Matrix.Translation(centre) @ r @ Matrix.Diagonal((*size, 1))
    bmesh.ops.create_cube(bm, size=1.0, matrix=t)

def strip(bm, a, b, width, z, thick=0.0):
    a, b = Vector((*a, 0)), Vector((*b, 0))
    d = b - a
    if d.length < 1e-3:
        return
    n = Vector((-d.y, d.x, 0)).normalized() * width / 2
    vs = [bm.verts.new((p.x, p.y, z)) for p in (a - n, b - n, b + n, a + n)]
    bm.faces.new(vs)

def along(line, step, start=0.0):
    """Yield (point, direction) every `step` m along a polyline."""
    pts = [Vector((*p, 0)) for p in line]
    acc, nxt = 0.0, start
    for a, b in zip(pts, pts[1:]):
        seg = (b - a)
        L = seg.length
        if L == 0:
            continue
        d = seg / L
        while nxt <= acc + L:
            yield a + d * (nxt - acc), d
            nxt += step
        acc += L

# ---------------------------------------------------------------- site parts
def ground(col):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1400)
    ob = mesh_obj("Land", bm, M["land"], col)
    ob.location.z = H["land"]
    polygon_obj("Asphalt (site)", GEO["roads"], H["asphalt"], M["asphalt"], col)
    polygon_obj("Plot pads + footpaths", GEO["pads"], H["pad"], M["pad"], col, extrude=H["pad"])
    polygon_obj("Greens", GEO["greens"], H["green"], M["grass"], col, extrude=H["green"])
    polygon_obj("Common plots", GEO["commons"], H["common"], M["plaza"], col, extrude=H["common"])

def roads(col):
    bm = bmesh.new()
    for r in GEO["approachRoads"]:
        for a, b in zip(r["line"], r["line"][1:]):
            strip(bm, a, b, r["widthM"], H["asphalt"] - 0.01)
    mesh_obj("Approach roads", bm, M["asphalt"], col)
    # Centre-line dashes 3 m on / 3 m off; edge lines on the 12 m+ roads.
    bm = bmesh.new()
    for r in GEO["internalRoads"] + GEO["approachRoads"]:
        line = r["line"]
        for p, d in along(line, 6.0, 1.5):
            strip(bm, (p.x, p.y), (p.x + d.x * 3, p.y + d.y * 3), 0.15, H["marking"])
        if r["widthM"] >= 12:
            n = Vector((-line[1][1] + line[0][1], line[1][0] - line[0][0], 0)).normalized() * (r["widthM"] / 2 - 0.6)
            for s in (1, -1):
                for a, b in zip(line, line[1:]):
                    strip(bm, (a[0] + n.x * s, a[1] + n.y * s), (b[0] + n.x * s, b[1] + n.y * s), 0.12, H["marking"])
    mesh_obj("Road markings", bm, M["marking"], col)

def boundary_wall(col):
    bm = bmesh.new(); cap = bmesh.new()
    for line in GEO["wall"]:
        for a, b in zip(line, line[1:]):
            a3, b3 = Vector((*a, 0)), Vector((*b, 0))
            d = b3 - a3
            if d.length < 0.05:
                continue
            ang = math.atan2(d.y, d.x)
            mid = (a3 + b3) / 2
            box(bm, (mid.x, mid.y, H["wall"] / 2), (d.length + H["wall_t"], H["wall_t"], H["wall"]), ang)
            box(cap, (mid.x, mid.y, H["wall"] + 0.05), (d.length + 0.3, 0.33, 0.1), ang)
        # pillars every 3 m give the long wall some rhythm
        for p, d in along(line, 3.0):
            box(bm, (p.x, p.y, H["wall"] / 2 + 0.05), (0.35, 0.35, H["wall"] + 0.1), math.atan2(d.y, d.x))
    mesh_obj("Boundary wall", bm, M["wall"], col)
    mesh_obj("Boundary wall coping", cap, M["coping"], col)

def gate(col):
    g = GEO["gate"]
    if not g:
        return
    x, y = g["at"]
    road = math.radians(g["rotationDeg"])
    across = road + math.pi / 2
    span = g["widthM"] + 2.0
    ux, uy = math.cos(across), math.sin(across)
    stone, gold = bmesh.new(), bmesh.new()
    for s in (1, -1):
        px, py = x + ux * s * (span / 2 + 0.9), y + uy * s * (span / 2 + 0.9)
        box(stone, (px, py, 3.6), (1.8, 1.8, 7.2), across)          # pillar
        box(stone, (px, py, 7.4), (2.2, 2.2, 0.4), across)          # capital
        box(gold, (px, py, 6.3), (1.84, 1.84, 0.18), across)        # brass band
        wx, wy = x + ux * s * (span / 2 + 4.5), y + uy * s * (span / 2 + 4.5)
        box(stone, (wx, wy, 1.4), (5.4, 0.6, 2.8), across)          # wing wall
    box(stone, (x, y, 7.9), (span + 3.6, 1.4, 1.1), across)          # lintel
    box(gold, (x, y, 7.9), (span * 0.72, 1.46, 0.55), across)        # sign band
    box(gold, (x, y, 0.45), (0.5, 0.5, 0.9), across)                 # centre bollard (guard post)
    mesh_obj("Entrance gate · stone", stone, M["stone"], col)
    mesh_obj("Entrance gate · brass", gold, M["gold"], col)
    # Name on the lintel (both faces), extruded text.
    for side in (1, -1):
        cu = bpy.data.curves.new("Gate sign", "FONT")
        cu.body = "DREAM WORLD CITY"
        cu.align_x = "CENTER"; cu.align_y = "CENTER"
        cu.size = 0.62; cu.extrude = 0.03
        ob = bpy.data.objects.new("Gate sign", cu)
        link(ob, col)
        cu.materials.append(M["wall"])
        nx, ny = math.cos(road), math.sin(road)
        ob.location = (x - nx * 0.75 * side, y - ny * 0.75 * side, 7.9)
        ob.rotation_euler = (math.pi / 2, 0, across + (0 if side < 0 else math.pi))
        to_mesh(ob)

def community_centre(col):
    c = GEO["community"]
    cx, cy = c["centre"]
    rot = math.radians(c["rotationDeg"])
    L, D = c["lengthM"], c["depthM"]
    ux, uy = math.cos(rot), math.sin(rot)
    vx, vy = -uy, ux
    at = lambda u, v: (cx + ux * u + vx * v, cy + uy * u + vy * v)
    W, Dp = min(32.0, L * 0.38), min(16.0, D * 0.42)
    b0 = at(-L * 0.18, 0)
    plaster, glass, wood, dark, park, mark, lawn = (bmesh.new() for _ in range(7))
    # Two stacked volumes; upper one cantilevers for a premium look.
    box(plaster, (*b0, 2.1), (W, Dp, 4.2), rot)
    up = (b0[0] + ux * 2.0, b0[1] + uy * 2.0)
    box(plaster, (*up, 6.3), (W + 4, Dp + 1, 4.2), rot)
    box(plaster, (*up, 8.6), (W + 4.2, Dp + 1.2, 0.4), rot)           # roof parapet slab
    box(glass, (*b0, 2.1), (W + 0.06, Dp - 2.0, 3.2), rot)           # ground glazing band
    box(glass, (*up, 6.3), (W + 4.06, Dp - 3.0, 2.2), rot)
    box(wood, (*at(-L * 0.18, Dp / 2 + 1.6), 3.6), (W * 0.45, 3.2, 0.2), rot)  # entrance canopy
    for s in (-1, 1):
        box(dark, (*at(-L * 0.18 + s * W * 0.2, Dp / 2 + 3.0), 1.8), (0.16, 0.16, 3.6), rot)
    # Parking beside the building: pavers + bay lines (2.5 m bays, 5 m deep, two rows).
    pc = at(L * 0.24, 0)
    PW, PD = min(34.0, L * 0.4), min(22.0, D * 0.6)
    box(park, (*pc, 0.11), (PW, PD, 0.03), rot)
    bays = int(PW // 2.5)
    for i in range(bays + 1):
        u = -PW / 2 + i * 2.5
        for v in (-PD / 2 + 2.5, PD / 2 - 2.5):
            p = (pc[0] + ux * u + vx * v, pc[1] + uy * u + vy * v)
            box(mark, (*p, 0.13), (0.12, 5.0, 0.01), rot)
    # Lawn + plaza strip in front.
    box(lawn, (*at(-L * 0.18, -Dp / 2 - 7), 0.12), (W + 6, 10, 0.05), rot)
    KEEPOUT.append((b0, rot, W / 2 + 5, Dp / 2 + 8))
    KEEPOUT.append((pc, rot, PW / 2 + 3, PD / 2 + 3))
    mesh_obj("Community centre · plaster", plaster, M["plaster"], col)
    mesh_obj("Community centre · glass", glass, M["glass"], col)
    mesh_obj("Community centre · timber", wood, M["wood"], col)
    mesh_obj("Community centre · metal", dark, M["dark"], col)
    mesh_obj("Parking · pavers", park, M["parking"], col)
    mesh_obj("Parking · bay lines", mark, M["marking"], col)
    mesh_obj("Community lawn", lawn, M["grass"], col)

# ---------------------------------------------------------------- props (instanced in R3F)
def street_light(col):
    bm, head = bmesh.new(), bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.11, radius2=0.06, depth=7.0,
                          matrix=Matrix.Translation((0, 0, 3.5)))
    box(bm, (0.8, 0, 6.95), (1.7, 0.08, 0.08))
    box(bm, (0, 0, 0.3), (0.34, 0.34, 0.6))
    box(head, (1.55, 0, 6.88), (0.6, 0.24, 0.1))
    pole = mesh_obj("Prop · street light", bm, M["post"], col)
    lamp = mesh_obj("Prop · street light lamp", head, M["lamp"], col)
    lamp.parent = pole
    return pole

def tree(col, name, leaf, h=6.5, r=2.4):
    bm, crown = bmesh.new(), bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.22, radius2=0.14, depth=h * 0.55,
                          matrix=Matrix.Translation((0, 0, h * 0.275)))
    bmesh.ops.create_icosphere(crown, subdivisions=2, radius=r, matrix=Matrix.Translation((0, 0, h * 0.68)) @ Matrix.Diagonal((1, 1, 0.82, 1)))
    bmesh.ops.create_icosphere(crown, subdivisions=1, radius=r * 0.7, matrix=Matrix.Translation((r * 0.6, 0.3, h * 0.82)))
    trunk = mesh_obj(name, bm, M["trunk"], col)
    c = mesh_obj(name + " crown", crown, leaf, col)
    c.parent = trunk
    return trunk

def place_props(protos, col):
    """Linked duplicates at the JSON spots, so the Blender renders show them too."""
    light, trees = protos
    for i, s in enumerate(GEO["lights"]):
        for src in [light, *light.children]:
            o = src.copy(); o.parent = None
            o.location = (s["at"][0], s["at"][1], 0) if src is light else (s["at"][0], s["at"][1], 0)
            o.rotation_euler.z = math.radians(s["facing"])
            col.objects.link(o)
    for i, (x, y) in enumerate(GEO["trees"]):
        if blocked(x, y):
            continue
        t = trees[i % len(trees)]
        sc = 0.8 + ((i * 37) % 9) / 20
        for src in [t, *t.children]:
            o = src.copy(); o.parent = None
            o.location = (x, y, H["green"])
            o.scale = (sc, sc, sc)
            o.rotation_euler.z = (i * 1.7) % 6.283
            col.objects.link(o)

# ---------------------------------------------------------------- lighting & camera
def lighting():
    sc = bpy.context.scene
    sun = bpy.data.lights.new("Sun · golden hour", "SUN")
    sun.energy = 3.2
    sun.color = (1.0, 0.86, 0.68)
    sun.angle = math.radians(1.2)
    so = bpy.data.objects.new("Sun · golden hour", sun)
    so.rotation_euler = (math.radians(68), 0, math.radians(-135))   # low, from the south-west
    sc.collection.objects.link(so)
    w = sc.world or bpy.data.worlds.new("World")
    sc.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*srgb("#d9b98f"), 1)
    bg.inputs["Strength"].default_value = 0.9
    cam = bpy.data.cameras.new("Camera · aerial")
    cam.lens = 32
    co = bpy.data.objects.new("Camera · aerial", cam)
    co.location = (-420, -380, 260)
    sc.collection.objects.link(co)
    look_at(co, (0, 0, 0))
    sc.camera = co
    cam.clip_end = 5000

def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

# ---------------------------------------------------------------- main
def build():
    reset()
    KEEPOUT.clear()
    materials()
    site = collection("Site (static → site.glb)")
    props = collection("Props (prototypes → props.glb)")
    placed = collection("Props placed (renders only)")
    ground(site); roads(site); boundary_wall(site); gate(site); community_centre(site)
    protos = (street_light(props), [tree(props, "Prop · tree neem", M["leaf"]), tree(props, "Prop · tree gulmohar", M["leaf2"], 5.5, 2.8)])
    for o in props.objects:
        if o.parent is None:
            o.location = (0, 0, 0)
    place_props(protos, placed)
    props.hide_render = True
    lighting()
    print("built", {c.name: len(c.objects) for c in bpy.data.collections})

if __name__ == "__main__":
    build()
