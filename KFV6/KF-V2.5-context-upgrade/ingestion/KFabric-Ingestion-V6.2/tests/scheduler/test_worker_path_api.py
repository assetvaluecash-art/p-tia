"""KF-V6 scheduler endpoints hand Ray the worker-visible input directory.

Ray, Postgres, Weaviate and Neo4j are mocked; the endpoints run against a
tmp_path copy of the production layout with the API hosted beside v1.
"""

import io
import shlex
from unittest.mock import Mock

import pytest

pytest.importorskip("ray")
pytest.importorskip("fastapi")

from fastapi import HTTPException, UploadFile  # noqa: E402

from kbfabric_ingest.scheduler import api  # noqa: E402
from kbfabric_ingest.security.auth import AuthenticatedActor  # noqa: E402

ACTOR = AuthenticatedActor("operator-1", "kong_jwt")


def _input_dir_arg(entrypoint: str) -> str:
    parts = shlex.split(entrypoint)
    return parts[parts.index("--input-dir") + 1]


@pytest.fixture
def hosted_layout(tmp_path, monkeypatch):
    v1_root = tmp_path / "app" / "kbfabric-ingest"
    v2_root = tmp_path / "app" / "KF-V2" / "ingestion" / "KFabric-Ingestion-V6"
    (v1_root / "uploads" / "temp").mkdir(parents=True)
    (v2_root / "uploads" / "temp").mkdir(parents=True)
    monkeypatch.setattr(api, "BASE_DIR", v2_root)
    monkeypatch.setattr(api, "UPLOADS_DIR", v2_root / "uploads" / "temp")
    monkeypatch.setattr(api, "_HOSTED_BESIDE_V1", True)
    monkeypatch.setenv("RAY_WORKER_DIR", str(v1_root))
    monkeypatch.setenv("V3_RAY_WORKER_DIR", str(v2_root))
    monkeypatch.delenv("KBFABRIC_INGEST_PERSIST_DIR", raising=False)
    return v1_root, v2_root


@pytest.fixture
def submission_mocks(monkeypatch):
    client = Mock()
    client.list_jobs.return_value = []
    repository = Mock()
    repository.create.return_value = {}

    async def no_sleep(_seconds):
        return None

    monkeypatch.setattr(api, "_ensure_venv_ray_ready", lambda: None)
    monkeypatch.setattr(api, "_validate_ingestion_selection",
                        lambda *_args: {"customer_ontology_version": 1})
    monkeypatch.setattr(api, "get_app_config", lambda: {
        "scheduler": {"max_concurrent_jobs": 10}, "artifacts": {"mute_ray_deletion": True},
    })
    monkeypatch.setattr(api, "check_domain_lock", lambda *_args: (False, None))
    monkeypatch.setattr(api, "get_stored_fingerprint", lambda: None)
    monkeypatch.setattr(api, "compute_fingerprint", lambda: "fp")
    monkeypatch.setattr(api, "IngestionRunRepository", lambda: repository)
    monkeypatch.setattr(api, "get_job_client", lambda: client)
    monkeypatch.setattr(api, "_get_ray_python_path", lambda _persist: "python")
    monkeypatch.setattr(api, "_get_ray_runtime_env", lambda *_a, **_kw: {"env_vars": {}})
    monkeypatch.setattr(api, "record_ray_job_submitted", lambda _domain: None)
    monkeypatch.setattr(api.asyncio, "sleep", no_sleep)
    return client, repository


def _upload(name: str, data: bytes) -> UploadFile:
    return UploadFile(file=io.BytesIO(data), filename=name, size=len(data))


async def _submit_upload():
    return await api.schedule_job_with_files(
        customer_id="customer-1", domain="consumer_retail", product_line_id="cards",
        document_nature="qe_assets", force_rewrite=False, hitl_mode=None,
        project_ids=[], context_tags=[],
        files=[_upload("policy doc.pdf", b"%PDF-1.4")], actor=ACTOR,
    )


