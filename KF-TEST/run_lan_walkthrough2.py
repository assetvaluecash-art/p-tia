#!/usr/bin/env python3
import json, time, urllib.request, urllib.parse, urllib.error, pathlib
from datetime import datetime, timezone

API = "http://192.168.68.17:9080"
ACTOR = {"x-tia-actor": "aurthurj"}
OUT_DIR = pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/lan-walkthrough-192.168.68.17")
OUT_DIR.mkdir(parents=True, exist_ok=True)
report = {"host": API, "started": datetime.now(timezone.utc).isoformat(), "sections": {}}

def call(method, path, data=None, params=None, headers=None, timeout=600, raw=False, retries=8):
    url = API + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    last = None
    for attempt in range(retries):
        try:
            h = dict(ACTOR)
            if headers:
                h.update(headers)
            body = None
            if data is not None:
                if isinstance(data, (dict, list)):
                    body = json.dumps(data).encode(); h["Content-Type"] = "application/json"
                elif isinstance(data, (bytes, bytearray)):
                    body = data
                else:
                    body = str(data).encode()
            req = urllib.request.Request(url, data=body, headers=h, method=method)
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
        except Exception as e:
            last = e
            wait = min(2 ** attempt, 30)
            print(f"  retry {method} {path} after {type(e).__name__}: {e} (sleep {wait}s)")
            # wait for health
            for _ in range(wait):
                try:
                    urllib.request.urlopen(urllib.request.Request(API + "/healthz", headers=ACTOR), timeout=5).read()
                    break
                except Exception:
                    time.sleep(1)
            else:
                time.sleep(wait)
    raise RuntimeError(f"{method} {path} failed after retries: {last}")

def safe(label, fn):
    try:
        return {"ok": True, "data": fn()}
    except Exception as e:
        print(f"  ! {label}: {e}")
        return {"ok": False, "error": str(e)}

def upload_zip(name, zip_path):
    print(f"  upload {name} <- {zip_path.name}")
    st, s = call("POST", "/api/v1/uploads", {"name": name})
    uid = s["upload_id"]
    call("PUT", f"/api/v1/uploads/{uid}/archive", zip_path.read_bytes(), headers={"Content-Type": "application/zip"})
    return call("POST", f"/api/v1/uploads/{uid}/commit")[1]

def revs_of(name):
    return call("GET", f"/api/v1/repositories/{urllib.parse.quote(name)}/revisions")[1]

def analyse(target, head, base=None):
    body = {"target": target, "head": head}
    if base is not None:
        body["base"] = base
    st, j = call("POST", "/api/v1/impact-analyses", body, params={"async": "true"})
    jid = j["job_id"]
    print(f"  analyse {target} {head} vs {base} job={jid}")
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

print("waiting for API...")
call("GET", "/healthz")
print("health ok")

# --- 1 ensure repos ---
print("\n=== 1. Ingest ===")
sec1 = {"repos": call("GET", "/api/v1/repositories")[1], "actions": []}
# ensure KF-V2-3 has 2 revisions
r = revs_of("KF-V2-3")
if len(r) < 2:
    z = pathlib.Path("/Users/aurthurj/Downloads/ptia/KF-TEST/KF-V2-3-walkthrough-changed.zip")
    c = upload_zip("KF-V2-3", z)
    sec1["actions"].append({"upload": "KF-V2-3", "commit": c.get("last_commit"), "unchanged": c.get("unchanged")})
    for i in range(60):
        r = revs_of("KF-V2-3")
        if len(r) >= 2:
            break
        time.sleep(2)
sec1["KF-V2-3_revs"] = revs_of("KF-V2-3")
sec1["sync_ADO"] = safe("sync", lambda: call("POST", "/api/v1/repositories/QiBa-Frontend-React-ADO/sync", {})[1])
sec1["repos_after"] = call("GET", "/api/v1/repositories")[1]
for name in [x["name"] for x in sec1["repos_after"]]:
    sec1[f"revs_{name}"] = revs_of(name)
report["sections"]["1_ingest"] = sec1
print("repos:", [(r["name"], r.get("scan_status"), len(sec1[f"revs_{r['name']}"])) for r in sec1["repos_after"]])

# --- 2 graph ---
print("\n=== 2. Graph / Ask ===")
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
    ("KF-V2-3", "dependencies", "GET /security/report/v2"),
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

# --- PRs ---
print("\n=== Pull requests ===")
sec_pr = {"all": safe("prs", lambda: call("GET", "/api/v1/pull-requests")[1])}
report["sections"]["pull_requests"] = sec_pr

