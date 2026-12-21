"""Build the plot dataset for one project from its DWG layout and Excel sheet.

    python build_dataset.py <repo-root> <project-config.json> <converted.dxf>

Writes the plots JSON, the site-geometry JSON and a Markdown report, all at
paths from the project config. Exits non-zero when a plot in the Excel sheet
has no geometry (and is not listed as a known gap in the overrides file) or a
CAD label has no Excel row, so a bad layout never reaches the website.
"""
from __future__ import annotations

import itertools
import json
import math
import re
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

import openpyxl
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polylabel, unary_union

import cad

SQM_PER_SQYD = 0.83612736
FACINGS = {"north": "North", "south": "South", "east": "East", "west": "West"}


# --------------------------------------------------------------------------- excel
def read_excel(path: Path, cols: dict, prefix: str) -> dict[int, dict]:
    ws = openpyxl.load_workbook(path, data_only=True, read_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(rows)]
    idx = {key: header.index(name) for key, name in cols.items()}
    out: dict[int, dict] = {}
    for r in rows:
        if not r or r[idx["plotNo"]] is None:
            continue
        plot_id = str(r[idx["plotNo"]]).strip()
        if not plot_id.startswith(prefix):
            raise ValueError(f"Unexpected plot id {plot_id!r} (expected prefix {prefix!r})")
        number = int(plot_id[len(prefix):])
        if number in out:
            raise ValueError(f"Duplicate plot {plot_id} in {path.name}")
        facing = FACINGS.get(str(r[idx["facing"]]).strip().lower())
        if facing is None:
            raise ValueError(f"{plot_id}: unknown facing {r[idx['facing']]!r}")
        plc = r[idx["plc"]]
        survey = str(r[idx["surveyNo"]]).strip()
        out[number] = {
            "id": plot_id,
            "number": number,
            "areaSqYd": round(float(r[idx["areaSqYd"]]), 2),
            "plcCategory": int(plc) if plc not in (None, "") else None,
            "surveyNos": [s.strip() for s in re.split(r"&|,|/", survey) if s.strip()],
            "facing": facing,
        }
    return out


# --------------------------------------------------------------------------- labels
def near(label: cad.Label, pt, tol: float) -> bool:
    return math.hypot(label.x - pt[0], label.y - pt[1]) <= tol


def apply_overrides(labels: list[cad.Label], fixes: dict, log: list[str]) -> list[cad.Label]:
    tol = fixes.get("tolerance", 0.5)
    labels = list(labels)
    for d in fixes.get("dropDuplicateLabels", []):
        hits = [lb for lb in labels if lb.text == d["cadText"] and near(lb, d["near"], tol)]
        if len(hits) < 2:
            raise ValueError(f"dropDuplicateLabels: expected 2+ '{d['cadText']}' near {d['near']}, found {len(hits)}")
        for extra in hits[1:]:
            labels.remove(extra)
        log.append(f"Dropped {len(hits) - 1} duplicate label '{d['cadText']}' at {d['near']}")
    for r in fixes.get("relabel", []):
        hits = [lb for lb in labels if lb.text == r["cadText"] and near(lb, r["near"], tol)]
        if len(hits) != 1:
            raise ValueError(f"relabel: expected 1 '{r['cadText']}' near {r['near']}, found {len(hits)}")
        hits[0].text = str(r["plotNo"])
        log.append(f"Relabelled CAD '{r['cadText']}' at {r['near']} → plot {r['plotNo']}")
    for a in fixes.get("assign", []):
        x, y = a["facePoint"]
        labels.append(cad.Label(str(a["plotNo"]), x, y, height=-1))
        log.append(f"Assigned plot {a['plotNo']} to the face at {a['facePoint']}")
    return labels


# --------------------------------------------------------------------------- geometry
def neighbours(faces: list[Polygon], i: int, exclude: set[int]) -> list[int]:
    f = faces[i]
    return [
        j for j, g in enumerate(faces)
        if j != i and j not in exclude and f.intersection(g).length > 0.5
    ]


