"""Derive the 3D site (roads, pads, greens, wall, gate, props, plot facts) from the CAD data.

Reads  src/data/generated/<project>.{site,plots}.json   (metres, CAD frame, y north)
Writes src/data/generated/<project>.site3d.json          (read through @/lib/data: getSite3D)

Points are [east, north] in metres from the centre of the site (x - cx, y - cy).
The web scene draws everything procedurally from this file; scripts/blender/build_site.py
can build the same site in Blender from it.

    scripts/ingest/.venv/bin/python scripts/blender/prepare_site.py dwc-2
"""
import json, math, sys
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point, MultiPolygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
pid = sys.argv[1] if len(sys.argv) > 1 else "dwc-2"
site = json.loads((ROOT / f"src/data/generated/{pid}.site.json").read_text())
plots = json.loads((ROOT / f"src/data/generated/{pid}.plots.json").read_text())["plots"]
cx, cy = site["meta"]["size"][0] / 2, site["meta"]["size"][1] / 2

FOOTPATH_M = 1.5          # kerb + footpath ring around each block of plots
LIGHT_EVERY_M = 32
TREE_EVERY_M = 9

def loc(p):  # CAD -> scene frame (Blender X/Y, Z up)
    return [round(p[0] - cx, 2), round(p[1] - cy, 2)]

def rings(g):
    out = []
    for q in getattr(g, "geoms", [g]):
        if q.is_empty or q.geom_type != "Polygon" or q.area < 1:
            continue
        out.append({"outer": [loc(c) for c in list(q.exterior.coords)[:-1]],
                    "holes": [[loc(c) for c in list(h.coords)[:-1]] for h in q.interiors]})
    return out

boundary = Polygon(site["boundary"]).buffer(0)
plot_polys = [Polygon(p["geometry"]["polygon"]) for p in plots if p.get("geometry")]
blocks = unary_union(plot_polys)
pads = unary_union([b.buffer(FOOTPATH_M, join_style=2) for b in getattr(blocks, "geoms", [blocks])]).intersection(boundary)
greens = unary_union([Polygon(g).buffer(0) for g in site["greens"]]).intersection(boundary)
commons_all = [(c["label"], Polygon(c["polygon"]).buffer(0)) for c in site["commonPlots"]]
commons = unary_union([c for _, c in commons_all]).difference(greens).intersection(boundary)
open_land = unary_union([greens, commons])
roads = boundary.difference(pads).difference(open_land)

# Road centrelines from the CAD road labels (direction = label rotation).
def centreline(at, rot_deg, clip, keep_containing=True):
    a = math.radians(rot_deg)
    d = (math.cos(a) * 1500, math.sin(a) * 1500)
    line = LineString([(at[0] - d[0], at[1] - d[1]), (at[0] + d[0], at[1] + d[1])])
    inter = line.intersection(clip)
    parts = [g for g in getattr(inter, "geoms", [inter]) if g.geom_type == "LineString" and g.length > 5]
    if not parts:
        return None
    pt = Point(at)
    return min(parts, key=lambda g: g.distance(pt)) if keep_containing else parts

internal, approach = [], []
for r in site["roadLabels"]:
    inside = boundary.distance(Point(r["at"])) <= 20   # labels sit on or just past the edge
    if inside:
        seg = centreline(r["at"], r["rotation"], roads.buffer(0.5))
        if seg is not None and seg.length > 15:
            internal.append({"widthM": r["widthM"], "line": [loc(c) for c in seg.coords]})
    else:
        a = math.radians(r["rotation"])
        d = (math.cos(a) * 320, math.sin(a) * 320)
        seg = LineString([(r["at"][0] - d[0], r["at"][1] - d[1]), (r["at"][0] + d[0], r["at"][1] + d[1])])
        seg = seg.difference(boundary.buffer(2))
        for g in getattr(seg, "geoms", [seg]):
            if g.length > 20:
                approach.append({"widthM": r["widthM"], "line": [loc(c) for c in g.coords]})

# Entrance: the widest internal-road label that sits on (or just outside) the boundary.
gate = None
for r in site["roadLabels"]:
    pt = Point(r["at"])
    if r["widthM"] < 12 or boundary.exterior.distance(pt) > 20:
        continue
    near = boundary.exterior.interpolate(boundary.exterior.project(pt))
    if gate is None or near.x < gate["cadX"]:
        gate = {"cadX": round(near.x, 2), "at": loc((near.x, near.y)), "rotationDeg": r["rotation"], "widthM": r["widthM"]}

