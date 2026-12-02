"""Delivery / Mode-C gate: hitl_first must never auto without prior."""
from __future__ import annotations

import sys
from pathlib import Path

# repo root (ptia/), walking up from local/evals/kf-bridge/
ROOT = Path(__file__).resolve().parents[3]
SERVICES = ROOT / "services"
if str(SERVICES) not in sys.path:
    sys.path.insert(0, str(SERVICES))

from kf_bridge.calibration import get_policy  # noqa: E402
from kf_bridge.maps_to import decide  # noqa: E402
from kf_core import db  # noqa: E402
from kf_core.config_loader import load_config  # noqa: E402
from kf_core.settings import settings  # noqa: E402


def main() -> int:
    db.init_db()
    cfg = load_config()
    pack = cfg.get("industry_pack") or "bian"
    mode = (cfg.get("bridge") or {}).get("mode") or settings.bridge_mode or "hitl_first"
    pol = get_policy(pack=pack)

    errors: list[str] = []
    if mode != pol.get("mode"):
        errors.append(f"config mode={mode} != policy mode={pol.get('mode')}")

    if mode == "hitl_first":
        fake = [
            {"iri": "http://bian.org/core#SO_PaymentExecution", "name": "Payment Execution"},
            {"iri": "http://bian.org/core#SO_Other", "name": "createPayment"},
        ]
        # High lexical score candidate must still be HITL, never auto
        d = decide("createPayment", fake, subject_type="ApiEndpoint", pack=pack)
        if d.get("action") == "auto":
            errors.append("hitl_first decide() returned auto — forbidden")
        if d.get("action") not in ("hitl", "drop"):
            errors.append(f"unexpected action {d.get('action')}")

    print("=== KF eval: hitl_first gate ===")
    print(f"industry_pack: {pack}")
    print(f"bridge.mode:   {mode}")
    print(f"weaviate:      not required")
    print(f"lane3_priority: yes")
    if errors:
        print("FAIL:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
