"""Bake ambient occlusion and export the site for the web.

Run inside Blender after build_site.py:
    exec(open("<repo>/scripts/blender/export_site.py").read(), {"__name__": "__main__", "REPO": "<repo>", "PROJECT": "dwc-2"})

Outputs
  public/models/site.glb    static site (one mesh, a material per surface), Draco,
                            baked AO in a second UV set as the glTF occlusion map
  public/models/props.glb   street light + trees, one copy each (R3F instances them)
  src/data/generated/<project>.scene3d.json   where R3F puts the props, gate, community centre
"""
import bpy, bmesh, json, math, os

REPO = globals().get("REPO", os.getcwd())
PROJECT = globals().get("PROJECT", "dwc-2")
AO_SIZE = int(globals().get("AO_SIZE", 2048))
AO_SAMPLES = int(globals().get("AO_SAMPLES", 64))
AO_OUT = int(globals().get("AO_OUT", 1024))   # shipped texture size
SITE = "Site (static → site.glb)"
PROPS = "Props (prototypes → props.glb)"
PLACED = "Props placed (renders only)"
NO_AO = {"Land", "Road markings", "Parking · bay lines", "Gate sign"}

def objs(col):
    return [o for o in bpy.data.collections[col].all_objects if o.type == "MESH"]

def select(objs_, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs_:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs_[0]

def join_site():
    meshes = [o for o in objs(SITE) if o.name.split(".")[0] not in NO_AO]
    select(meshes)
    bpy.ops.object.join()
    site = bpy.context.view_layer.objects.active
    site.name = "Site"
    # Bottom faces sit on the asphalt and are never seen: drop them (smaller file, better AO texel use).
    bm = bmesh.new(); bm.from_mesh(site.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context="FACES")
    bm.to_mesh(site.data); bm.free()
    return site

def ao_uv(ob):
    me = ob.data
    if "AO" not in me.uv_layers:
        me.uv_layers.new(name="AO")
    me.uv_layers.active = me.uv_layers["AO"]
    select([ob])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002, area_weight=1.0, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")

def bake_ao(ob):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = AO_SAMPLES
    try:
        sc.cycles.device = "GPU"
    except TypeError:
        pass
    img = bpy.data.images.get("site_ao") or bpy.data.images.new("site_ao", AO_SIZE, AO_SIZE, alpha=False)
    img.generated_color = (1, 1, 1, 1)
    for m in ob.data.materials:
        nt = m.node_tree
        n = nt.nodes.get("AO bake target") or nt.nodes.new("ShaderNodeTexImage")
        n.name = "AO bake target"; n.image = img
        nt.nodes.active = n
    # Everything visible occludes (trees, lights) but only the site receives.
    select([ob])
    sc.render.bake.margin = 4
    sc.world.light_settings.distance = 6.0 if hasattr(sc.world, "light_settings") else None
    bpy.ops.object.bake(type="AO", uv_layer="AO")
    smooth(img)
    img.filepath_raw = os.path.join(REPO, "assets/blender/site_ao.png")
    img.file_format = "PNG"
    img.save()
    return img

def smooth(img, passes=2):
    """AO bakes are noisy and noise ruins JPEG size: blur a little, then scale to AO_OUT."""
    import numpy as np
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(a)
    g = a.reshape(h, w, 4)[:, :, 0]
    for _ in range(passes):
        p = np.pad(g, 1, mode="edge")
        g = sum(p[1 + dy:h + 1 + dy, 1 + dx:w + 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9
    g = np.clip(g * 0.85 + 0.15, 0, 1)          # never fully black: three.js multiplies indirect light only
    out = np.stack([g, g, g, np.ones_like(g)], axis=-1).ravel()
    img.pixels.foreach_set(out)
    img.scale(AO_OUT, AO_OUT)

def wire_occlusion(ob, img):
    """glTF exporter reads occlusion from a 'glTF Material Output' group's Occlusion input."""
    grp = bpy.data.node_groups.get("glTF Material Output")
    if not grp:
        grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    for m in ob.data.materials:
        nt = m.node_tree
        tex = nt.nodes["AO bake target"]
        uv = nt.nodes.get("AO uv") or nt.nodes.new("ShaderNodeUVMap")
        uv.name = "AO uv"; uv.uv_map = "AO"
        nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
        sep = nt.nodes.get("AO sep") or nt.nodes.new("ShaderNodeSeparateColor")
        sep.name = "AO sep"
        nt.links.new(tex.outputs["Color"], sep.inputs["Color"])
        out = next((n for n in nt.nodes if n.type == "GROUP" and n.node_tree == grp), None) or nt.nodes.new("ShaderNodeGroup")
        out.node_tree = grp
        nt.links.new(sep.outputs[0], out.inputs["Occlusion"])

def export(path, objects, **kw):
    select(objects)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True,
        export_yup=True, export_texcoords=True, export_normals=True, export_materials="EXPORT",
        export_image_format="JPEG", export_image_quality=78,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12, export_cameras=False, export_lights=False, **kw)
    return os.path.getsize(path)

def props_json(site_ob):
    placed = bpy.data.collections[PLACED].objects
    lights = [o for o in placed if o.name.startswith("Prop · street light") and "lamp" not in o.name]
    trees = [o for o in placed if o.name.startswith("Prop · tree") and "crown" not in o.name]
    r = lambda v: round(v, 2)
    # Blender (X, Y, Z-up) -> three.js (x, y-up, -z) is done by the exporter for meshes;
    # positions here stay in the site frame (east, north) like the rest of the data layer.
    geo = json.load(open(os.path.join(REPO, f"assets/blender/{PROJECT}.site-geo.json")))
    return {
        "$generated": "scripts/blender/export_site.py (Blender) from assets/blender/%s.site-geo.json" % PROJECT,
        "projectId": PROJECT,
        "frame": geo["frame"],
        "models": {"site": "/models/site.glb", "props": "/models/props.glb",
                   "propNames": {"streetLight": "Prop · street light", "trees": ["Prop · tree neem", "Prop · tree gulmohar"]}},
        "streetLights": [{"at": [r(o.location.x), r(o.location.y)], "rotationDeg": r(math.degrees(o.rotation_euler.z))} for o in lights],
        "trees": [{"at": [r(o.location.x), r(o.location.y)], "variant": 0 if "neem" in o.name else 1,
                   "scale": r(o.scale.x), "rotationDeg": r(math.degrees(o.rotation_euler.z))} for o in trees],
        "gate": geo["gate"], "community": {k: geo["community"][k] for k in ("label", "centre", "rotationDeg")},
    }

def main():
    out = os.path.join(REPO, "public/models")
    os.makedirs(out, exist_ok=True)
    site = join_site()
    ao_uv(site)
    img = bake_ao(site)
    wire_occlusion(site, img)
    keep = [site] + [o for o in objs(SITE) if o != site]
    s1 = export(os.path.join(out, "site.glb"), keep)
    p = objs(PROPS)
    s2 = export(os.path.join(out, "props.glb"), p)
    data = props_json(site)
    with open(os.path.join(REPO, f"src/data/generated/{PROJECT}.scene3d.json"), "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print("site.glb", round(s1 / 1024), "KB · props.glb", round(s2 / 1024), "KB · lights", len(data["streetLights"]), "trees", len(data["trees"]))

if __name__ == "__main__":
    main()
