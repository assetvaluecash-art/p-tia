"""For every operation in yaml-vs-tia-per-endpoint.yaml: the endpoint node in TIA's code graph and every node one step from it (documentation,
errors, request, response, fields, schemas, handler), with their edges. Writes endpoint-nodes.json and endpoint-nodes-viewer.html.

    .venv312/bin/python KF-TEST/branch-compare-2026-12-11/spec-check/export_endpoint_nodes.py [repository]
"""
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import yaml

HERE = Path(__file__).parent
ROOT = HERE.parents[2]
TIA = "http://127.0.0.1:9080"
REPO = sys.argv[1] if len(sys.argv) > 1 else "KBFabricIngestion-varshaa_test1"
report = yaml.safe_load((HERE / "yaml-vs-tia-per-endpoint.yaml").read_text())
SPEC = report["spec"]


def graph(**p):
    return json.load(urllib.request.urlopen(f"{TIA}/api/v1/graph?{urllib.parse.urlencode({'repos': REPO, **p})}", timeout=300))


norm = lambda s: re.sub(r"\{[^}]*\}", "{}", s)
full = graph(level="function", limit=50000, q="/")
cands = {}
for n in full["nodes"]:
    d = n.get("data", n)
    if d.get("type") == "endpoint":
        cands.setdefault(d["label"], []).append(d)

out_eps, nodes, edges = [], {}, {}
for op in report["endpoints"]:
    label = norm(op["endpoint"])
    cs = cands.get(label, [])
    best = next((c for c in cs if c.get("spec_file") == SPEC), None) or next((c for c in cs if c.get("file") == SPEC), None) \
        or (cs[0] if cs else None)
    entry = {"endpoint": op["endpoint"], "operationId": op.get("operationId"), "summary": op.get("summary"), "yaml": op.get("yaml"),
             "report_tia_extracted": op.get("tia_extracted"), "in_code_graph": bool(best)}
    if best:
        v = graph(level="function", focus=best["id"], depth=1, limit=2000)
        nd = {x.get("data", x)["id"]: x.get("data", x) for x in v["nodes"]}
        # depth 1 around the endpoint, plus the fields of its request, response and errors
        keep = {best["id"]} | {e.get("data", e)["target"] for e in v["edges"] if e.get("data", e)["source"] == best["id"]} \
            | {e.get("data", e)["source"] for e in v["edges"] if e.get("data", e)["target"] == best["id"]}
        f = graph(level="function", focus=best["id"], depth=2, limit=4000)
        fnd = {x.get("data", x)["id"]: x.get("data", x) for x in f["nodes"]}
        fed = [e.get("data", e) for e in f["edges"]]
        keep |= {e["target"] for e in fed if e["source"] in keep and e.get("rel") == "HAS_FIELD"}
        nd.update(fnd)
        mine = [e for e in fed if e["source"] in keep and e["target"] in keep]
        for k in keep:
            nodes[k] = nd[k]
        for e in mine:
            edges[e["id"]] = e
        by = lambda t: [nd[k] for k in keep if nd[k].get("type") == t]
        entry.update({
            "node_id": best["id"], "service": best.get("service"), "code_file": best.get("file"), "code_line": best.get("line"),
            "spec_file": best.get("spec_file"), "source": "code + yaml" if best.get("spec_file") else ("yaml only" if best.get("file") == SPEC else "code only"),
            "doc": next(({k: d.get(k) for k in ("summary", "description", "tags", "operation_id", "file", "line")} for d in by("doc")), None),
            "errors": sorted([{"status": d.get("status"), "description": d.get("description"), "schema": d.get("schema")} for d in by("error")],
                             key=lambda x: x["status"] or 0),
            "request_fields": sorted(k.split("#", 1)[1] for k in keep if "#request:" in k),
            "response_fields": sorted(k.split("#", 1)[1] for k in keep if "#response:" in k),
            "schemas": sorted(d.get("label") for d in by("schema")),
            "handlers": sorted(d.get("label") for d in by("function") if any(e["source"] == d["id"] and e["target"] == best["id"] for e in mine)),
            "node_count": len(keep), "edge_count": len(mine),
        })
        ye, ge = sorted(op["yaml"].get("errors") or []), sorted(x["status"] for x in entry["errors"] if x["status"])
        entry["errors_match_yaml"] = ye == ge
    out_eps.append(entry)

out = {"repository": REPO, "spec": SPEC, "branch": report.get("branch"), "operations": len(out_eps),
       "in_code_graph": sum(e["in_code_graph"] for e in out_eps),
       "by_source": {s: sum(1 for e in out_eps if e.get("source") == s) for s in ("code + yaml", "yaml only", "code only")},
       "errors_match_yaml": sum(1 for e in out_eps if e.get("errors_match_yaml")),
       "endpoints": out_eps, "nodes": list(nodes.values()), "edges": list(edges.values())}
(HERE / "endpoint-nodes.json").write_text(json.dumps(out, indent=2, default=str))
html = (HERE / "endpoint-nodes-viewer.template.html").read_text() \
    .replace("/*CYTOSCAPE*/", (ROOT / "tia/web/vendor/cytoscape.min.js").read_text()).replace("/*DATA*/", json.dumps(out, default=str))
(HERE / "endpoint-nodes-viewer.html").write_text(html)
print(json.dumps({k: out[k] for k in ("repository", "operations", "in_code_graph", "by_source", "errors_match_yaml")}, indent=1))
for e in out_eps:
    print(("OK " if e["in_code_graph"] else "-- ") + e["endpoint"].ljust(52), e.get("source", "").ljust(12), "nodes", e.get("node_count"),
          "errors", [x["status"] for x in e.get("errors", [])], "match" if e.get("errors_match_yaml") else "")
