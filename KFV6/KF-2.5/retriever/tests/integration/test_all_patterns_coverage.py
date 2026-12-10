"""
SCENARIO: Integration coverage — run every declared retrieval pattern
(traversal_patterns in retrieval_patterns.yaml, including 'any') against a
single real query, domain=Any (no domain filter), top_k=20.

Why this matters: Ranks 1 and 2 (quality cutoff, lexical MMR, structural
path dedup, hop transparency) were proven against ONE pattern
(change_impact). This test checks all 16 declared patterns respond
sensibly, and gives a real before/after baseline for Rank 3 (category
enforcement) once that lands.

WHAT WE ARE VALIDATING (observational, not pass/fail — data availability
varies by pattern, e.g. Rule/Control/Regulation/Defect/Incident nodes may
not exist yet in this dev store):
  1. Every pattern executes without raising an exception.
  2. For each: raw counts vs post-Rank1/2 counts, to see cutoff/dedup/MMR
     effect size across a wider variety of query shapes.
  3. Zero-result patterns are called out explicitly as "NO DATA" rather
     than silently blending in with a working-but-narrow pattern.
  4. Latency per pattern, to spot anything unusually slow before Rank 3
     adds filtering logic on top.
"""

import sys
import time

sys.path.insert(0, ".")
sys.path.insert(0, "custom_ml")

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

PATTERNS = [
    "knowledge_discovery",
    "change_impact",
    "test_coverage",
    "regression_scope",
    "defect_triage",
    "root_cause",
    "compliance_control",
    "cross_domain_impact",
    "business_function_scoping",
    "story_test_basket",
    "ac_completeness_check",
    "sprint_defect_intelligence",
    "closed_loop_intelligence",
    "rule_control_coverage_gap",
    "story_governance_ancestry",
    "test_case_staleness",
    "compliance_traceability",
    "system_change_impact",
    "actor_process_scope",
    "any",
]

retriever = HybridRetriever()

results = []
print(f"{'PATTERN':<32} {'CHUNKS':<8} {'PATHS':<8} {'LATENCY':<10} {'NOTE'}")
print("-" * 90)

for intent in PATTERNS:
    try:
        t0 = time.perf_counter()
        result = retriever.retrieve(
            intent=intent,
            query=USER_STORY,
            domain=None,  # Any — search all domains
            top_k_semantic=20,
            top_k_graph=20,
        )
        latency = (time.perf_counter() - t0) * 1000
        n_chunks = len(result["reranked_chunks"])
        n_paths = len(result["reranked_paths"])
        note = "NO DATA" if (n_chunks == 0 and n_paths == 0) else ""
        results.append(
            {
                "intent": intent,
                "chunks": n_chunks,
                "paths": n_paths,
                "latency_ms": latency,
                "error": None,
            }
        )
        print(f"{intent:<32} {n_chunks:<8} {n_paths:<8} {latency:>7.0f}ms  {note}")
    except Exception as e:
        results.append(
            {
                "intent": intent,
                "chunks": None,
                "paths": None,
                "latency_ms": None,
                "error": str(e),
            }
        )
        print(
            f"{intent:<32} {'ERROR':<8} {'ERROR':<8} {'-':<10}  {type(e).__name__}: {e}"
        )

retriever.close()

print("\n" + "=" * 90)
print("SUMMARY")
print("=" * 90)
errored = [r for r in results if r["error"]]
no_data = [
    r for r in results if r["error"] is None and r["chunks"] == 0 and r["paths"] == 0
]
working = [
    r for r in results if r["error"] is None and (r["chunks"] > 0 or r["paths"] > 0)
]

print(f"Total patterns tested: {len(results)}")
print(f"Working (returned data): {len(working)}")
print(
    f"No data (0 chunks, 0 paths — likely missing node types in this dev store): {len(no_data)}"
)
print(f"Errored: {len(errored)}")
if no_data:
    print(f"\nNo-data patterns: {[r['intent'] for r in no_data]}")
if errored:
    print(f"\nErrored patterns: {[(r['intent'], r['error']) for r in errored]}")
if working:
    avg_latency = sum(r["latency_ms"] for r in working) / len(working)
    print(f"\nAvg latency across working patterns: {avg_latency:.0f}ms")
