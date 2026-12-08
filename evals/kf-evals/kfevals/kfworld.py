"""Build the eval world inside a real KF installation (run with KF's own ingestion Python).

    <kf-ingest-python> -m kfevals.kfworld --pack banking --kf-root <KFabric-Ingestion-V2> \
        --env-file config/kf25.env --world-dir runs/world/kf25

Steps, all through KF's own code:
1. Fabric Foundry bootstrap (industries, ontologies, schemas) on PostgreSQL.
2. Onboard each pack customer (CustomerRepository + KnowledgeContextualizationService).
3. Run KF ``IngestionService.run_ingestion`` per customer, with exactly one substitution:
   the lane-2 model call is the oracle (``kfevals.oracle``). The Ollama pre-flight check is
   bypassed because no model server is used.
4. Export what the scorers need: every block KF built (raw text, lane, extraction), every
   oracle call, and KF's own ingestion summary.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import traceback
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent.parent


def _jsonable(value: Any) -> Any:
    try:
        json.dumps(value)
        return value
    except TypeError:
        if isinstance(value, dict):
            return {str(k): _jsonable(v) for k, v in value.items()}
        if isinstance(value, (list, tuple, set)):
            return [_jsonable(v) for v in value]
        return str(value)


def customer_id_for(pack_name: str, key: str) -> str:
    return f"kfeval-{pack_name}-{key}"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pack", required=True)
    ap.add_argument("--kf-root", required=True, help="KF ingestion project root (has kbfabric_ingest/)")
    ap.add_argument("--env-file", required=True)
    ap.add_argument("--world-dir", required=True)
    ap.add_argument("--layer-b", default="layer_b_kf25.yaml")
    ap.add_argument("--customers", default="", help="comma list; default all pack customers")
    ap.add_argument("--reset", action="store_true",
                    help="clear the pack domain first with KF's own IngestionService.clear_domain")
    ap.add_argument("--strict-contract", action="store_true",
                    help="oracle omits the optional singular 'category' field in pass 1")
    ap.add_argument("--passes", default="pass1:review_ambiguous,pass2:auto_write,pass3:auto_write",
                    help="comma list name:hitl_mode. KF 2.5 needs three: approval, embedding backfill, relationships")
    args = ap.parse_args(argv)

    kf_root = Path(args.kf_root).resolve()
    world = Path(args.world_dir).resolve() / args.pack
    world.mkdir(parents=True, exist_ok=True)
    os.environ["KBF_ENV_FILE"] = str(Path(args.env_file).resolve())
    sys.path.insert(0, str(kf_root))
    sys.path.insert(0, str(HERE))

    from kfevals.gold import load_pack
    from kfevals.oracle import OracleModel
    from kfevals.render import render_pack

    pack = load_pack(args.pack, layer_b_file=args.layer_b, kf_ingestion_root=kf_root)
    corpus_dir = world / "corpus"
    rendered = render_pack(pack, corpus_dir)

    # KF writes logs/, artifacts/ and reports/ relative to the working directory.
    workdir = world / "kf_workdir"
    workdir.mkdir(exist_ok=True)
    os.chdir(workdir)

    from kbfabric_ingest.fabric_foundry.bootstrap.service import FabricFoundryBootstrap
    from kbfabric_ingest.fabric_foundry.customer.repository import CustomerRepository
    from kbfabric_ingest.fabric_foundry.knowledge_contextualization.repository import CustomerOntologyRepository
    from kbfabric_ingest.fabric_foundry.knowledge_contextualization.service import KnowledgeContextualizationService
    import kbfabric_ingest.ingest.ingestion_service as svc_mod
    from kbfabric_ingest.ingest.ie_client import IEClient

    workarounds: list[str] = []
    FabricFoundryBootstrap().run()
    # KF 2.5 defect: no startup path creates the customer_ontology table, so onboarding a
    # customer on a fresh database fails. Use KF's own schema class and record it.
    from kbfabric_ingest.fabric_foundry.knowledge_contextualization.schema import CustomerOntologySchema
    CustomerOntologySchema().ensure()
    workarounds.append("CustomerOntologySchema().ensure() called after FabricFoundryBootstrap: "
                       "KF 2.5 never creates the customer_ontology table (onboarding fails on a fresh database)")
    workarounds.append("check_ollama_health bypassed: the lane-2 model call is the oracle, no model server is used")
    repo = CustomerRepository()
    onto_repo = CustomerOntologyRepository()
    selected = [c for c in pack.customers if not args.customers or c["key"] in args.customers.split(",")]
    customer_ids: dict[str, str] = {}
    for c in selected:
        cid = customer_id_for(pack.name, c["key"])
        if repo.get_by_customer_id(customer_id=cid) is None:
            repo.create_customer(customer_name=c["name"], industry_id=pack.industry, customer_id=cid,
                                 created_by="kf-evals")
        kcs = KnowledgeContextualizationService(customer_repository=repo)
        if onto_repo.get_active(cid) is None:
            kcs.initialize_customer_ontology(customer_id=cid, created_by="kf-evals",
                                             change_reason="KF-Evals world build")
        # Customer contextualization: KF ingests a product line only after the customer marks
        # it applicable (the normal onboarding step, done here through KF's own service).
        from kbfabric_ingest.fabric_foundry.knowledge_contextualization.contract import (
            CustomerOntologyContextualizationRequest, SetApplicabilityChange, SpineTargetRef)
        from kbfabric_ingest.fabric_foundry.knowledge_contextualization.identity import (
            canonical_domain_id, canonical_product_line_id)
        active = onto_repo.get_active(cid)
        request = CustomerOntologyContextualizationRequest(
            customer_id=cid, domain_id=pack.domain,
            base_customer_ontology_version=active.customer_ontology_version,
            request_id=f"kfevals-{cid}-applicability",
            changes=[
                SetApplicabilityChange(operation="SET_APPLICABILITY", applicable=True,
                                       target=SpineTargetRef(type="DOMAIN",
                                                             canonical_id=canonical_domain_id(pack.domain))),
                SetApplicabilityChange(operation="SET_APPLICABILITY", applicable=True,
                                       target=SpineTargetRef(type="PRODUCT_LINE",
                                                             canonical_id=canonical_product_line_id(
                                                                 pack.domain, pack.product_line))),
            ],
            change_reason="KF-Evals world build: mark the pack product line applicable",
        )
        kcs.contextualize_customer_ontology(request, actor_id="kf-evals")
        customer_ids[c["key"]] = cid

    # No model server is used: the oracle answers every lane-2 call.
    svc_mod.check_ollama_health = lambda config: True

    class OracleIEClient(IEClient):
        """KF's IEClient with only the lane-2 model call replaced (plus recording)."""

        def __init__(self, pii_service: Any, llm_client: Any, customer: str) -> None:
            super().__init__(pii_service, llm_client)
            self._kfe_customer = customer
            self._kfe_raw: dict[str, str] = {}
            self._kfe_records: list[dict[str, Any]] = []
            self._kfe_oracle: OracleModel | None = None

        def _get_pipeline_deps(self) -> Any:
            deps = super()._get_pipeline_deps()
            if self._kfe_oracle is None:
                self._kfe_oracle = OracleModel(pack, self._kfe_customer, deps.prompt_provider, self._kfe_raw.get,
                                               include_singular_category=not args.strict_contract)
            deps.llm_callable = self._kfe_oracle
            return deps

        def enrich_blocks(self, blocks, progress_cb=None, domain="default", skip_text_ie=False):  # noqa: ANN001
            for b in blocks or []:
                self._kfe_raw[b.block_id] = b.text or ""
            enriched = super().enrich_blocks(blocks, progress_cb=progress_cb, domain=domain,
                                             skip_text_ie=skip_text_ie)
            for eb in enriched:
                blk = eb.block
                lane = "image" if blk.block_type == "image" else (
                    "lane1" if self._rule_based_ie(blk) is not None else "lane2")
                self._kfe_records.append({
                    "block_id": blk.block_id, "source_file": blk.source_file, "file_type": blk.file_type,
                    "block_type": blk.block_type, "block_index": blk.block_index,
                    "semantic_unit_id": blk.semantic_unit_id, "source_block_ids": blk.source_block_ids,
                    "unit_type": blk.unit_type, "text": blk.text, "lane": lane,
                    "block_category": getattr(eb.block_category, "value", str(eb.block_category)),
                    "kg_node_type": eb.kg_node_type, "spine_node": eb.spine_node,
                    "candidate_entities": _jsonable(eb.candidate_entities),
                    "candidate_relationships": _jsonable(eb.candidate_relationships),
                    "masked_text": eb.masked_text,
                    "pii_span_types": [s.get("entity_type") for s in (eb.pii_spans or [])],
                })
            return enriched

    from kbfabric_ingest.ingest.hitl_api import (HITLDecisionRequest, HITLEndpointChoice, ReviewAction,
                                                  record_hitl_decision)
    from kbfabric_ingest.ingest.repository.hitl_review_repository import HITLReviewRepository
    from kfevals.gold import norm_key

    def gold_id(customer: str, node_type: str, name: str) -> str | None:
        e = pack.entity_by_name(name, customer)
        return e.id if e is not None and e.type == node_type else None

    gold_rels = {(r.src, r.rel, r.dst) for r in pack.relationships}

    def decide(item: dict[str, Any], customer: str) -> HITLDecisionRequest:
        """A perfect reviewer: approves exactly what Layer B says is true, rejects the rest."""
        mapping = item.get("mapping_context_json") or {}
        incoming = mapping.get("incoming_entity") or {}
        src = gold_id(customer, str(incoming.get("node_type") or ""), str(incoming.get("name") or ""))
        if item.get("queue_type") == "NODE_ADMISSION":
            if src is None:
                return HITLDecisionRequest(action=ReviewAction.REJECT, notes="kf-evals: not a gold entity")
            for cand in mapping.get("candidate_scores") or []:
                c = cand.get("candidate", cand) or {}
                eid = str(c.get("entity_id") or "")
                if eid and not eid.startswith("batch:") and gold_id(customer, str(c.get("kg_node_type") or ""),
                                                                    str(c.get("name") or "")) == src:
                    return HITLDecisionRequest(action=ReviewAction.APPROVE_REUSE, selected_entity_id=eid,
                                               notes="kf-evals: same gold entity")
            return HITLDecisionRequest(action=ReviewAction.APPROVE_AS_NEW, notes="kf-evals: gold entity")
        choices: list[HITLEndpointChoice] = []
        for res in (item.get("execution_plan_json") or {}).get("context_resolutions") or []:
            tgt = gold_id(customer, str(res.get("target_type") or ""), str(res.get("target_value") or ""))
            if src is None or tgt is None:
                continue
            edge = (src, res.get("rel_type"), tgt) if str(res.get("direction")).lower() == "outgoing" \
                else (tgt, res.get("rel_type"), src)
            if edge not in gold_rels:
                continue
            for cand in res.get("candidates") or []:
                eid = str(cand.get("entity_id") or "")
                if eid and not eid.startswith("batch:") and gold_id(customer, str(cand.get("node_type") or ""),
                                                                    str(cand.get("name") or "")) == tgt:
                    choices.append(HITLEndpointChoice(rel_type=res["rel_type"], direction=str(res["direction"]).lower(),
                                                      target_type=res["target_type"], target_value=res["target_value"],
                                                      entity_id=eid))
                    break
        if choices:
            return HITLDecisionRequest(action=ReviewAction.APPROVE_REUSE, endpoint_choices=choices,
                                       notes="kf-evals: gold relationship endpoints")
        return HITLDecisionRequest(action=ReviewAction.REJECT, notes="kf-evals: no gold relationship with an eligible endpoint")

    def oracle_review(batch_id: str, customer: str) -> list[dict[str, Any]]:
        repo = HITLReviewRepository()
        out: list[dict[str, Any]] = []
        seen: set[str] = set()
        for _ in range(50):
            items, _total = repo.list_scoped(ingestion_batch_id=batch_id, domain_id=pack.domain,
                                             product_line_id=pack.product_line, status="PENDING", limit=200, offset=0)
            items = [i for i in items if i["review_id"] not in seen]
            if not items:
                break
            for item in items:
                seen.add(item["review_id"])
                req = decide(item, customer)
                rec: dict[str, Any] = {"review_id": item["review_id"], "queue_type": item.get("queue_type"),
                                       "incoming": (item.get("mapping_context_json") or {}).get("incoming_entity", {}),
                                       "action": req.action.value,
                                       "endpoint_choices": [c.model_dump() for c in req.endpoint_choices]}
                try:
                    resp = record_hitl_decision(item["review_id"], req, ingestion_batch_id=batch_id,
                                                domain_id=pack.domain, product_line_id=pack.product_line,
                                                reviewer_id="kf-evals-oracle-reviewer")
                    rec["response"] = _jsonable(resp.model_dump())
                except Exception as exc:  # recorded, never hidden
                    rec["error"] = f"{type(exc).__name__}: {getattr(exc, 'detail', exc)}"
                out.append(rec)
        return out

    def ingest(client: Any, key: str, cid: str, job: str, mode: str) -> tuple[dict[str, Any], str | None, float]:
        service.ie_client = client
        t0 = time.perf_counter()
        try:
            res = service.run_ingestion(corpus_dir / key, domain=pack.domain, customer_id=cid,
                                        product_line_id=pack.product_line, product_line_name=pack.product_line,
                                        job_id=job, hitl_mode=mode)
            return res or {}, None, round(time.perf_counter() - t0, 1)
        except Exception as exc:  # recorded, never hidden
            return {}, f"{type(exc).__name__}: {exc}\n{traceback.format_exc()}", round(time.perf_counter() - t0, 1)

    service = svc_mod.IngestionService()
    summary: dict[str, Any] = {"pack": pack.name, "kf_root": str(kf_root), "rendered": rendered,
                               "workarounds": workarounds, "customers": {},
                               "oracle": {"include_singular_category": not args.strict_contract},
                               "procedure": ["each pass: run_ingestion(hitl_mode=<mode>) over the same corpus, then the "
                                             "oracle reviewer decides every pending item via KF record_hitl_decision",
                                             f"passes: {args.passes}"],
                               "started_at": time.strftime("%Y-%m-%dT%H:%M:%S")}
    passes = [tuple(p.split(":", 1)) for p in args.passes.split(",") if p.strip()]
    previous = world / "world_summary.json"
    if not args.reset and previous.exists():
        old = json.loads(previous.read_text(encoding="utf-8"))
        summary["customers"] = old.get("customers", {})
        summary["procedure"] = old.get("procedure", []) + summary["procedure"][1:]
    if args.reset:
        summary["reset"] = _jsonable(service.clear_domain(pack.domain))
    try:
        for c in selected:
            key, cid = c["key"], customer_ids[c["key"]]
            cdir = world / key
            cdir.mkdir(exist_ok=True)
            stamp = int(time.time())
            info: dict[str, Any] = summary["customers"].get(key) or {"customer_id": cid, "passes": {}}
            for pass_name, mode in passes:
                job = f"kfeval-{pack.name}-{key}-{pass_name}-{stamp}"
                client = OracleIEClient(service.pii_service, service.llm_client, key)
                result, error, seconds = ingest(client, key, cid, job, mode)
                calls = client._kfe_oracle.calls if client._kfe_oracle else []
                # blocks.json / oracle_calls.json always hold the latest pass; earlier passes keep a suffix.
                (cdir / f"blocks_{pass_name}.json").write_text(json.dumps(client._kfe_records, indent=1), encoding="utf-8")
                (cdir / f"oracle_calls_{pass_name}.json").write_text(json.dumps(calls, indent=1), encoding="utf-8")
                (cdir / "blocks.json").write_text(json.dumps(client._kfe_records, indent=1), encoding="utf-8")
                (cdir / "oracle_calls.json").write_text(json.dumps(calls, indent=1), encoding="utf-8")
                slim = {k: _jsonable(v) for k, v in result.items() if k not in {"blocks", "enriched_blocks"}}
                (cdir / f"ingestion_result_{pass_name}.json").write_text(json.dumps(slim, indent=1, default=str),
                                                                        encoding="utf-8")
                reviews = oracle_review(job, key) if error is None else []
                (cdir / f"reviews_{pass_name}.json").write_text(json.dumps(reviews, indent=1, default=str),
                                                               encoding="utf-8")
                info["passes"][pass_name] = {
                    "job_id": job, "hitl_mode": mode, "seconds": seconds, "error": error,
                    "blocks": len(client._kfe_records), "oracle_calls": len(calls),
                    "reviews": len(reviews),
                    "review_actions": {a: sum(1 for r in reviews if r["action"] == a)
                                       for a in sorted({r["action"] for r in reviews})},
                    "review_errors": sum(1 for r in reviews if "error" in r)}
                print(f"[kf-evals] {pack.name}/{key}/{pass_name} ({mode}): {len(client._kfe_records)} blocks, "
                      f"{len(calls)} oracle calls, {len(reviews)} reviews, {seconds}s, error={bool(error)}", flush=True)
                if error:
                    break
            info["error"] = next((p["error"] for p in info["passes"].values() if p["error"]), None)
            summary["customers"][key] = info
    finally:
        service.close()
    summary["finished_at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    (world / "world_summary.json").write_text(json.dumps(summary, indent=1, default=str), encoding="utf-8")
    return 0 if all(v["error"] is None for v in summary["customers"].values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
