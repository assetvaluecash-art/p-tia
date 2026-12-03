import dataclasses, secrets, sys, threading
from pathlib import Path

ROOT = Path("/Users/aurthurj/Downloads/ptia").resolve()
sys.path.insert(0, str(ROOT))

import pgserver, uvicorn
from tia.api import create_app
from tia.analysis_service import make_handlers
from tia.db import WORKER_ROLE, Database, TenantAdmin, app_dsn_from_admin, migrate
from tia.jobs import JobQueue
from tia.repos import IngestError, RepoService
from tia.store import Store
from tia.webhooks import ScmConfig
from tia.worker import Worker

data = ROOT / "demo-data" / "dev"
data.mkdir(parents=True, exist_ok=True)
port = 8080

def secret(path: Path) -> str:
    if not path.exists():
        path.write_text(secrets.token_hex(24))
    return path.read_text().strip()

srv = pgserver.get_server(str(data / "pg"), cleanup_mode="stop")
admin = srv.get_uri()
pw = secret(data / "app-password.txt")
print("migrations applied:", migrate(admin, pw) or "none (up to date)", flush=True)
tenant = TenantAdmin(admin).ensure("dev")
db = Database(app_dsn_from_admin(admin, pw))
audit_key = secret(data / "audit.key").encode()

from fixtures.build_fixture import build
land = data / "landscape"
fx = build(str(land)) if not land.exists() else {"paths": {p.name: str(p) for p in land.iterdir() if (p / ".git").exists()}}
svc = RepoService(Store(db, tenant, audit_key), str(data / "repos"), allow_local=True)
for name, path in fx["paths"].items():
    try:
        svc.register(path=path, name=name)
    except IngestError:
        pass

wdb = Database(app_dsn_from_admin(admin, pw, role=WORKER_ROLE))
scm = ScmConfig.from_env()
if not scm.github_webhook_secret:
    scm = dataclasses.replace(scm, github_webhook_secret=secret(data / "github-webhook-secret.txt").encode())
handlers = make_handlers(wdb, allow_local=True, audit_key=audit_key, workspace=str(data / "repos"), scm=scm)
stop = threading.Event()
threading.Thread(target=Worker(JobQueue(wdb), handlers).run_forever, args=(stop,), daemon=True).start()
app = create_app(db, tenant, str(data / "repos"), allow_local=True, audit_key=audit_key, scm=scm)
print(f"TIA dev server: http://127.0.0.1:{port}  (tenant 'dev' = {tenant})", flush=True)
uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
