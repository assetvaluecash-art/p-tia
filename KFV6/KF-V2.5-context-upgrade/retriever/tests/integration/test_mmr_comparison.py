import sys
import time
sys.path.insert(0, ".")
sys.path.insert(0, "custom_ml")

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever
from kbfabric_hybrid_retriever.mmr import mmr_select, build_lexical_similarity_fn, build_semantic_similarity_fn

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

retriever = HybridRetriever()
result = retriever.retrieve(
    intent="change_impact", query=USER_STORY, domain="corporate_commercial",
    top_k_semantic=10, top_k_graph=10,
)
chunks = result["reranked_chunks"]
paths = result["reranked_paths"]

def show(label, items, order, text_key_fn):
    print(f"\n{label}:")
    for rank, idx in enumerate(order, 1):
        print(f"  {rank}: score={items[idx]['score']:.4f} | {text_key_fn(items[idx])[:70]}")

def run_for(items, text_fn, label):
    print(f"\n{'='*70}\n{label} (n={len(items)})\n{'='*70}")
    texts = [text_fn(i) for i in items]
    scores = [i["score"] for i in items]

    # Baseline (current order, no MMR)
    show("BASELINE (current, no MMR)", items, list(range(len(items))), text_fn)

    # Lexical MMR
    lex_sim = build_lexical_similarity_fn(texts)
    for lam in (0.5, 0.7):
        order = mmr_select(len(items), scores, lex_sim, lambda_param=lam, top_k=len(items))
        show(f"LEXICAL MMR (lambda={lam})", items, order, text_fn)

    # Semantic MMR — measure the actual cost
    t0 = time.perf_counter()
    vectors = retriever._embedder.encode(texts)
    embed_latency = (time.perf_counter() - t0) * 1000
    sem_sim = build_semantic_similarity_fn(vectors)
    for lam in (0.5, 0.7):
        order = mmr_select(len(items), scores, sem_sim, lambda_param=lam, top_k=len(items))
        show(f"SEMANTIC MMR (lambda={lam})", items, order, text_fn)
    print(f"\n  >>> semantic embedding cost for {len(items)} items: {embed_latency:.0f}ms <<<")

run_for(chunks, lambda c: c["text"], "CHUNKS")
run_for(paths, lambda p: p["source_evidence"] or p["path_text"], "PATHS")

retriever.close()
