import requests
import time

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

def run_once():
    t0 = time.perf_counter()
    r = requests.post(f"{BASE_URL}{ENDPOINT}", json=PAYLOAD)
    latency = (time.perf_counter() - t0) * 1000
    r.raise_for_status()
    data = r.json()
    chunks = [(c["weaviate_uuid"], round(c["score"], 4)) for c in data.get("reranked_chunks", [])]
    paths = [
        (f'{p["from_entity"]["name"]} -> {p["relationship_type"]} -> {p["to_entity"]["name"]}', round(p["score"], 4))
        for p in data.get("reranked_paths", [])
    ]
    return chunks, paths, latency

if __name__ == "__main__":
    N = 10
    all_chunks, all_paths, latencies = [], [], []

    for i in range(N):
        chunks, paths, latency = run_once()
        all_chunks.append(chunks)
        all_paths.append(paths)
        latencies.append(latency)
        print(f"\n=== RUN {i+1} (latency={latency:.0f}ms) ===")
        print("CHUNKS (rank: uuid | score):")
        for rank, (uuid, score) in enumerate(chunks, 1):
            print(f"  {rank}: {uuid} | {score}")
        print("PATHS (rank: entity_chain | score):")
        for rank, (path, score) in enumerate(paths, 1):
            print(f"  {rank}: {path} | {score}")

    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)

    ref_chunk_ids = [c[0] for c in all_chunks[0]]
    ref_path_ids = [p[0] for p in all_paths[0]]

    for i in range(N):
        run_chunk_ids = [c[0] for c in all_chunks[i]]
        run_path_ids = [p[0] for p in all_paths[i]]
        chunk_set_match = set(run_chunk_ids) == set(ref_chunk_ids)
        chunk_order_match = run_chunk_ids == ref_chunk_ids
        path_set_match = set(run_path_ids) == set(ref_path_ids)
        path_order_match = run_path_ids == ref_path_ids
        print(f"run {i+1:2d}: chunk_set={'OK' if chunk_set_match else 'DIFF'}  "
              f"chunk_order={'OK' if chunk_order_match else 'DIFF'}  "
              f"path_set={'OK' if path_set_match else 'DIFF'}  "
              f"path_order={'OK' if path_order_match else 'DIFF'}  "
              f"latency={latencies[i]:.0f}ms")

        if not chunk_order_match and chunk_set_match:
            for idx, (a, b) in enumerate(zip(ref_chunk_ids, run_chunk_ids)):
                if a != b:
                    print(f"    GAP: chunk position {idx+1} differs — run1={a} vs run{i+1}={b}")
                    break
        if not path_order_match and path_set_match:
            for idx, (a, b) in enumerate(zip(ref_path_ids, run_path_ids)):
                if a != b:
                    print(f"    GAP: path position {idx+1} differs — run1='{a}' vs run{i+1}='{b}'")
                    break
        if not chunk_set_match:
            print(f"    GAP: chunk sets differ — only_in_run1={set(ref_chunk_ids)-set(run_chunk_ids)} only_in_run{i+1}={set(run_chunk_ids)-set(ref_chunk_ids)}")
        if not path_set_match:
            print(f"    GAP: path sets differ — only_in_run1={set(ref_path_ids)-set(run_path_ids)} only_in_run{i+1}={set(run_path_ids)-set(ref_path_ids)}")

    print(f"\nlatency: avg={sum(latencies)/len(latencies):.0f}ms max={max(latencies):.0f}ms min={min(latencies):.0f}ms")
