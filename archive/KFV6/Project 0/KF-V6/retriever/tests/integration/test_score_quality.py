import requests
import time

BASE_URL = "http://192.168.68.17:8000"
ENDPOINT = "/kbfabric-hybrid-retriever/query"
RERANK_MIN_SCORE = 0.3  # from kbfabric.yaml retrieval.rerank_min_score

USER_STORY = """Disburse SME Commercial Loan with Bullet Repayment Structure

Description
As a business banking agent in loan operations,
I should be able to disburse a commercial loan arrangement on Core Banking system - "Temenos Transact" for a small corporate borrower with a configured repayment structure as bullet and a fixed interest rate,
so that the loan is activated with principal remaining outstanding until maturity while repayment obligations are structured accordingly and loan status, delinquency (DPD), and non-accrual (NAB) controls remain applicable. The change is applicable only for new loans and current loans remains as Monthly installments.
Module: SME Lending
LOS and LMS System: Temenos T24
Business Value
Operational Value

* Enables seamless disbursement of SME commercial loans with configured repayment structures.
* Ensures correct activation of loan arrangement at funding stage.
Acceptance Criteria
AC1 - Loan Booking with Fixed Interest Rate
* System allows loan booking of SME commercial loan with a fixed interest rate

AC2 - Loan Disbursement Activation
* System allows disbursement of SME commercial loan arrangement for eligible small corporate borrower.
* Disbursement activates the loan arrangement and sets loan status to Active.
* Full loan amount is disbursed as per configured product setup.

AC3 - Repayment Structure Application (Bullet)
* System applies configured bullet repayment structure in temenos transact at the time of disbursement.
* Principal remains outstanding throughout the loan tenor until maturity.
* Repayment obligations reflect interest-only servicing with principal due at maturity.

AC4 - Repayment Obligation Initialization
* Repayment schedule is initialized based on configured repayment structure.
* Periodic repayment obligations are created in line with product configuration.
* Maturity obligation includes full principal repayment.

AC5 - Interest Accrual (Minimal but Present for Trigger)
* Interest accrual is triggered post disbursement based on configured interest rate.
* Accrual follows existing calculation logic and day count convention.
* Interest forms part of periodic repayment obligations.

AC6 - Loan Status & Controls
* Loan status transitions to Active upon disbursement.
* Delinquency (DPD) tracking applies to unpaid repayment obligations.
* NAB classification rules apply when delinquency thresholds are met.
* Interest accrual is suspended upon NAB classification."""

PAYLOAD = {
    "intent": "change_impact",
    "domain": "corporate_commercial",
    "query": USER_STORY,
    "top_k_semantic": 10,
    "top_k_graph": 10,
}

if __name__ == "__main__":
    t0 = time.perf_counter()
    r = requests.post(f"{BASE_URL}{ENDPOINT}", json=PAYLOAD)
    latency = (time.perf_counter() - t0) * 1000
    r.raise_for_status()
    data = r.json()

    chunks = data.get("reranked_chunks", [])
    paths = data.get("reranked_paths", [])

    print(f"latency={latency:.0f}ms  chunks={len(chunks)}  paths={len(paths)}\n")

    print("=" * 100)
    print("RERANKED CHUNKS (rank | score | vs rerank_min_score | category | source_file | text preview)")
    print("=" * 100)
    kept, dropped = 0, 0
    for rank, c in enumerate(chunks, 1):
        score = c.get("score", 0.0)
        verdict = "KEEP" if score >= RERANK_MIN_SCORE else "WOULD DROP"
        kept += (score >= RERANK_MIN_SCORE)
        dropped += (score < RERANK_MIN_SCORE)
        preview = (c.get("text", "") or "")[:140].replace("\n", " ")
        print(f"\n#{rank} | score={score:.4f} | {verdict}")
        print(f"    category={c.get('category','')}  source={c.get('source_file','')}")
        print(f"    text: {preview}...")

    print(f"\n--- chunk cutoff impact @ {RERANK_MIN_SCORE}: {kept} would stay, {dropped} would be dropped ---\n")

    print("=" * 100)
    print("RERANKED PATHS (rank | score | vs rerank_min_score | chain)")
    print("=" * 100)
    kept_p, dropped_p = 0, 0
    for rank, p in enumerate(paths, 1):
        score = p.get("score", 0.0)
        verdict = "KEEP" if score >= RERANK_MIN_SCORE else "WOULD DROP"
        kept_p += (score >= RERANK_MIN_SCORE)
        dropped_p += (score < RERANK_MIN_SCORE)
        chain = f'{p.get("from_entity",{}).get("name","")} --[{p.get("relationship_type","")}]--> {p.get("to_entity",{}).get("name","")}'
        print(f"\n#{rank} | score={score:.4f} | {verdict}")
        print(f"    {chain}")
        print(f"    evidence: {(p.get('source_evidence','') or '')[:140]}...")

    print(f"\n--- path cutoff impact @ {RERANK_MIN_SCORE}: {kept_p} would stay, {dropped_p} would be dropped ---")