# Entrance road: from the gate to the nearest end of an internal road of the same width.
# In the CAD it runs through the west green, so carve it out of the greens.
if gate:
    g0 = Point(gate["at"][0] + cx, gate["at"][1] + cy)
    ends = [Point(e[0] + cx, e[1] + cy) for r in internal if r["widthM"] >= gate["widthM"]
            for e in (r["line"][0], r["line"][-1]) if boundary.exterior.distance(Point(e[0] + cx, e[1] + cy)) < 3
            and g0.distance(Point(e[0] + cx, e[1] + cy)) > 5]
    if ends:
        e = min(ends, key=g0.distance)
        entry = LineString([g0, e])
        cut = entry.buffer(gate["widthM"] / 2, cap_style=2)
        greens = greens.difference(cut); commons = commons.difference(cut)
        open_land = unary_union([greens, commons]); roads = unary_union([roads, cut.intersection(boundary)])
        internal.append({"widthM": gate["widthM"], "line": [loc(g0.coords[0]), loc(e.coords[0])], "entrance": True})

# Approach from the gate to the outer (18/24 m) roads.
if gate and approach:
    a = math.radians(gate["rotationDeg"])
    g0 = (gate["at"][0] + cx, gate["at"][1] + cy)
    ray = LineString([g0, (g0[0] - math.cos(a) * 600, g0[1] - math.sin(a) * 600)])
    outer = unary_union([LineString([(x + cx, y + cy) for x, y in r["line"]]) for r in approach])
    hit = ray.intersection(outer)
    if not hit.is_empty:
        pts = [hit] if hit.geom_type == "Point" else list(getattr(hit, "geoms", []))
        end = min(pts, key=lambda q: q.distance(Point(g0)))
        approach.append({"widthM": gate["widthM"], "line": [loc(g0), loc((end.x, end.y))]})

# Boundary wall: the site outline with an opening for the gate.
wall_line = boundary.exterior
if gate:
    g = Point(gate["at"][0] + cx, gate["at"][1] + cy)
    wall_line = wall_line.difference(g.buffer(gate["widthM"] / 2 + 3))
wall = [[loc(c) for c in w.coords] for w in getattr(wall_line, "geoms", [wall_line]) if w.length > 1]

