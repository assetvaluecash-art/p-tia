"""Demo Studio UI client of the ingestion API (for TIA team-coordination demos)."""
import requests

INGEST_BASE = "http://ingestion-api:6002"


def list_domains(customer_id: str) -> dict:
    # Calls the ingestion API domain catalog (removed in the KF-TEST change set).
    return requests.get(f"{INGEST_BASE}/domains", params={"customer_id": customer_id}, timeout=30).json()


def list_jobs() -> dict:
    return requests.get(f"{INGEST_BASE}/jobs", timeout=30).json()


def stop_job(job_id: str) -> None:
    requests.delete(f"{INGEST_BASE}/jobs/{job_id}", timeout=30)
