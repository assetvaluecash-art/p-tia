#!/usr/bin/env python3
"""Full TIA UI walkthrough against http://192.168.68.17:9080 — sections 1→end."""
from __future__ import annotations
import json, time, urllib.request, urllib.parse, urllib.error, pathlib, traceback
from datetime import datetime, timezone

API = "http://192.168.68.17:9080"
ACTOR = {"x-tia-actor": "aurthurj"}
OUT_DIR = pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/lan-walkthrough-192.168.68.17")
OUT_DIR.mkdir(parents=True, exist_ok=True)
report: dict = {"host": API, "started": datetime.now(timezone.utc).isoformat(), "sections": {}}

ZIPS = {
    # name -> list of (label, path) oldest-first so last upload is newest
    "QiBa-Frontend-React": [
        ("baseline", pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/frontend/QiBa-Frontend-React.zip")),
        ("changed", pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/frontend/QiBa-Frontend-React-changed.zip")),
    ],
    "KF-V6-fixed": [
        ("baseline", pathlib.Path("/Users/aurthurj/Downloads/ptia/archive/KFV6/Project 0/KF-V6-fixed.zip")),
        ("changed", pathlib.Path("/Users/aurthurj/Downloads/ptia/archive/KFV6/Project 0/KF-V6-fixed-changed.zip")),
    ],
    "KF-V2-3": [
        ("baseline", pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/KF-V2-3-original.zip")),
        ("changed", pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/KF-V2-3-changed.zip")),
    ],
}

def call(method, path, data=None, params=None, headers=None, timeout=600, raw=False):
    url = API + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    h = dict(ACTOR)
    if headers:
        h.update(headers)
    body = None
    if data is not None:
        if isinstance(data, (dict, list)):
            body = json.dumps(data).encode()
            h["Content-Type"] = "application/json"
        elif isinstance(data, (bytes, bytearray)):
            body = data
        else:
            body = str(data).encode()
    req = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw_b = r.read()
            if raw:
                return r.status, raw_b
            if not raw_b:
                return r.status, {}
            ctype = r.headers.get("content-type", "")
            if "json" in ctype or raw_b[:1] in (b"{", b"["):
                return r.status, json.loads(raw_b)
            return r.status, raw_b.decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            j = json.loads(b)
        except Exception:
            j = b.decode("utf-8", "replace")[:1000]
        raise RuntimeError(f"{method} {path} -> {e.code}: {j}") from None

def upload_zip(name: str, zip_path: pathlib.Path):
    print(f"  upload {name} <- {zip_path.name} ({zip_path.stat().st_size} bytes)")
    st, s = call("POST", "/api/v1/uploads", {"name": name})
    uid = s["upload_id"]
    blob = zip_path.read_bytes()
    call("PUT", f"/api/v1/uploads/{uid}/archive", blob, headers={"Content-Type": "application/zip"})
    st, c = call("POST", f"/api/v1/uploads/{uid}/commit")
    return c

def wait_repo(name: str, min_revs: int = 1, timeout_s: int = 300):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        repos = call("GET", "/api/v1/repositories")[1]
        row = next((r for r in repos if r["name"] == name), None)
        revs = call("GET", f"/api/v1/repositories/{urllib.parse.quote(name)}/revisions")[1]
        if row and row.get("scan_status") == "ok" and len(revs) >= min_revs:
            return row, revs
        print(f"    wait {name}: scan={row and row.get('scan_status')} revs={len(revs) if isinstance(revs,list) else revs}")
        time.sleep(3)
    raise TimeoutError(name)

def analyse(target, head, base=None, pr=None):
    body = {"target": target, "head": head}
    if base is not None:
        body["base"] = base
    if pr is not None:
        body["pr"] = pr
    st, j = call("POST", "/api/v1/impact-analyses", body, params={"async": "true"})
    jid = j["job_id"]
    print(f"  analyse {target} head={head} base={base} job={jid}")
    for i in range(240):
        st, d = call("GET", f"/api/v1/jobs/{jid}")
        status = d.get("status")
        if status in ("succeeded", "failed", "cancelled"):
            aid = (d.get("result") or {}).get("analysis_id")
            out = {"job": d, "enqueue": j, "analysis_id": aid}
            if aid and status == "succeeded":
                out["report"] = call("GET", f"/api/v1/impact-analyses/{aid}")[1]
                try:
                    out["comment"] = call("GET", f"/api/v1/impact-analyses/{aid}/comment", raw=True)[1].decode("utf-8", "replace")
                except Exception as e:
                    out["comment_err"] = str(e)
                for extra in ("tester-pack", "findings", "unknowns", "test-pyramid"):
                    try:
                        out[extra] = call("GET", f"/api/v1/impact-analyses/{aid}/{extra}")[1]
                    except Exception as e:
                        out[f"{extra}_err"] = str(e)
            return out
        if i % 5 == 0:
            print(f"    [{i}] {status}")
        time.sleep(5)
    raise TimeoutError(jid)

def safe(label, fn):
    try:
        return {"ok": True, "data": fn()}
    except Exception as e:
        print(f"  ! {label}: {e}")
        return {"ok": False, "error": str(e)}

# ---------- 1. Ingest ----------
print("\n=== 1. Ingest repositories ===")
sec1 = {"existing_before": call("GET", "/api/v1/repositories")[1], "uploads": {}, "syncs": {}}
for name, pairs in ZIPS.items():
    for label, path in pairs:
        if not path.exists():
            print(f"  SKIP missing {path}")
            continue
        c = upload_zip(name, path)
        sec1["uploads"].setdefault(name, []).append({"label": label, "commit": c.get("last_commit"), "scan": c.get("scan_status"), "unchanged": c.get("unchanged")})
    try:
        row, revs = wait_repo(name, min_revs=min(2, len([p for p in pairs if p[1].exists()])))
        sec1["uploads"][name + "_revisions"] = revs
    except Exception as e:
        sec1["uploads"][name + "_error"] = str(e)

# sync ADO remote already present
sec1["syncs"]["QiBa-Frontend-React-ADO"] = safe("sync ADO", lambda: call("POST", "/api/v1/repositories/QiBa-Frontend-React-ADO/sync", {})[1])
sec1["existing_after"] = call("GET", "/api/v1/repositories")[1]
report["sections"]["1_ingest"] = sec1
print("  repos now:", [r["name"] for r in sec1["existing_after"]])

# ---------- 2. Code graph + Ask the graph ----------
print("\n=== 2. Code graph / Ask the graph ===")
sec2 = {
    "stats": safe("stats", lambda: call("GET", "/api/v1/graph/stats")[1]),
    "shared": safe("shared", lambda: call("GET", "/api/v1/graph/shared-components", params={"limit": "15"})[1]),
    "ask": {},
}
asks = [
    ("KF-V6-fixed", "consumers", "CustomerRepository.get_by_customer_id"),
    ("KF-V6-fixed", "dependencies", "GET /security/report/v2"),
    ("KF-V6-fixed", "dependencies", "GET /security/report"),
    ("KF-V6-fixed", "tests", "IndustryConfigLoader.load"),
    ("KF-V6-fixed", "covers", "test_get_by_customer_id_returns_context"),
    ("KF-V2-3", "dependencies", "POST /jobs"),
    ("KF-V2-3", "consumers", "get_job_client"),
    ("QiBa-Frontend-React", "dependencies", "getUsers"),
    ("QiBa-Frontend-React-ADO", "dependencies", "App"),
    ("KBFabricIngestion", "dependencies", "GET /security/report"),
    ("KBFabricIngestion", "consumers", "EmbeddingsClient.encode"),
]
for repo, q, comp in asks:
    key = f"{repo}|{q}|{comp}"
    sec2["ask"][key] = safe(key, lambda repo=repo, q=q, comp=comp: call(
        "GET", "/api/v1/graph/query",
        params={"question": q, "component": comp, "repository": repo, "limit": "20"},
    )[1])
report["sections"]["2_graph"] = sec2

# ---------- Pull requests ----------
print("\n=== Pull requests ===")
sec_pr = {
    "all": safe("prs", lambda: call("GET", "/api/v1/pull-requests")[1]),
    "open": safe("open", lambda: call("GET", "/api/v1/pull-requests", params={"state": "open"})[1]),
}
for name in [r["name"] for r in sec1["existing_after"]]:
    sec_pr[name] = safe(f"pr:{name}", lambda name=name: call("GET", "/api/v1/pull-requests", params={"repository": name})[1])
report["sections"]["pull_requests"] = sec_pr

# ---------- 3+4 Analyse a change + reports ----------
print("\n=== 3/4. Analyse a change ===")
sec34 = {"analyses": {}}
# Upload pairs
for name in ["QiBa-Frontend-React", "KF-V6-fixed", "KF-V2-3"]:
    revs = call("GET", f"/api/v1/repositories/{urllib.parse.quote(name)}/revisions")[1]
    if len(revs) >= 2:
        sec34["analyses"][name] = safe(f"analyse:{name}", lambda name=name: analyse(name, "main", "main~1"))
    else:
        sec34["analyses"][name] = {"ok": False, "error": f"only {len(revs)} revision(s)"}
# ADO branch vs main
sec34["analyses"]["QiBa-Frontend-React-ADO"] = safe(
    "analyse:ADO", lambda: analyse("QiBa-Frontend-React-ADO", "hotfix/urlChange", "main")
)
report["sections"]["3_4_analyse"] = sec34

# ---------- 5. Tester views ----------
print("\n=== 5. Tester views ===")
sec5 = {}
sec5["shared_components"] = safe("shared", lambda: call("GET", "/api/v1/graph/shared-components", params={"limit": "20"})[1])
sec5["coverage"] = safe("coverage", lambda: call("GET", "/api/v1/coverage")[1])
sec5["automation_api"] = safe("api-inv", lambda: call("GET", "/api/v1/automation/api")[1])
sec5["automation_ui"] = safe("ui-inv", lambda: call("GET", "/api/v1/automation/ui")[1])
sec5["flows"] = safe("flows", lambda: call("GET", "/api/v1/graph/flows", params={"entry_point": "GET /security/report", "repository": "KF-V6-fixed"})[1])
sec5["check_test_case"] = safe("testcase", lambda: call("POST", "/api/v1/coverage/test-case", {
    "title": "Security report returns findings",
    "entry_point": "GET /security/report",
    "steps": "Call GET /security/report",
    "expected": "200 with report payload",
})[1])
# attach tester packs already fetched under analyses
report["sections"]["5_tester"] = sec5

# ---------- 5a Releases / envs / incidents ----------
print("\n=== 5a. Releases / environments / incidents ===")
sec5a = {
    "releases": safe("releases", lambda: call("GET", "/api/v1/releases")[1]),
    "environments": safe("envs", lambda: call("GET", "/api/v1/environments")[1]),
    "incidents": safe("incidents", lambda: call("GET", "/api/v1/evidence", params={"kind": "incident", "limit": "50"})[1]),
}
# create a release snapshot of current heads
revs = {r["name"]: r["last_commit"] for r in call("GET", "/api/v1/repositories")[1] if r.get("last_commit")}
rel_name = "walkthrough-" + datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
sec5a["create_release"] = safe("create_release", lambda: call("POST", "/api/v1/releases", {"name": rel_name, "revisions": revs})[1])
report["sections"]["5a_releases"] = sec5a

# ---------- 5b Insights ----------
print("\n=== 5b. Insights ===")
sec5b = {}
for path in ["/api/v1/insights/trends", "/api/v1/insights", "/api/v1/insights/rules", "/api/v1/analytics/trends"]:
    sec5b[path] = safe(path, lambda path=path: call("GET", path)[1])
report["sections"]["5b_insights"] = sec5b

# ---------- 5c Knowledge Fabric ----------
print("\n=== 5c. Knowledge Fabric ===")
sec5c = {
    "status": safe("kf/status", lambda: call("GET", "/api/v1/kf/status")[1]),
    "links": safe("kf/links", lambda: call("GET", "/api/v1/kf/links", params={"limit": "100"})[1]),
    "gaps": safe("kf/gaps", lambda: call("GET", "/api/v1/kf/gaps")[1]),
    "ontology": safe("ontology", lambda: call("GET", "/api/v1/graph/ontology", params={"format": "json"})[1]),
}
report["sections"]["5c_kf"] = sec5c

# ---------- 6 Configuration ----------
print("\n=== 6. Configuration ===")
sec6 = {
    "runtime_config": safe("config", lambda: call("GET", "/api/v1/config")[1]),
    "tenant_config": safe("tenant/config", lambda: call("GET", "/api/v1/tenant/config")[1]),
    "tenant_versions": safe("tenant/versions", lambda: call("GET", "/api/v1/tenant/config/versions")[1]),
}
report["sections"]["6_config"] = sec6

# ---------- 7 Administration (read-only) ----------
print("\n=== 7. Administration (read) ===")
sec7 = {}
for path in ["/api/v1/admin/users", "/api/v1/admin/tokens", "/api/v1/admin/repo-access", "/api/v1/admin/idps", "/api/v1/scans"]:
    sec7[path] = safe(path, lambda path=path: call("GET", path)[1])
report["sections"]["7_admin"] = sec7

report["finished"] = datetime.now(timezone.utc).isoformat()
(OUT_DIR / "raw.json").write_text(json.dumps(report, indent=2, default=str))

# Human markdown
lines = [f"# TIA full walkthrough — `{API}`", "", f"Started: {report['started']}", f"Finished: {report['finished']}", ""]

def brief_ask(d):
    if not d.get("ok"):
        return f"ERROR: {d.get('error')}"
    x = d["data"]
    s = x.get("summary") or {}
    return f"status={x.get('status')} summary={s}"

lines += ["## 1. Ingest repositories", ""]
for r in sec1["existing_after"]:
    lines.append(f"- **{r['name']}** ({r.get('kind')}) scan={r.get('scan_status')} commit=`{(r.get('last_commit') or '')[:12]}`")
lines += ["", "Uploads performed:"]
for k, v in sec1["uploads"].items():
    lines.append(f"- `{k}`: `{json.dumps(v, default=str)[:300]}`")

lines += ["", "## 2. Code graph / Ask the graph", ""]
st = sec2["stats"]
lines.append(f"- graph/stats: {'ok' if st.get('ok') else st.get('error')}")
if st.get("ok"):
    for row in st["data"][:20]:
        lines.append(f"  - {row.get('repo')}: functions={row.get('functions')} endpoints={row.get('endpoints')} tests={row.get('tests')}")
lines += ["", "Ask the graph:"]
for k, v in sec2["ask"].items():
    lines.append(f"- `{k}` → {brief_ask(v)}")

lines += ["", "## Pull requests", ""]
pr = sec_pr.get("all", {})
if pr.get("ok"):
    lines.append(f"- total={pr['data'].get('total')} (empty is expected for uploads / no PR sync)")
else:
    lines.append(f"- error: {pr.get('error')}")

lines += ["", "## 3–4. Analyse a change + reports", ""]
for name, wrap in sec34["analyses"].items():
    lines.append(f"### {name}")
    if not wrap.get("ok"):
        lines.append(f"- ERROR: {wrap.get('error')}")
        continue
    d = wrap["data"]
    rep = d.get("report") or {}
    sm = rep.get("summary") or {}
    ch = rep.get("change") or {}
    lines += [
        f"- **analysis_id:** `{d.get('analysis_id')}`",
        f"- **status:** {rep.get('status')}",
        f"- **change_type:** {ch.get('change_type')}",
        f"- **base → head:** `{(ch.get('base_revision') or '')[:12]}` → `{(ch.get('proposed_revision') or '')[:12]}`",
        f"- **findings:** {sm}",
        "",
        "Comment excerpt:",
        "```",
        (d.get("comment") or "")[:1500],
        "```",
        "",
    ]

lines += ["## 5. Tester views", ""]
for k, v in sec5.items():
    if not v.get("ok"):
        lines.append(f"- **{k}:** ERROR {v.get('error')}")
    else:
        data = v["data"]
        if isinstance(data, dict):
            lines.append(f"- **{k}:** keys={list(data)[:15]}")
        elif isinstance(data, list):
            lines.append(f"- **{k}:** list len={len(data)}")
        else:
            lines.append(f"- **{k}:** {type(data).__name__}")

lines += ["", "## 5a. Releases / environments / incidents", ""]
for k, v in sec5a.items():
    lines.append(f"- **{k}:** {'ok' if v.get('ok') else v.get('error')}" + (f" → {json.dumps(v.get('data'), default=str)[:200]}" if v.get('ok') else ""))

lines += ["", "## 5b. Insights", ""]
for k, v in sec5b.items():
    lines.append(f"- `{k}`: {'ok ' + str(list(v['data'])[:10] if isinstance(v.get('data'), dict) else type(v.get('data')).__name__) if v.get('ok') else 'ERROR '+str(v.get('error'))}")

lines += ["", "## 5c. Knowledge Fabric", ""]
for k, v in sec5c.items():
    if v.get("ok"):
        d = v["data"]
        if k == "status":
            lines.append(f"- status: state={d.get('state')} enabled={d.get('enabled')} neo4j={d.get('neo4j_configured')}")
        else:
            lines.append(f"- **{k}:** ok keys={list(d)[:12] if isinstance(d, dict) else type(d).__name__}")
    else:
        lines.append(f"- **{k}:** ERROR {v.get('error')}")

lines += ["", "## 6. Configuration", ""]
for k, v in sec6.items():
    lines.append(f"- **{k}:** {'ok' if v.get('ok') else v.get('error')}")
    if v.get("ok") and k == "runtime_config":
        lines.append(f"  `{json.dumps(v['data'], default=str)[:400]}`")

lines += ["", "## 7. Administration", ""]
for k, v in sec7.items():
    lines.append(f"- `{k}`: {'ok' if v.get('ok') else 'ERROR '+str(v.get('error'))}")

md_path = OUT_DIR / "WALKTHROUGH.md"
md_path.write_text("\n".join(lines))
print("\nWROTE", md_path)
print("WROTE", OUT_DIR / "raw.json")
