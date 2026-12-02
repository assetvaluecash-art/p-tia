"""Delivery report — GraphDB, no Weaviate, HITL-first, L3/L2 fixtures."""
from __future__ import annotations

import json
import sys
from pathlib import Path

# repo root (ptia/), walking up from local/evals/kf-bridge/
ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "services"))

from kf_bridge.calibration import get_policy, set_policy  # noqa: E402
from kf_bridge.maps_to import decide  # noqa: E402
from kf_core import db  # noqa: E402
from kf_core.graphdb import GraphDbClient  # noqa: E402
from kf_core.settings import settings  # noqa: E402
from kf_ingest.lane2_plugin import parse_lane2  # noqa: E402
from kf_ingest.lane3_plugin import parse_lane3  # noqa: E402


def main() -> int:
    settings.ensure_dirs()
    db.init_db()
    set_policy(mode="hitl_first", pack="bian")
    g = GraphDbClient()
    d = decide(
        "createPayment",
        [{"iri": "http://x", "name": "createPayment"}],
        subject_type="ApiEndpoint",
    )
    report = {
        "folder": str(ROOT),
        "standalone": True,
        "graphdb": g.ping(),
        "weaviate_required": False,
        "bridge_mode": get_policy()["mode"],
        "hitl_first_blocks_auto": d["action"] != "auto",
        "lane3_openapi_entities": len(
            parse_lane3(str(ROOT / "tests/fixtures/lane3/payments.openapi.json"))["entities"]
        ),
        "lane3_catalog_entities": len(
            parse_lane3(
                str(ROOT / "tests/fixtures/lane3/api_catalog.json"),
                source_hint="api_catalog",
            )["entities"]
        ),
        "lane2_jira_entities": len(
            parse_lane2(str(ROOT / "tests/fixtures/lane2/jira_payment_issues.json"))["entities"]
        ),
        "checkpoints_module": (ROOT / "services/kf_ingest/checkpoints.py").is_file(),
        "mockup": (ROOT / "apps/mockup/index.html").is_file(),
    }
    report["ok"] = all(
        [
            report["graphdb"],
            report["hitl_first_blocks_auto"],
            report["lane3_openapi_entities"] > 0,
            report["checkpoints_module"],
            report["bridge_mode"] == "hitl_first",
        ]
    )
    print(json.dumps(report, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
