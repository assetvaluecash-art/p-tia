import requests
import time
from itertools import combinations

BASE_URL = "http://192.168.68.17:8000"
ENDPOINT = "/kbfabric-hybrid-retriever/query"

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

def jaccard(a, b):
    if not a and not b:
        return 1.0
    return len(a & b) / len(a | b) if (a | b) else 1.0

def consistency_score(results):
    pairs = list(combinations(results, 2))
    if not pairs:
        return 1.0
    return sum(jaccard(a, b) for a, b in pairs) / len(pairs)

if __name__ == "__main__":
    N = 10
    chunk_results, path_results, latencies = [], [], []
    for i in range(N):
        t0 = time.perf_counter()
        r = requests.post(f"{BASE_URL}{ENDPOINT}", json=PAYLOAD)
        latencies.append((time.perf_counter() - t0) * 1000)
        r.raise_for_status()
        data = r.json()
        chunk_ids = frozenset(c["weaviate_uuid"] for c in data.get("reranked_chunks", []))
        path_ids = frozenset(p["path_text"] for p in data.get("reranked_paths", []))
        chunk_results.append(chunk_ids)
        path_results.append(path_ids)
        print(f"run {i+1}: chunks={len(chunk_ids)} paths={len(path_ids)} latency={latencies[-1]:.0f}ms")

    print(f"\n--- Same query x {N} runs ---")
    print(f"chunk consistency: {consistency_score(chunk_results):.2%}")
    print(f"path  consistency: {consistency_score(path_results):.2%}")
    print(f"latency: avg={sum(latencies)/len(latencies):.0f}ms max={max(latencies):.0f}ms min={min(latencies):.0f}ms")

    # show if run 1 and run 10 actually differ, in plain terms
    if chunk_results[0] != chunk_results[-1]:
        print(f"\nDIFF chunks run1 vs run10: only-in-run1={chunk_results[0]-chunk_results[-1]} only-in-run10={chunk_results[-1]-chunk_results[0]}")
    if path_results[0] != path_results[-1]:
        print(f"DIFF paths run1 vs run10: only-in-run1={path_results[0]-path_results[-1]} only-in-run10={path_results[-1]-path_results[0]}")