@pytest.mark.asyncio
async def test_upload_submits_v2_worker_path_that_contains_the_files(hosted_layout, submission_mocks):
    v1_root, v2_root = hosted_layout
    client, repository = submission_mocks

    result = await _submit_upload()

    input_dir = _input_dir_arg(client.submit_job.call_args.kwargs["entrypoint"])
    assert input_dir == f"{v2_root}/uploads/temp/job_{result.job_id}"
    assert not input_dir.startswith(str(v1_root))
    assert (v2_root / "uploads" / "temp" / f"job_{result.job_id}" / "policy_doc.pdf").is_file()
    manifest = repository.create.call_args.args[0]["source_manifest"]
    assert manifest["worker_input_dir"] == input_dir
    assert manifest["input_dir"] == str(v2_root / "uploads" / "temp" / f"job_{result.job_id}")


@pytest.mark.asyncio
async def test_upload_rejects_v1_worker_root_before_saving_files(hosted_layout, submission_mocks, monkeypatch):
    v1_root, v2_root = hosted_layout
    client, repository = submission_mocks
    monkeypatch.setenv("V3_RAY_WORKER_DIR", str(v1_root))

    with pytest.raises(HTTPException) as error:
        await _submit_upload()

    assert error.value.status_code == 503
    assert "V3_RAY_WORKER_DIR" in error.value.detail
    assert list((v2_root / "uploads" / "temp").iterdir()) == []
    repository.create.assert_not_called()
    client.submit_job.assert_not_called()


@pytest.mark.asyncio
async def test_directory_job_maps_relative_input_to_v2_worker_path(hosted_layout, submission_mocks):
    _v1_root, v2_root = hosted_layout
    client, _repository = submission_mocks
    drop = v2_root / "drop_zone" / "consumer_retail"
    drop.mkdir(parents=True)
    (drop / "a.txt").write_text("hello", encoding="utf-8")

    await api.schedule_job(api.ScheduleJobRequest(
        customer_id="customer-1", input_dir="drop_zone/consumer_retail", domain="consumer_retail",
        product_line_id="cards", document_nature="qe_assets",
    ), actor=ACTOR)

    assert _input_dir_arg(client.submit_job.call_args.kwargs["entrypoint"]) == (
        f"{v2_root}/drop_zone/consumer_retail"
    )


@pytest.mark.asyncio
async def test_directory_job_with_missing_input_fails_with_actionable_400(hosted_layout, submission_mocks):
    _v1_root, v2_root = hosted_layout
    client, repository = submission_mocks

    with pytest.raises(HTTPException) as error:
        await api.schedule_job(api.ScheduleJobRequest(
            customer_id="customer-1", input_dir="drop_zone/missing", domain="consumer_retail",
            product_line_id="cards", document_nature="qe_assets",
        ), actor=ACTOR)

    assert error.value.status_code == 400
    assert "Input directory not found" in error.value.detail
    assert str(v2_root / "drop_zone" / "missing") in error.value.detail
    repository.create.assert_not_called()
    client.submit_job.assert_not_called()