# Lights: along each internal centreline, alternating sides, at the road edge.
lights = []
for road in internal:
    ln = LineString(road["line"])
    n = int(ln.length // LIGHT_EVERY_M)
    for i in range(1, n + 1):
        s = i * LIGHT_EVERY_M
        p, q = ln.interpolate(s - 0.5), ln.interpolate(s + 0.5)
        dx, dy = q.x - p.x, q.y - p.y; L = math.hypot(dx, dy) or 1
        nx, ny = -dy / L, dx / L
        side = 1 if i % 2 else -1
        off = road["widthM"] / 2 + 0.6
        c = ln.interpolate(s)
        lights.append({"at": [round(c.x + nx * off * side, 2), round(c.y + ny * off * side, 2)],
                       "facing": round(math.degrees(math.atan2(-ny * side, -nx * side)), 1)})

# Trees: ring inside each green / common plot, plus along the boundary wall.
trees = []
def ring_points(geom, inset, every):
    out = []
    for q in getattr(geom, "geoms", [geom]):
        r = q.buffer(-inset)
        for g in getattr(r, "geoms", [r]):
            if g.is_empty or g.geom_type != "Polygon":
                continue
            ex = g.exterior
            for i in range(int(ex.length // every)):
                p = ex.interpolate(i * every)
                out.append([round(p.x - cx, 2), round(p.y - cy, 2)])
    return out
trees += ring_points(open_land, 2.5, TREE_EVERY_M)
trees += ring_points(boundary, 2.2, TREE_EVERY_M * 1.6)
# keep wall-line trees off roads and pads
from shapely.geometry import Point as P
pad_zone = pads.buffer(0.5)
trees = [t for t in trees if not pad_zone.contains(P(t[0] + cx, t[1] + cy)) and not roads.contains(P(t[0] + cx, t[1] + cy)) or open_land.contains(P(t[0] + cx, t[1] + cy))]

# Community centre on the largest common plot; parking beside it.
largest = max(commons_all, key=lambda c: c[1].area)
cc_poly = largest[1]
mrr = cc_poly.minimum_rotated_rectangle
xs = list(mrr.exterior.coords)[:-1]
e0 = (xs[1][0] - xs[0][0], xs[1][1] - xs[0][1]); e1 = (xs[2][0] - xs[1][0], xs[2][1] - xs[1][1])
long_e = e0 if math.hypot(*e0) >= math.hypot(*e1) else e1
rot = math.atan2(long_e[1], long_e[0])
L, D = max(math.hypot(*e0), math.hypot(*e1)), min(math.hypot(*e0), math.hypot(*e1))
ccx, ccy = mrr.centroid.x, mrr.centroid.y
ux, uy, vx, vy = math.cos(rot), math.sin(rot), -math.sin(rot), math.cos(rot)
def rect(u, v, w, d):
    c = (ccx + ux * u + vx * v, ccy + uy * u + vy * v)
    return {"centre": loc(c), "size": [round(w, 2), round(d, 2)],
            "poly": Polygon([(c[0] + ux * a * w / 2 + vx * b * d / 2, c[1] + uy * a * w / 2 + vy * b * d / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])}
building = rect(-L * 0.18, 0, min(32.0, L * 0.38), min(16.0, D * 0.42))
parking = rect(L * 0.24, 0, min(34.0, L * 0.4), min(22.0, D * 0.6))
keepout = unary_union([building["poly"].buffer(6), parking["poly"].buffer(3)])
trees = [t for t in trees if not keepout.contains(Point(t[0] + cx, t[1] + cy))]
community = {"label": largest[0], "rotationDeg": round(math.degrees(rot), 1),
             "building": {k: v for k, v in building.items() if k != "poly"},
             "parking": {k: v for k, v in parking.items() if k != "poly"}}

# Benches: along the inside edge of parks, facing into them.
benches = []
for q in getattr(open_land, "geoms", [open_land]):
    inner = q.buffer(-4.5)
    for g in getattr(inner, "geoms", [inner]):
        if g.is_empty or g.geom_type != "Polygon" or g.area < 150:
            continue
        ex = g.exterior
        for i in range(int(ex.length // 24)):
            p0, p1 = ex.interpolate(i * 24), ex.interpolate(i * 24 + 1)
            if keepout.contains(p0):
                continue
            benches.append({"at": loc((p0.x, p0.y)), "rotationDeg": round(math.degrees(math.atan2(p1.y - p0.y, p1.x - p0.x)), 1)})

# Facts for the plot panel: size of the plot's rectangle, the road in front, the nearest park.
road_lines = [(r["widthM"], LineString([(x + cx, y + cy) for x, y in r["line"]])) for r in internal]
parks = unary_union([greens, commons])
facts = {}
for p in plots:
    g = p.get("geometry")
    if not g:
        continue
    poly = Polygon(g["polygon"])
    r = poly.minimum_rotated_rectangle
    c = list(r.exterior.coords)
    sides = sorted([math.dist(c[0], c[1]), math.dist(c[1], c[2])])
    width, road = min(((w, poly.distance(l)) for w, l in road_lines), key=lambda t: t[1], default=(None, None))
    facts[p["id"]] = {"widthM": round(sides[0], 2), "depthM": round(sides[1], 2),
                      "roadWidthM": width, "parkM": round(poly.distance(parks), 1) if not parks.is_empty else None}

out = {
    "$generated": f"scripts/blender/prepare_site.py from src/data/generated/{pid}.*.json",
    "projectId": pid, "units": "m", "centre": [cx, cy],
    "boundary": rings(boundary), "pads": rings(pads), "greens": rings(greens), "commons": rings(commons),
    "roads": rings(roads), "internalRoads": internal, "approachRoads": approach,
    "gate": {k: v for k, v in gate.items() if k != "cadX"} if gate else None, "wall": wall,
    "lights": lights, "trees": trees, "benches": benches, "community": community, "plotFacts": facts,
}
dst = ROOT / f"src/data/generated/{pid}.site3d.json"
dst.write_text(json.dumps(out, separators=(",", ":")))
print(dst.relative_to(ROOT), "roads", len(internal), "approach", len(approach), "lights", len(lights),
      "trees", len(trees), "gate", gate, "community", community["label"], "facts", len(facts),
      "road area m2", round(roads.area), "pads", len(out["pads"]))
