"""Read a DXF (converted from DWG) and turn its linework into plot faces.

Nothing here knows about a particular project: patterns and tolerances come
from the project config in data-src/ingest/<project>.json.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

import ezdxf
from ezdxf import recover
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polygonize, unary_union

FLATTEN_DISTANCE = 0.05  # CAD units; max chord error when flattening arcs
SNAP_OVERSHOOT = 0.01    # CAD units a snap connector runs past the line it joins


@dataclass
class Label:
    text: str
    x: float
    y: float
    height: float
    rotation: float = 0.0

    @property
    def point(self) -> Point:
        return Point(self.x, self.y)


@dataclass
class CadData:
    lines: list[LineString]
    labels: list[Label]
    hatches: list[tuple[str, list[Polygon]]] = field(default_factory=list)


def read_dxf(path: str) -> CadData:
    doc, auditor = recover.readfile(path)
    if auditor.has_errors:
        raise RuntimeError(f"{path}: DXF has {len(auditor.errors)} unrecoverable errors")
    msp = doc.modelspace()

    lines: list[LineString] = []
    for e in msp.query("LWPOLYLINE LINE POLYLINE ARC"):
        pts = [(v.x, v.y) for v in ezdxf.path.make_path(e).flattening(FLATTEN_DISTANCE)]
        pts = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
        if len(pts) >= 2:
            lines.append(LineString(pts))

    labels = []
    for e in msp.query("MTEXT TEXT"):
        text = e.plain_text() if e.dxftype() == "MTEXT" else e.dxf.text
        ins = e.dxf.insert
        height = e.dxf.char_height if e.dxftype() == "MTEXT" else e.dxf.height
        rotation = e.get_rotation() if e.dxftype() == "MTEXT" else e.dxf.rotation
        labels.append(Label(text.strip(), ins.x, ins.y, height, rotation))

    hatches = []
    for h in msp.query("HATCH"):
        polys = []
        for p in ezdxf.path.from_hatch(h):
            pts = [(v.x, v.y) for v in p.flattening(FLATTEN_DISTANCE)]
            if len(pts) >= 4:
                poly = Polygon(pts).buffer(0)
                if not poly.is_empty:
                    polys.append(poly)
        hatches.append((h.dxf.pattern_name, polys))

    return CadData(lines=lines, labels=labels, hatches=hatches)


def _endpoint_degrees(network) -> dict[tuple[float, float], int]:
    deg: dict[tuple[float, float], int] = {}
    for seg in network.geoms:
        for c in (seg.coords[0], seg.coords[-1]):
            deg[c] = deg.get(c, 0) + 1
    return deg


def close_gaps(lines: list[LineString], max_distance: float, snap_distance: float) -> tuple[list[LineString], int]:
    """Close outlines that CAD left open.

    1. A dangling end within `snap_distance` of other linework is joined to it
       (ends drawn a few thousandths of a unit off a corner).
    2. Every end that dangled in the drawing is extended straight ahead, up to
       `max_distance`, until it meets other linework.
    3. Ends that still dangle are joined to their mutually nearest dangling end.
    Every pass only adds lines, so outlines can be split but never merged; the
    area check against Excel catches a wrong split.
    """
    network = unary_union(lines)
    added: list[LineString] = []
    deg = _endpoint_degrees(network)
    for seg in network.geoms:
        for end in (seg.coords[0], seg.coords[-1]):
            if deg.get(end, 0) != 1:
                continue
            others = network.difference(seg)
            pt = Point(end)
            if 0 < others.distance(pt) <= snap_distance:
                target = others.interpolate(others.project(pt)) if others.geom_type == "LineString" else \
                    min((g.interpolate(g.project(pt)) for g in others.geoms), key=lambda q: q.distance(pt))
                # Overshoot slightly so the connector crosses the line and is
                # noded with it; a connector ending exactly on it may not be.
                dx, dy = target.x - end[0], target.y - end[1]
                d = math.hypot(dx, dy)
                over = (target.x + dx / d * SNAP_OVERSHOOT, target.y + dy / d * SNAP_OVERSHOOT)
                added.append(LineString([end, over]))

    # Extend every end that dangled in the original drawing, snapped or not:
    # a snap can join an end to a neighbour's corner while the outline it
    # belongs to is still open towards the boundary.
    obstacles = unary_union(lines + added)
    for seg in network.geoms:
        coords = list(seg.coords)
        for end, prev in ((coords[-1], coords[-2]), (coords[0], coords[1])):
            if deg.get(end, 0) != 1:
                continue
            dx, dy = end[0] - prev[0], end[1] - prev[1]
            length = math.hypot(dx, dy)
            if length == 0:
                continue
            far = (end[0] + dx / length * max_distance, end[1] + dy / length * max_distance)
            ray = LineString([end, far])
            hit = ray.intersection(obstacles.difference(seg))
            if hit.is_empty:
                continue
            origin = Point(end)
            pts = [g for g in getattr(hit, "geoms", [hit])]
            nearest = min(
                (Point(c) for g in pts for c in g.coords if Point(c).distance(origin) > 1e-9),
                key=lambda p: p.distance(origin),
                default=None,
            )
            if nearest is not None:
                added.append(LineString([end, (nearest.x, nearest.y)]))

    # Last pass: ends that still dangle are joined to the nearest other
    # dangling end, when each is the other's nearest (an outline left open).
    # Only ends from the drawing count; the stubs that snap connectors leave
    # past the line they join are not outline ends.
    original_ends = {p for p, d in deg.items() if d == 1}
    ends = [p for p, d in _endpoint_degrees(unary_union(lines + added)).items() if d == 1 and p in original_ends]

    def nearest_end(p):
        others = [q for q in ends if q != p]
        return min(others, key=lambda q: math.dist(p, q), default=None)

    joined = set()
    for p in ends:
        q = nearest_end(p)
        if q is None or (q, p) in joined or math.dist(p, q) > max_distance:
            continue
        if nearest_end(q) == p:
            added.append(LineString([p, q]))
            joined.add((p, q))
    return lines + added, len(added)


def build_faces(lines: list[LineString]) -> list[Polygon]:
    return [f for f in polygonize(unary_union(lines)) if f.area > 0]


def match(labels: list[Label], pattern: str) -> list[Label]:
    rx = re.compile(pattern, re.IGNORECASE)
    return [lb for lb in labels if rx.search(lb.text)]


def smallest_face_containing(faces: list[Polygon], pt: Point, max_area: float = math.inf) -> int | None:
    hits = [i for i, f in enumerate(faces) if f.area <= max_area and f.covers(pt)]
    return min(hits, key=lambda i: faces[i].area) if hits else None


def nearest_face(faces: list[Polygon], pt: Point, max_distance: float, accept) -> int | None:
    """Nearest face within `max_distance` of a point that passes `accept(index)`."""
    hits = [(f.distance(pt), i) for i, f in enumerate(faces) if accept(i) and f.distance(pt) <= max_distance]
    return min(hits)[1] if hits else None