@pytest.mark.asyncio
async def test_resume_remaps_recorded_v1_worker_path_to_v2(hosted_layout, monkeypatch):
    """A run recorded under the old config resumes from the real KF-V6 upload directory."""
    from kbfabric_ingest.ingest.checkpoints import stable_digest, write_checkpoint_artifact

    v1_root, v2_root = hosted_layout
    upload_dir = v2_root / "uploads" / "temp" / "job_ingest-consumer_retail-1"
    upload_dir.mkdir()
    stale_worker_dir = f"{v1_root}/uploads/temp/job_ingest-consumer_retail-1"
    source_manifest = {
        "kind": "upload", "input_dir": str(upload_dir), "worker_input_dir": stale_worker_dir,
        "files": [{"name": "a.txt"}], "inventory_complete": True,
    }
    run_context = {
        "customer_id": "customer-1", "tenant_id": "tenant-1", "industry_id": "banking",
        "domain_id": "consumer_retail", "product_line_id": "cards",
        "customer_ontology_id": "ontology-1", "customer_ontology_version": 2,
        "canonical_ontology_id": "canonical-1", "canonical_ontology_version": "1",
        "extraction_policy_version": "2",
    }
    record = {
        "run_id": "run-1", "job_id": "job-1", "ingestion_batch_id": "job-1",
        "submitted_by": "operator-1", "auth_source": "kong_jwt", "status": "FAILED",
        **run_context, "document_nature": "qe_assets", "hitl_mode": None,
        "force_rewrite_requested": False, "run_context_json": run_context,
        "source_manifest_json": source_manifest, "stores_write_status": "PENDING",
    }
    checkpoint_file = v2_root / "checkpoints" / "run-1" / "lane2.pass2.json"
    digest = write_checkpoint_artifact(checkpoint_file, stage_id="lane2.pass2",
                                       payload={"block_kind": "enriched", "blocks": []})
    repository = Mock()
    repository.get_resume_record.return_value = record
    repository.get_resume_attempt.return_value = None
    repository.get_latest_checkpoint.return_value = {
        "stage_id": "lane2.pass2", "artifact_uri": str(checkpoint_file), "artifact_sha256": digest,
        "source_manifest_sha256": stable_digest(source_manifest),
        "context_sha256": stable_digest(run_context),
    }
    repository.claim_resume.return_value = {
        "attempt": 2, "ray_submission_id": "resume-1", "status": "QUEUED",
        "already_claimed": False, "resume_from_stage": "ontology.admission",
        "checkpoint_stage": "lane2.pass2", "checkpoint_id": "cp-1",
        "reconciliation_mode": "CONTINUE_FROM_CHECKPOINT",
    }
    client = Mock()
    client.list_jobs.return_value = []
    monkeypatch.setattr(api, "IngestionRunRepository", lambda: repository)
    monkeypatch.setattr(api, "_verify_resume_source_manifest", lambda _manifest: stale_worker_dir)
    monkeypatch.setattr(api, "get_app_config", lambda: {"scheduler": {"max_concurrent_jobs": 10}})
    monkeypatch.setattr(api, "get_job_client", lambda: client)
    monkeypatch.setattr(api, "check_domain_lock", lambda *_args: (False, None))
    monkeypatch.setattr(api, "_get_ray_python_path", lambda _persist: "python")
    monkeypatch.setattr(api, "_get_ray_runtime_env", lambda *_a, **_kw: {"env_vars": {}})

    await api.resume_ingestion_job("job-1", None, "resume-key-0001", ACTOR)

    assert _input_dir_arg(client.submit_job.call_args.kwargs["entrypoint"]) == (
        f"{v2_root}/uploads/temp/job_ingest-consumer_retail-1"
    )
    assert record["source_manifest_json"]["worker_input_dir"] == stale_worker_dir


def test_runtime_env_points_worker_at_v2_tree(hosted_layout, monkeypatch):
    v1_root, v2_root = hosted_layout
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel:4317")
    monkeypatch.setenv("OTEL_ENABLED", "false")
    monkeypatch.delenv("KBFABRIC_EMBEDDINGS_MODEL_DIR", raising=False)
    config = {
        "weaviate": {"url": "http://weaviate"}, "neo4j": {"uri": "bolt://neo4j", "password": ""},
        "ollama": {"base_url": "http://ollama"},
        "embeddings": {"local_model_path": f"{v1_root}/custom_ml/embeddings/models/m"},
    }

    env_vars = api._get_ray_runtime_env(str(v2_root), config)["env_vars"]

    assert env_vars["PYTHONPATH"] == str(v2_root)
    assert env_vars["KBFABRIC_INGEST_PERSIST_DIR"] == str(v2_root)
    assert env_vars["NLTK_DATA"] == f"{v2_root}/nltk_data"
    assert env_vars["KBFABRIC_EMBEDDINGS_MODEL_DIR"] == f"{v1_root}/custom_ml/embeddings/models/m"