def best_merge(faces, i, target_area, free, tol):
    """Join face i with up to three unlabelled neighbours if that brings its area to target."""
    cands = [j for j in neighbours(faces, i, set()) if j in free and faces[j].area < target_area]
    best = (abs(faces[i].area / target_area - 1), ())
    for k in range(1, min(3, len(cands)) + 1):
        for combo in itertools.combinations(cands, k):
            area = faces[i].area + sum(faces[j].area for j in combo)
            err = abs(area / target_area - 1)
            if err < best[0]:
                best = (err, combo)
    return best[1] if best[0] <= tol else ()


def ring(poly: Polygon, tf) -> list[list[float]]:
    poly = poly.simplify(0.01, preserve_topology=True)
    coords = list(poly.exterior.coords)[:-1]
    return [tf(x, y) for x, y in coords]


# --------------------------------------------------------------------------- main
def main(root: Path, config_path: Path, dxf_path: Path) -> int:
    cfg = json.loads(config_path.read_text())
    c = cfg["cad"]
    fixes = json.loads((root / cfg["overrides"]).read_text())
    log: list[str] = []

    excel = read_excel(root / cfg["sources"]["xlsx"], cfg["excelColumns"], cfg["plotIdPrefix"])

    data = cad.read_dxf(str(dxf_path))
    for a in fixes.get("addLines", []):
        data.lines.append(LineString([a["from"], a["to"]]))
        log.append(f"Added missing CAD line {a['from']} → {a['to']}")
    lines, n_closed = cad.close_gaps(data.lines, c["gapCloseDistance"], c["snapDistance"])
    faces = cad.build_faces(lines)
    log.append(f"{len(data.lines)} CAD lines, {n_closed} gap-closing segments added, {len(faces)} faces")

    plot_labels = [
        lb for lb in cad.match(data.labels, c["plotLabelPattern"])
        if abs(lb.height - c["plotLabelHeight"]) < 0.05
    ]
    plot_labels = apply_overrides(plot_labels, fixes, log)

    problems: list[str] = []
    seen: set[int] = set()
    labels_by_plot: dict[int, cad.Label] = {}
    for lb in plot_labels:
        n = int(lb.text)
        if n not in excel:
            problems.append(f"CAD label {n} at ({lb.x:.1f}, {lb.y:.1f}) has no row in the Excel sheet")
        elif n in seen:
            problems.append(f"Plot {n} is labelled more than once in CAD")
        else:
            labels_by_plot[n] = lb
        seen.add(n)

    def target_units(n: int) -> float:
        return excel[n]["areaSqYd"] * SQM_PER_SQYD * units2_per_m2

    # Scale: CAD units are not metres. Estimate it from the face each label
    # sits in; the median is robust to the few labels that sit in a wrong face.
    ratios = []
    for n, lb in labels_by_plot.items():
        i = cad.smallest_face_containing(faces, lb.point)
        if i is not None:
            ratios.append(faces[i].area / (excel[n]["areaSqYd"] * SQM_PER_SQYD))
    units2_per_m2 = statistics.median(ratios)
    m_per_unit = 1 / math.sqrt(units2_per_m2)
    log.append(f"Scale: 1 CAD unit = {m_per_unit:.4f} m (median of {len(ratios)} labels)")

    # Match each label to its outline. A face much bigger than the plot is not
    # its outline (the drawing frame, a road, an outline left open), and a
    # label drawn just outside its outline is moved to the nearest free face of
    # about the right size.
    face_of: dict[int, int] = {}
    owner: dict[int, int] = {}
    pending: list[int] = []
    for n, lb in labels_by_plot.items():
        i = cad.smallest_face_containing(faces, lb.point, max_area=target_units(n) * 1.5)
        if i is None or i in owner:
            pending.append(n)
            continue
        face_of[n], owner[i] = i, n
    for n in pending:
        lb, t = labels_by_plot[n], target_units(n)
        i = cad.nearest_face(
            faces, lb.point, c["labelSnapDistance"],
            lambda j: j not in owner and abs(faces[j].area / t - 1) <= c["areaWarnTolerance"],
        )
        if i is None:
            problems.append(f"Plot {n}: no closed outline of the right size at or near its label ({lb.x:.1f}, {lb.y:.1f})")
            continue
        face_of[n], owner[i] = i, n
        log.append(f"Plot {n}: label sits outside its outline; matched to the nearest outline of the right size")

    def cad_area_sqyd(poly: Polygon) -> float:
        return poly.area / units2_per_m2 / SQM_PER_SQYD

    # Faces with no plot label that are plot-sized may be part of a plot that a
    # stray line (a setback or corner splay) has cut in two.
    labelled = set(owner)
    green = unary_union([p for name, ps in data.hatches if name == c["greenHatchPattern"] for p in ps])
    free = {i for i in range(len(faces)) if i not in labelled and not faces[i].within(green.buffer(0.5))}

    plots = []
    geom_issues = []
    for n in sorted(excel):
        row = excel[n]
        rec = {**row, "status": cfg["defaultStatus"], "geometry": None, "geometryCheck": "missing"}
        if n in face_of:
            i = face_of[n]
            target = row["areaSqYd"] * SQM_PER_SQYD * units2_per_m2
            poly = faces[i]
            err = abs(poly.area / target - 1)
            if err > c["areaTolerance"]:
                combo = best_merge(faces, i, target, free, c["areaTolerance"])
                if combo:
                    poly = unary_union([faces[i], *[faces[j] for j in combo]])
                    free -= set(combo)
                    log.append(f"Plot {n}: joined {len(combo)} split piece(s) of its outline")
            err = cad_area_sqyd(poly) / row["areaSqYd"] - 1
            if abs(err) <= c["areaTolerance"]:
                check = "ok"
            elif abs(err) <= c["areaWarnTolerance"]:
                check = "areaWarning"
            else:
                check = "areaMismatch"
            if check != "ok":
                geom_issues.append((n, round(cad_area_sqyd(poly), 2), row["areaSqYd"], round(err * 100, 1), check))
            rec["_poly"] = poly
            rec["geometryCheck"] = check
        plots.append(rec)

    known_missing = {m["plotNo"] for m in fixes.get("missingGeometry", [])}
    known_area = {m["plotNo"] for m in fixes.get("areaChecks", [])}
    for p in plots:
        if p["geometryCheck"] == "missing" and p["number"] not in known_missing:
            problems.append(f"Plot {p['id']} has no outline in CAD")
        if p["geometryCheck"] == "areaMismatch" and p["number"] not in known_area:
            problems.append(f"Plot {p['id']}: CAD outline area differs from Excel by more than "
                            f"{c['areaWarnTolerance']*100:.0f}%; check it and list it under areaChecks")

    # ----------------------------------------------------------------- site geometry
    plot_polys = [p["_poly"] for p in plots if "_poly" in p]
    cp_labels = cad.match(data.labels, c["commonPlotLabelPattern"])
    cp = []
    for lb in cp_labels:
        i = cad.smallest_face_containing(faces, lb.point)
        if i is not None and i not in labelled:
            cp.append((lb.text.split("\n")[-1], faces[i]))
    greens = [p for name, ps in data.hatches if name == c["greenHatchPattern"] for p in ps]

    road_rx = re.compile(c["roadLabelPattern"], re.IGNORECASE)
    roads = []
    for lb in data.labels:
        m = road_rx.match(" ".join(lb.text.split()))
        if m:
            roads.append({"widthM": float(m.group(1)), "x": lb.x, "y": lb.y, "rotation": round(lb.rotation, 1)})
    widest = max((r["widthM"] for r in roads), default=12.0) / m_per_unit
    boundary = unary_union(plot_polys + greens + [f for _, f in cp]).buffer(widest * 0.6).buffer(-widest * 0.6)
    if boundary.geom_type == "MultiPolygon":
        boundary = max(boundary.geoms, key=lambda g: g.area)

    # The DWG also holds other layouts (the shops). Keep only what belongs to
    # this site: within a few road widths of its boundary.
    reach = boundary.buffer(widest * c["siteReachRoadWidths"])
    greens = [g for g in greens if g.intersects(boundary)]
    roads = [r for r in roads if reach.covers(Point(r["x"], r["y"]))]

    # Frame everything that is drawn: the boundary is smoothed (buffered) and
    # an outline on the edge can poke a few centimetres past it.
    minx, miny, maxx, maxy = unary_union([boundary, *plot_polys, *greens]).bounds

    def tf(x: float, y: float) -> list[float]:
        return [round((x - minx) * m_per_unit, 2), round((y - miny) * m_per_unit, 2)]

    for p in plots:
        poly = p.pop("_poly", None)
        if poly is not None:
            lp = polylabel(poly, tolerance=0.05)
            p["geometry"] = {"polygon": ring(poly, tf), "labelPoint": tf(lp.x, lp.y)}

    # ----------------------------------------------------------------- write
    out = cfg["output"]
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta = {
        "projectId": cfg["projectId"],
        "unitType": cfg["unitType"],
        "inventoryAsOf": cfg["inventoryAsOf"],
        "generatedAt": generated_at,
        "sources": cfg["sources"],
        "units": "m",
        "metresPerCadUnit": round(m_per_unit, 5),
        "size": [round((maxx - minx) * m_per_unit, 2), round((maxy - miny) * m_per_unit, 2)],
    }
    write_report(root / out["report"], cfg, meta, log, problems, geom_issues, plots, fixes)
    if problems:
        # Keep the last good dataset; the report says what to fix.
        print("\n".join(log))
        print(f"\n{len(problems)} problems; dataset NOT written. See {out['report']}")
        for p in problems:
            print("  PROBLEM:", p)
        return 1

    write_json(root / out["plots"], {"meta": meta, "plots": plots})
    write_json(root / out["site"], {
        "meta": meta,
        "boundary": ring(boundary, tf),
        "greens": [ring(g, tf) for g in greens if g.area > 1],
        "commonPlots": [{"label": name, "polygon": ring(f, tf)} for name, f in cp],
        "roadLabels": [{"widthM": r["widthM"], "at": tf(r["x"], r["y"]), "rotation": r["rotation"]} for r in roads],
    })

    print("\n".join(log))
    print(f"\nplots: {sum(p['geometry'] is not None for p in plots)}/{len(plots)} with outline, "
          f"{len(geom_issues)} area notes, 0 problems")
    return 0


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")


