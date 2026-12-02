"""KF-TEST: contract checks for scheduler models / progress vocabulary."""

from datetime import datetime, timezone

from kbfabric_ingest.scheduler.models import JobResult, JobStatus


def test_job_status_has_paused_not_cancelled():
    assert JobStatus.PAUSED.value == "paused"
    assert not hasattr(JobStatus, "CANCELLED")
    assert {s.value for s in JobStatus} == {
        "pending", "running", "completed", "failed", "paused"
    }


def test_job_result_omits_weaviate_chunks():
    result = JobResult(
        job_id="j1",
        status=JobStatus.COMPLETED,
        domain="d",
        input_dir="/tmp",
        start_time=datetime.now(timezone.utc),
    )
    payload = result.to_dict()
    assert "weaviate_chunks" not in payload
    assert not hasattr(result, "weaviate_chunks")


def test_progress_phases_drop_pii_and_rename_ie():
    from kbfabric_ingest.scheduler.progress import ProgressTracker

    keys = [k for k, _ in ProgressTracker.PHASES]
    assert "pii" not in keys
    labels = dict(ProgressTracker.PHASES)
    assert labels["ie"] == "Entity Extraction"
    assert labels["neo4j"] == "Persisting graph to Neo4j"