# --- 3/4 analyse ---
print("\n=== 3/4 Analyse ===")
sec34 = {"analyses": {}}
for name in ["QiBa-Frontend-React", "KF-V6-fixed", "KF-V2-3"]:
    if len(revs_of(name)) >= 2:
        sec34["analyses"][name] = safe(f"a:{name}", lambda name=name: analyse(name, "main", "main~1"))
    else:
        sec34["analyses"][name] = {"ok": False, "error": "need 2 revisions"}
# ADO: prefer branch compare
sec34["analyses"]["QiBa-Frontend-React-ADO"] = safe(
    "a:ADO", lambda: analyse("QiBa-Frontend-React-ADO", "hotfix/urlChange", "main")
)
report["sections"]["3_4_analyse"] = sec34

# --- 5 tester ---
print("\n=== 5 Tester views ===")
sec5 = {
    "shared_components": safe("shared", lambda: call("GET", "/api/v1/graph/shared-components", params={"limit": "20"})[1]),
    "coverage": safe("coverage", lambda: call("GET", "/api/v1/coverage")[1]),
    "automation_api": safe("api", lambda: call("GET", "/api/v1/automation/api")[1]),
    "automation_ui": safe("ui", lambda: call("GET", "/api/v1/automation/ui")[1]),
    "flows": safe("flows", lambda: call("GET", "/api/v1/graph/flows", params={"entry_point": "GET /security/report", "repository": "KF-V6-fixed"})[1]),
    "check_test_case": safe("tc", lambda: call("POST", "/api/v1/coverage/test-case", {
        "title": "Security report returns findings",
        "entry_point": "GET /security/report",
        "steps": "Call GET /security/report",
        "expected": "200 with report payload",
    })[1]),
}
report["sections"]["5_tester"] = sec5

# --- 5a ---
print("\n=== 5a Releases ===")
revs_map = {r["name"]: r["last_commit"] for r in call("GET", "/api/v1/repositories")[1] if r.get("last_commit")}
rel_name = "walkthrough-" + datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
sec5a = {
    "releases_before": safe("releases", lambda: call("GET", "/api/v1/releases")[1]),
    "environments": safe("envs", lambda: call("GET", "/api/v1/environments")[1]),
    "incidents": safe("incidents", lambda: call("GET", "/api/v1/evidence", params={"kind": "incident", "limit": "50"})[1]),
    "create_release": safe("create", lambda: call("POST", "/api/v1/releases", {"name": rel_name, "revisions": revs_map})[1]),
}
# compare if >=2 releases
rels = (sec5a["releases_before"].get("data") or {}).get("releases") or []
if len(rels) >= 1 and sec5a["create_release"].get("ok"):
    base = rels[0]["name"]
    sec5a["compare"] = safe("compare", lambda: call("GET", "/api/v1/releases/compare", params={"base": base, "head": rel_name})[1])
report["sections"]["5a_releases"] = sec5a

# --- 5b insights ---
print("\n=== 5b Insights ===")
sec5b = {
    "/api/v1/trends": safe("trends", lambda: call("GET", "/api/v1/trends", params={"group": "severity", "period": "30d"})[1]),
}
# rule precision button - find endpoint
for path, params in [
    ("/api/v1/calibration", None),
    ("/api/v1/trends", {"group": "rule", "period": "30d"}),
    ("/api/v1/insights/precision", None),
]:
    sec5b[path + (json.dumps(params) if params else "")] = safe(path, lambda path=path, params=params: call("GET", path, params=params)[1])
report["sections"]["5b_insights"] = sec5b

# --- 5c KF ---
print("\n=== 5c KF ===")
sec5c = {
    "status": safe("status", lambda: call("GET", "/api/v1/kf/status")[1]),
    "links": safe("links", lambda: call("GET", "/api/v1/kf/links", params={"limit": "100"})[1]),
    "gaps": safe("gaps", lambda: call("GET", "/api/v1/kf/gaps")[1]),
    "ontology": safe("ontology", lambda: call("GET", "/api/v1/graph/ontology", params={"format": "json"})[1]),
}
report["sections"]["5c_kf"] = sec5c

# --- 6 config ---
print("\n=== 6 Config ===")
sec6 = {
    "runtime": safe("config", lambda: call("GET", "/api/v1/config")[1]),
    "tenant": safe("tenant", lambda: call("GET", "/api/v1/tenant/config")[1]),
    "versions": safe("versions", lambda: call("GET", "/api/v1/tenant/config/versions")[1]),
}
report["sections"]["6_config"] = sec6