def write_report(path, cfg, meta, log, problems, geom_issues, plots, fixes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    groups = ["relabel", "assign", "addLines", "missingGeometry", "areaChecks"]
    pending = [(g, r) for g in groups for r in fixes.get(g, []) if r.get("erpConfirmed") is False]
    lines = [
        f"# Ingestion report: {cfg['projectId']}",
        "",
        f"Generated {meta['generatedAt']} from `{cfg['sources']['dwg']}` and `{cfg['sources']['xlsx']}`.",
        "",
        "## Summary",
        f"- Plots in Excel: {len(plots)}",
        f"- With outline: {sum(p['geometry'] is not None for p in plots)}",
        f"- Area within {cfg['cad']['areaTolerance']*100:.0f}% of Excel: {sum(p['geometryCheck']=='ok' for p in plots)}",
        f"- Problems (build fails): {len(problems)}",
        f"- Fixes waiting for ERP confirmation: {len(pending)}",
        f"- Items to confirm with the client: {sum(1 for g in groups for r in fixes.get(g, []) if r.get('clientConfirmation'))}",
        "",
        "## Log",
        *[f"- {l}" for l in log],
        "",
        "## Problems",
        *([f"- {p}" for p in problems] or ["None."]),
        "",
        "## Area notes (CAD outline vs Excel SQ.YDS; the site always shows the Excel area)",
        "| Plot | CAD sq.yd | Excel sq.yd | Diff % | Check |",
        "|---|---|---|---|---|",
        *[f"| {n} | {a} | {e} | {d} | {k} |" for n, a, e, d, k in geom_issues],
        "",
        "## Client se confirm karna hai",
        *([f"- Plot {r['plotNo']}: {r['clientConfirmation']}. {r.get('reason', '')}"
           for g in groups for r in fixes.get(g, []) if r.get("clientConfirmation")] or ["None."]),
        "",
        "## Fixes waiting for ERP confirmation",
        *([f"- `{g}` {'plot ' + str(r['plotNo']) if 'plotNo' in r else ''}: {r.get('reason', '')}" for g, r in pending]
          or ["None."]),
        "",
    ]
    path.write_text("\n".join(lines))


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])))
