import sys
import time
sys.path.insert(0, ".")
sys.path.insert(0, "custom_ml")   # <-- resolves custom_ml.embeddings.* to custom_ml/custom_ml/embeddings/*

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever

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

print("Loading HybridRetriever (models will load once)...")
t0 = time.perf_counter()
retriever = HybridRetriever()
print(f"Loaded in {time.perf_counter()-t0:.1f}s\n")

t0 = time.perf_counter()
result = retriever.retrieve(
    intent="change_impact",
    query=USER_STORY,
    domain="corporate_commercial",
    top_k_semantic=10,
    top_k_graph=10,
)
latency = (time.perf_counter() - t0) * 1000

print(f"latency={latency:.0f}ms  chunks={len(result['reranked_chunks'])}  paths={len(result['reranked_paths'])}\n")

print("CHUNKS:")
for i, c in enumerate(result["reranked_chunks"], 1):
    print(f"  {i}: score={c['score']} | {c['category']} | {c['text'][:80]}...")

print("\nPATHS:")
for i, p in enumerate(result["reranked_paths"], 1):
    print(f"  {i}: score={p['score']} | hops={p['source_evidence'].count(chr(45)+chr(62))+1 if p.get('source_evidence') else '?'} | {p['from_entity']['name']} -[{p['relationship_type']}]-> {p['to_entity']['name']} | evidence={p.get('source_evidence','')[:100]}")

retriever.close()