# --- 7 admin ---
print("\n=== 7 Admin ===")
sec7 = {}
for path in ["/api/v1/admin/users", "/api/v1/admin/tokens", "/api/v1/admin/repo-access", "/api/v1/admin/idps", "/api/v1/scans"]:
    sec7[path] = safe(path, lambda path=path: call("GET", path)[1])
report["sections"]["7_admin"] = sec7

report["finished"] = datetime.now(timezone.utc).isoformat()
(OUT_DIR / "raw.json").write_text(json.dumps(report, indent=2, default=str))

# markdown
lines = [f"# TIA full walkthrough — `{API}`", "", f"Started: {report['started']}", f"Finished: {report['finished']}", ""]
lines += ["## 1. Ingest repositories", ""]
for r in sec1["repos_after"]:
    n = r["name"]
    lines.append(f"- **{n}** ({r.get('kind')}) scan={r.get('scan_status')} revs={len(sec1.get(f'revs_{n}', []))} commit=`{(r.get('last_commit') or '')[:12]}`")

lines += ["", "## 2. Code graph / Ask the graph", ""]
st = sec2["stats"]
if st.get("ok"):
    for row in st["data"]:
        lines.append(f"- {row.get('repo')}: functions={row.get('functions')} endpoints={row.get('endpoints')} tests={row.get('tests')} files_failed={row.get('files_failed')}")
lines += ["", "Ask samples:"]
for k, v in sec2["ask"].items():
    if v.get("ok"):
        x = v["data"]
        lines.append(f"- `{k}` → status={x.get('status')} summary={x.get('summary')}")
    else:
        lines.append(f"- `{k}` → ERROR {v.get('error')}")

pr = sec_pr["all"]
lines += ["", "## Pull requests", f"- total={(pr.get('data') or {}).get('total') if pr.get('ok') else 'ERROR '+str(pr.get('error'))}", ""]

lines += ["## 3–4. Analyse a change + reports", ""]
for name, wrap in sec34["analyses"].items():
    lines.append(f"### {name}")
    if not wrap.get("ok"):
        lines.append(f"- ERROR: {wrap.get('error')}"); continue
    d = wrap["data"]; rep = d.get("report") or {}; sm = rep.get("summary") or {}; ch = rep.get("change") or {}
    lines += [f"- **analysis_id:** `{d.get('analysis_id')}`", f"- **status:** {rep.get('status')}", f"- **change_type:** {ch.get('change_type')}",
              f"- **base → head:** `{(ch.get('base_revision') or '')[:12]}` → `{(ch.get('proposed_revision') or '')[:12]}`",
              f"- **findings:** {sm}", "", "```", (d.get("comment") or "")[:1400], "```", ""]

lines += ["## 5. Tester views", ""]
for k, v in sec5.items():
    lines.append(f"- **{k}:** {'ok keys='+str(list(v['data'])[:12]) if v.get('ok') and isinstance(v.get('data'), dict) else ('ok' if v.get('ok') else 'ERROR '+str(v.get('error')))}")

lines += ["", "## 5a. Releases / environments / incidents", ""]
for k, v in sec5a.items():
    lines.append(f"- **{k}:** {'ok' if v.get('ok') else v.get('error')}")

lines += ["", "## 5b. Insights", ""]
for k, v in sec5b.items():
    lines.append(f"- `{k}`: {'ok' if v.get('ok') else 'ERROR '+str(v.get('error'))}")

lines += ["", "## 5c. Knowledge Fabric", ""]
st = sec5c["status"]
if st.get("ok"):
    d = st["data"]; lines.append(f"- state={d.get('state')} enabled={d.get('enabled')} neo4j={d.get('neo4j_configured')}")
for k in ("links", "gaps", "ontology"):
    v = sec5c[k]; lines.append(f"- **{k}:** {'ok' if v.get('ok') else v.get('error')}")

lines += ["", "## 6. Configuration", ""]
for k, v in sec6.items():
    lines.append(f"- **{k}:** {'ok' if v.get('ok') else v.get('error')}")
    if v.get("ok") and k == "runtime":
        lines.append(f"  `{json.dumps(v['data'], default=str)[:400]}`")

lines += ["", "## 7. Administration", ""]
for k, v in sec7.items():
    lines.append(f"- `{k}`: {'ok' if v.get('ok') else 'ERROR '+str(v.get('error'))}")

(OUT_DIR / "WALKTHROUGH.md").write_text("\n".join(lines))
print("\nWROTE", OUT_DIR / "WALKTHROUGH.md")
print("WROTE", OUT_DIR / "raw.json")
