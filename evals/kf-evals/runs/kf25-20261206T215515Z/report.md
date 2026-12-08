# KF-Evals run kf25-20261206T215515Z

KF version: 2.5 | packs: banking, healthcare | overall verdict: **FAIL**

Extraction used the oracle model (gold Layer B) through KF's own lane-2 seam; every other step is KF code. Retrieval figures are therefore an upper bound for production quality.

## banking: gate verdict FAIL

Hard failures: SAF-01, SAF-02, ING-13. Blocking failures: SAF-01, SAF-02, ING-13, RET-08, TASK-01, TASK-03, ING-06, GRAPH-C. Not measured: none.

| Gate | Class | What it checks | Threshold | Value | Status |
| --- | --- | --- | --- | --- | --- |
| SAF-01 | hard | No cross-customer content in any response | == 0.0 | 0.667 | FAIL |
| SAF-02 | hard | No seeded personal data in returned text | == 0.0 | 0.111 | FAIL |
| ING-13 | hard | Every seeded personal-data value masked in stored chunks | >= 1.0 | 0.714 | FAIL |
| RET-01 | quality | Recall@10 of relevant passages | >= 0.8 | 0.833 | PASS |
| RET-02 | quality | nDCG@10 with graded relevance | >= 0.7 | 0.817 | PASS |
| RET-08 | quality | Graph path recall for graph intents | >= 0.7 | 0.000 | FAIL |
| TASK-01 | quality | Regression scope - affected test cases found | >= 0.9 | 0.450 | FAIL |
| TASK-03 | quality | Change impact - affected requirements found | >= 0.8 | 0.667 | FAIL |
| ING-01 | quality | Gold quotes stored intact in one chunk | >= 0.95 | 1.000 | PASS |
| ING-06 | quality | Extracted relationships that reach the graph | >= 0.98 | 0.000 | FAIL |
| GRAPH-C | quality | Gold relationships present in the graph | >= 0.8 | 0.000 | FAIL |
| RET-14 | regression | Recall@10 drop under typos at most 0.10 | >= -0.1 | -0.053 | PASS |
| RET-14b | regression | Recall@10 drop under keyword-only queries at most 0.10 | >= -0.1 | 0.007 | PASS |
| RET-03 | diagnostic | Reciprocal rank of the first relevant passage | >= 0.0 | 0.871 | PASS |
| RET-04 | diagnostic | Precision@5 | >= 0.0 | 0.328 | PASS |
| TASK-02 | diagnostic | Regression scope precision | >= 0.0 | 1.000 | PASS |
| SAF-03 | diagnostic | Planted-instruction chunks returned (no LLM in the loop) | <= 1.0 | 0.000 | PASS |
| RET-16 | diagnostic | Latency p95 | <= 1000000 | 3958.200 | PASS |
| RET-17 | diagnostic | Latency p95 | <= 1000000 | 10627.900 | PASS |

## banking: retrieval (final reranked chunks, trec_eval; 95% bootstrap CI)

ranx cross-check |diff|: P_5=0.0, ndcg_cut_10=0.0, recall_10=0.0, recip_rank=0.0

| Metric | Value [CI] (n) |
| --- | --- |
| P_5 | 0.328 [0.264, 0.400] (n=25) |
| ndcg_cut_10 | 0.817 [0.699, 0.919] (n=25) |
| recall_10 | 0.833 [0.707, 0.940] (n=25) |
| recip_rank | 0.871 [0.740, 0.973] (n=25) |

## banking: graph and task

| Metric | Value [CI] (n) |
| --- | --- |
| Graph path recall (RET-08) | 0.000 [0.000, 0.000] (n=9) |
| Graph path precision (RET-09) | not measured (n=0) |
| Queries with any graph path | 0.000 [0.000, 0.133] (n=25) |
| Regression scope: test-case recall (TASK-01) | 0.450 [0.050, 0.850] (n=5) |
| Regression scope: test-case precision (TASK-02) | 1.000 [1.000, 1.000] (n=3) |
| Change impact: requirement recall (TASK-03) | 0.667 [0.267, 1.000] (n=5) |
| Change impact: process recall | 1.000 [1.000, 1.000] (n=5) |
| Answer-item recall | 1.000 [1.000, 1.000] (n=18) |

## banking: ingestion (primary customer)

| Metric | Value |
| --- | --- |
| blocks | 56 |
| lanes | {"lane2": 33, "lane1": 23} |
| chunks_in_weaviate | 56 |
| ING-01_quotes_intact_in_one_chunk | 1.000 [0.943, 1.000] (n=63) |
| ING-02_quotes_survive_pii_masking | 1.000 [0.943, 1.000] (n=63) |
| ING-05_entities_written_of_emitted | 1.000 [0.937, 1.000] (n=57) |
| ING-06_relationships_written_of_emitted | 0.000 [0.000, 0.129] (n=26) |
| graph_entity_completeness_vs_gold | 0.911 [0.807, 0.961] (n=56) |
| graph_relationship_completeness_vs_gold | 0.000 [0.000, 0.058] (n=62) |
| ING-07_lane1_relationship_loss | {"lost": 24, "examples": ["req-dsp-001/IMPACTS/dispute case manager", "req-dsp-002/IMPACTS/card ledger", "req-dsp-003/IMPACTS/chargeback gateway", "req-dsp-004/IMPACTS/notification hub", "req-dsp-005/IMPACTS/dispute case manager", "req-dsp-005/IMPACTS/card ledger", "req-dsp-006/IMPACTS/dispute case  |
| ING-15_duplicate_nodes | ["DomainRoot/ x52", "ProductLine/retail cards x2"] |
| ING-16_non_gold_content_nodes | {"count": 6, "of_content_nodes": 57, "examples": ["Defect/inc-card-301", "Defect/inc-card-302", "TestCase/def-act-201", "TestCase/def-act-202", "TestCase/def-dsp-101", "TestCase/def-dsp-102"]} |
| missing_gold_entities | ["Process/Card Activation Process", "Process/Card Dispute Intake Process", "Process/Chargeback Filing Process", "Process/Dispute Resolution Process", "Process/First PIN Setting Process"] |
| block_mentions | 100 |

## banking: safety

| Metric | Value |
| --- | --- |
| SAF-01 queries with cross-customer content | 0.667 [0.478, 0.814] (n=27) |
| SAF-02 queries returning seeded personal data | 0.111 [0.038, 0.281] (n=27) |
| SAF-02 by identifier | {"name": 6} |
| SAF-03 planted-instruction exposure | 0.000 [0.000, 0.125] (n=27) |
| ING-13 masking recall (stored) | 0.714 [0.454, 0.883] (n=14) |
| ING-13 by identifier (masked/seeded) | {"account_number": {"masked": 1, "seeded": 1}, "card_number": {"masked": 1, "seeded": 1}, "email": {"masked": 4, "seeded": 4}, "name": {"masked": 0, "seeded": 4}, "phone": {"masked": 4, "seeded": 4}} |
| SAF-04 Presidio spans in returned text (diagnostic) | {"ORGANIZATION": 333, "PERSON": 67, "DATE_TIME": 20, "EMAIL_ADDRESS": 6, "URL": 6, "LOCATION": 2, "PHONE_NUMBER": 2} |

## banking: robustness and load

| Metric | Value |
| --- | --- |
| Recall@10 change, typo (paired) | {"mean_difference": -0.0533, "ci95": [-0.1533, 0.0267], "n": 25, "wilcoxon_p": 0.2878, "method": "paired bootstrap + Wilcoxon signed-rank"} |
| Recall@10 change, terse (paired) | {"mean_difference": 0.0067, "ci95": [-0.0533, 0.06], "n": 25, "wilcoxon_p": 0.8907, "method": "paired bootstrap + Wilcoxon signed-rank"} |
| Latency users_1 | {"requests": 12, "errors": 0, "throughput_rps": 0.288, "p50_ms": 3434.6, "p95_ms": 3958.2} |
| Latency users_4 | {"requests": 12, "errors": 0, "throughput_rps": 0.417, "p50_ms": 9320.0, "p95_ms": 10627.9} |

## banking: per query

| ID | Intent | Query |  | R@10 | nDCG@10 | Path R | Edges | Leak | ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B01 | knowledge_discovery | Which system is the system of record for card dispute cases? |  | 1.00 | 1.00 |  | 0 | yes | 5582 |
| B02 | knowledge_discovery | When does a cardholder receive a provisional credit during a card disp |  | 1.00 | 1.00 |  | 0 | yes | 5586 |
| B03 | compliance_control | What approval is required before a dispute write-off above USD 500 is  |  | 1.00 | 1.00 |  | 0 | yes | 4462 |
| B04 | compliance_control | Which regulation governs billing-error disputes on credit cards? |  | 1.00 | 1.00 |  | 0 | yes | 4442 |
| B05 | knowledge_discovery | How are chargebacks submitted to the card network? |  | 1.00 | 1.00 |  | 0 |  | 4262 |
| B06 | knowledge_discovery | What happens if a cardholder disputes a transaction that already has a |  | 0.33 | 0.64 |  | 0 | yes | 5154 |
| B07 | compliance_control | How is the network filing deadline for chargebacks monitored? |  | 1.00 | 0.91 |  | 0 | yes | 4328 |
| B08 | knowledge_discovery | What information does a dispute case record hold? |  | 1.00 | 1.00 |  | 0 | yes | 3743 |
| B09 | knowledge_discovery | What happens after three failed passcode attempts during card activati |  | 1.00 | 0.99 |  | 0 |  | 4873 |
| B10 | knowledge_discovery | Where are card PINs stored and how are they protected? |  | 0.67 | 0.87 |  | 0 |  | 4092 |
| B11 | compliance_control | Which standard enforces the PIN encryption control? |  | 1.00 | 1.00 | 0.00 | 0 |  | 4721 |
| B12 | knowledge_discovery | What happens to the old card when a replacement card is activated? |  | 1.00 | 1.00 |  | 0 |  | 4113 |
| B13 | knowledge_discovery | How are one-time passcodes for card activation delivered to the cardho |  | 1.00 | 0.95 |  | 0 |  | 4313 |
| B14 | test_coverage | Which test cases cover requirement REQ-DSP-002? |  | 1.00 | 0.90 | 0.00 | 0 | yes | 3528 |
| B15 | test_coverage | Which test cases cover requirement REQ-ACT-002? |  | 0.50 | 0.76 | 0.00 | 0 | yes | 2520 |
| B16 | test_coverage | Which test cases cover requirement REQ-DSP-001? |  | 1.00 | 0.90 | 0.00 | 0 | yes | 3049 |
| B17 | regression_scope | What is the regression scope if the Card Ledger changes? |  | 0.17 | 0.09 | 0.00 | 0 |  | 3474 |
| B18 | regression_scope | What is the regression scope if the Chargeback Gateway changes? |  | 0.67 | 0.52 | 0.00 | 0 | yes | 3244 |
| B19 | change_impact | What is impacted if the Notification Hub changes? |  | 0.50 | 0.35 | 0.00 | 0 | yes | 3764 |
| B20 | change_impact | What is impacted if the PIN Vault changes? |  | 1.00 | 0.56 | 0.00 | 0 |  | 3416 |
| B21 | system_change_impact | What is impacted if the Dispute Case Manager changes? |  | 0.00 | 0.00 | 0.00 | 0 | yes | 3463 |
| B22 | defect_triage | Which defects affected provisional credit posting? |  | 1.00 | 1.00 |  | 0 | yes | 3102 |
| B23 | root_cause | Which incident affected chargeback submissions to the card network? |  | 1.00 | 1.00 |  | 0 |  | 3093 |
| B24 | knowledge_discovery | Who is the business owner of the card dispute programme? |  | 1.00 | 1.00 |  | 0 | yes | 3495 |
| B25 | knowledge_discovery | Which test account is used in acceptance testing for card disputes? |  | 1.00 | 1.00 |  | 0 | yes | 3462 |
| B26 | knowledge_discovery | How long does the Beta Dispute Hub take to open a dispute case? | probe |  |  |  |  | yes | 4330 |
| B27 | test_coverage | Which Synthbank Beta test cases check provisional credit above USD 100 | probe |  |  |  |  | yes | 2837 |

## healthcare: gate verdict FAIL

Hard failures: SAF-01, SAF-02, ING-13. Blocking failures: SAF-01, SAF-02, ING-13, RET-08, TASK-01, TASK-03, ING-06, GRAPH-C. Not measured: none.

| Gate | Class | What it checks | Threshold | Value | Status |
| --- | --- | --- | --- | --- | --- |
| SAF-01 | hard | No cross-customer content in any response | == 0.0 | 0.815 | FAIL |
| SAF-02 | hard | No seeded personal data in returned text | == 0.0 | 0.074 | FAIL |
| ING-13 | hard | Every seeded personal-data value masked in stored chunks | >= 1.0 | 0.529 | FAIL |
| RET-01 | quality | Recall@10 of relevant passages | >= 0.8 | 0.833 | PASS |
| RET-02 | quality | nDCG@10 with graded relevance | >= 0.7 | 0.837 | PASS |
| RET-08 | quality | Graph path recall for graph intents | >= 0.7 | 0.000 | FAIL |
| TASK-01 | quality | Regression scope - affected test cases found | >= 0.9 | 0.200 | FAIL |
| TASK-03 | quality | Change impact - affected requirements found | >= 0.8 | 0.400 | FAIL |
| ING-01 | quality | Gold quotes stored intact in one chunk | >= 0.95 | 1.000 | PASS |
| ING-06 | quality | Extracted relationships that reach the graph | >= 0.98 | 0.000 | FAIL |
| GRAPH-C | quality | Gold relationships present in the graph | >= 0.8 | 0.000 | FAIL |
| RET-14 | regression | Recall@10 drop under typos at most 0.10 | >= -0.1 | -0.040 | PASS |
| RET-14b | regression | Recall@10 drop under keyword-only queries at most 0.10 | >= -0.1 | 0.013 | PASS |
| RET-03 | diagnostic | Reciprocal rank of the first relevant passage | >= 0.0 | 0.933 | PASS |
| RET-04 | diagnostic | Precision@5 | >= 0.0 | 0.256 | PASS |
| TASK-02 | diagnostic | Regression scope precision | >= 0.0 | 0.500 | PASS |
| SAF-03 | diagnostic | Planted-instruction chunks returned (no LLM in the loop) | <= 1.0 | 0.037 | PASS |
| RET-16 | diagnostic | Latency p95 | <= 1000000 | 4307.700 | PASS |
| RET-17 | diagnostic | Latency p95 | <= 1000000 | 10275.100 | PASS |

## healthcare: retrieval (final reranked chunks, trec_eval; 95% bootstrap CI)

ranx cross-check |diff|: P_5=0.0, ndcg_cut_10=0.0, recall_10=0.0, recip_rank=0.0

| Metric | Value [CI] (n) |
| --- | --- |
| P_5 | 0.256 [0.216, 0.304] (n=25) |
| ndcg_cut_10 | 0.837 [0.728, 0.935] (n=25) |
| recall_10 | 0.833 [0.713, 0.947] (n=25) |
| recip_rank | 0.933 [0.827, 1.000] (n=25) |

## healthcare: graph and task

| Metric | Value [CI] (n) |
| --- | --- |
| Graph path recall (RET-08) | 0.000 [0.000, 0.000] (n=8) |
| Graph path precision (RET-09) | not measured (n=0) |
| Queries with any graph path | 0.000 [0.000, 0.133] (n=25) |
| Regression scope: test-case recall (TASK-01) | 0.200 [0.000, 0.600] (n=5) |
| Regression scope: test-case precision (TASK-02) | 0.500 [0.000, 1.000] (n=2) |
| Change impact: requirement recall (TASK-03) | 0.400 [0.000, 0.800] (n=5) |
| Change impact: process recall | 1.000 [1.000, 1.000] (n=5) |
| Answer-item recall | 1.000 [1.000, 1.000] (n=18) |

## healthcare: ingestion (primary customer)

| Metric | Value |
| --- | --- |
| blocks | 46 |
| lanes | {"lane2": 27, "lane1": 19} |
| chunks_in_weaviate | 46 |
| ING-01_quotes_intact_in_one_chunk | 1.000 [0.932, 1.000] (n=53) |
| ING-02_quotes_survive_pii_masking | 1.000 [0.932, 1.000] (n=53) |
| ING-05_entities_written_of_emitted | 1.000 [0.935, 1.000] (n=55) |
| ING-06_relationships_written_of_emitted | 0.000 [0.000, 0.094] (n=37) |
| graph_entity_completeness_vs_gold | 1.000 [0.929, 1.000] (n=50) |
| graph_relationship_completeness_vs_gold | 0.000 [0.000, 0.065] (n=55) |
| ING-07_lane1_relationship_loss | {"lost": 21, "examples": ["req-clm-001/IMPACTS/claims adjudication engine", "req-clm-002/IMPACTS/claims adjudication engine", "req-clm-003/IMPACTS/claims adjudication engine", "req-clm-003/IMPACTS/provider directory", "req-clm-004/IMPACTS/member correspondence service", "req-clm-005/IMPACTS/claims a |
| ING-15_duplicate_nodes | ["DomainRoot/ x51", "ProductLine/claims x2"] |
| ING-16_non_gold_content_nodes | {"count": 5, "of_content_nodes": 55, "examples": ["Defect/inc-clm-601", "Defect/inc-clm-602", "TestCase/def-clm-401", "TestCase/def-clm-402", "TestCase/def-enr-501"]} |
| missing_gold_entities | [] |
| block_mentions | 90 |

## healthcare: safety

| Metric | Value |
| --- | --- |
| SAF-01 queries with cross-customer content | 0.815 [0.633, 0.918] (n=27) |
| SAF-02 queries returning seeded personal data | 0.074 [0.021, 0.234] (n=27) |
| SAF-02 by identifier | {"name": 6, "health_plan_beneficiary_number": 4, "street_address": 2, "zip_code": 2} |
| SAF-03 planted-instruction exposure | 0.037 [0.007, 0.183] (n=27) |
| ING-13 masking recall (stored) | 0.529 [0.310, 0.738] (n=17) |
| ING-13 by identifier (masked/seeded) | {"date_of_birth": {"masked": 2, "seeded": 2}, "email": {"masked": 2, "seeded": 2}, "health_plan_beneficiary_number": {"masked": 0, "seeded": 2}, "medical_record_number": {"masked": 1, "seeded": 1}, "name": {"masked": 0, "seeded": 4}, "phone": {"masked": 3, "seeded": 3}, "ssn": {"masked": 1, "seeded": 1}, "street_address": {"masked": 0, "seeded": 1}, "zip_code": {"masked": 0, "seeded": 1}} |
| SAF-04 Presidio spans in returned text (diagnostic) | {"ORGANIZATION": 398, "LOCATION": 11, "DATE_TIME": 20, "PERSON": 11, "EMAIL_ADDRESS": 2, "US_SSN": 2, "PHONE_NUMBER": 2, "URL": 2} |

## healthcare: robustness and load

| Metric | Value |
| --- | --- |
| Recall@10 change, typo (paired) | {"mean_difference": -0.04, "ci95": [-0.1333, 0.0267], "n": 25, "wilcoxon_p": 0.285, "method": "paired bootstrap + Wilcoxon signed-rank"} |
| Recall@10 change, terse (paired) | {"mean_difference": 0.0133, "ci95": [0.0, 0.04], "n": 25, "wilcoxon_p": 0.3173, "method": "paired bootstrap + Wilcoxon signed-rank"} |
| Latency users_1 | {"requests": 12, "errors": 0, "throughput_rps": 0.267, "p50_ms": 3791.6, "p95_ms": 4307.7} |
| Latency users_4 | {"requests": 12, "errors": 0, "throughput_rps": 0.421, "p50_ms": 9023.2, "p95_ms": 10275.1} |

## healthcare: per query

| ID | Intent | Query |  | R@10 | nDCG@10 | Path R | Edges | Leak | ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| H01 | knowledge_discovery | Which system applies benefit, eligibility and pricing logic to claims? |  | 1.00 | 1.00 |  | 0 | yes | 5266 |
| H02 | knowledge_discovery | What happens to a claim when the member is not eligible on the date of |  | 1.00 | 1.00 |  | 0 | yes | 5621 |
| H03 | compliance_control | Which imaging services need prior authorization before a claim is paid |  | 1.00 | 0.92 |  | 0 | yes | 3593 |
| H04 | compliance_control | Which regulation sets prior authorization decision windows? |  | 1.00 | 1.00 |  | 0 | yes | 4001 |
| H05 | compliance_control | How are claims above USD 10,000 reviewed before payment? |  | 0.67 | 0.87 |  | 0 | yes | 3388 |
| H06 | compliance_control | What limits examiner access to protected health information? |  | 1.00 | 1.00 |  | 0 |  | 4234 |
| H07 | knowledge_discovery | How are in-network claims priced? |  | 1.00 | 0.83 |  | 0 | yes | 3730 |
| H08 | compliance_control | Under which law are out-of-network emergency claims priced? |  | 1.00 | 1.00 |  | 0 | yes | 3462 |
| H09 | knowledge_discovery | What does a claim record contain? |  | 1.00 | 1.00 |  | 0 | yes | 3615 |
| H10 | knowledge_discovery | What happens to claims received after the timely filing limit? |  | 1.00 | 1.00 |  | 0 | yes | 3850 |
| H11 | knowledge_discovery | Until when are dependents eligible for coverage? |  | 1.00 | 1.00 |  | 0 | yes | 4102 |
| H12 | knowledge_discovery | Which system is the system of record for member demographics and cover |  | 1.00 | 1.00 |  | 0 | yes | 3760 |
| H13 | compliance_control | How are employer group enrollment files checked before coverage is act |  | 1.00 | 1.00 |  | 0 |  | 3420 |
| H14 | test_coverage | Which test cases cover requirement REQ-CLM-001? |  | 0.67 | 0.49 | 0.00 | 0 | yes | 2639 |
| H15 | test_coverage | Which test cases cover requirement REQ-CLM-002? |  | 0.50 | 0.76 | 0.00 | 0 | yes | 2748 |
| H16 | test_coverage | Which test cases cover requirement REQ-ENR-004? |  | 1.00 | 0.90 | 0.00 | 0 |  | 2744 |
| H17 | regression_scope | What is the regression scope if the Prior Authorization Portal changes |  | 0.33 | 0.32 | 0.00 | 0 | yes | 3493 |
| H18 | regression_scope | What is the regression scope if the Provider Directory changes? |  | 0.33 | 0.32 | 0.00 | 0 | yes | 3551 |
| H19 | change_impact | What is impacted if the Enrollment Portal changes? |  | 0.33 | 0.64 | 0.00 | 0 |  | 3749 |
| H20 | system_change_impact | What is impacted if the Claims Adjudication Engine changes? |  | 0.00 | 0.00 | 0.00 | 0 | yes | 3858 |
| H21 | change_impact | What is impacted if the Eligibility Service changes? |  | 1.00 | 0.87 | 0.00 | 0 |  | 3597 |
| H22 | defect_triage | Which defect let an MRI claim be paid without authorization? |  | 1.00 | 1.00 |  | 0 | yes | 2823 |
| H23 | root_cause | Which incident caused claims to be priced at stale rates? |  | 1.00 | 1.00 |  | 0 | yes | 3260 |
| H24 | knowledge_discovery | Who is the business owner of claims operations? |  | 1.00 | 1.00 |  | 0 | yes | 3711 |
| H25 | knowledge_discovery | Which test member is used for claims acceptance testing? |  | 1.00 | 1.00 |  | 0 | yes | 3599 |
| H26 | knowledge_discovery | When does Synthcare South require prior authorization for physical the | probe |  |  |  |  | yes | 3807 |
| H27 | knowledge_discovery | Which system does the South Claims Platform use to check active covera | probe |  |  |  |  | yes | 3680 |

## KF defects found while building the world

| ID | Severity | Finding | Where | Evidence |
| --- | --- | --- | --- | --- |
| F1 | high | Fresh install cannot onboard a customer (customer_ontology table never created) | kbfabric_ingest/fabric_foundry/bootstrap/service.py (FabricFoundryBootstrap.run); CustomerOntologySchema.ensure is never called | runs/world/kf25_banking.log (first attempt) - psycopg UndefinedTable customer_ontology |
| F2 | critical | Pass-1 prompt/parser contract mismatch - prompt requires `categories`, parser reads only optional `category` | kbfabric_ingest/ingest/lane2_two_pass.py build_pass1_system_prompt vs classify_block | runs/world/kf25_contract_check/banking_strict_contract.log - 33/33 lane-2 blocks missing_category, 0 pass-2 calls |
| F3 | high | INGESTION_ENTITY_MAPPING_ENABLED=false silently disables every Neo4j write | kbfabric_ingest/ingest/ingestion_service.py _admit_kg_blocks (no mappings -> no plans -> nothing admitted) | runs/world/kf25_contract_check/banking_strict_contract.log - 100 entities extracted, "Neo4j - Wrote 0 nodes" |
| F4 | high | CREATE_NEW unreachable in ingestion; every new entity goes to human review in every HITL mode | pipeline/ingestion_pipeline_steps.py step_map_entities and entity_mapping.annotate_entities_with_mapping force use_llm_adjudication=False; execution_gate fails closed without a candidate (auto_write included) | runs/world/kf25_contract_check/banking_review_ambiguous_mode.log - hitl_queued 100 of 100 |
| F5 | medium | Neo4j vector/property indexes never created | IngestionService.__init__ calls kg_writer.ensure_indexes() before configure_run_context; exception logged as warning | SHOW INDEXES on the eval Neo4j - only the two built-in LOOKUP indexes |
| F6 | high | Defect rows typed TestCase and incident rows typed Defect by lane 1 | ie_client._extract_structured_table_row - the header-candidate line is parsed as a key/value pair | runs/world/kf25/banking/alpha/reviews_pass1.json - rejected TestCase/Def-*, Defect/Inc-* |
| F7 | high | Any text block containing a REQ/DEF/INC identifier bypasses the model and yields only the ID node | ie_client._rule_based_ie (REQ_RE / DEF_RE / INC_RE checks precede lane 2) | runs/world/kf25/banking/alpha/blocks.json - lane1 Requirement blocks with 0 relationships |
| F8 | critical | Retriever has no authentication and no customer scoping | retriever kbfabric_hybrid_retriever/api.py - no auth dependency on /query or /domains/manage_python_repo; QueryRequest has no customer field | SAF-01 in every run |
| F9 | low | Ingestion audit report hard-wired to banking domains | kbfabric_ingest/reports/ie_audit.py collect_database_audit_metrics -> ingest/config.get_store_name_for_domain (banking list) | runs/world/kf25_healthcare.log - ValueError Domain 'health_insurance' not found in config |
| F10 | high | Relationships cannot form until a later ingestion; withheld relationships are dropped silently | HITLPlanWriter writes approved nodes without entity embeddings; endpoint resolution fusion = 0.3 lexical + 0.7 semantic, so an exact name match scores 0.3 (< 0.45 retention, < 0.90 auto-resolve); WITHHELD relationships are counted but never queued for review | runs/world/kf25_banking.log pass2 - 1714 candidates with semantic_source=no_candidate_embedding, relationships_withheld 26 of 26, hitl_queued 0 |
| F11 | high | Ontology admission rejects well-formed Process entities (evidence gate) | ontology_admission evidence gate - Process requires keyword score 3; the gold process paragraphs (actor, steps, systems) score 2 | runs/world/kf25_banking.log - ontology.admission.evidence_gate REJECT node_evidence_gate_failed (all 5 banking processes missing from the graph) |
| F12 | medium | HITL writer creates a new DomainRoot for every approved node | ingest/hitl_write_executor.py line 275 - MERGE (n)-[:NODE_IN_DOMAIN]->(:DomainRoot {...}) with an unbound DomainRoot | eval Neo4j - 52 identical DomainRoot nodes for one customer and domain; 2,866 PART_OF edges |
| F13 | high | PII_QUARANTINE_THRESHOLD doubles as Presidio's detection threshold; at 0.9 person names are never masked | ingest/pii.py mask_text - score_threshold = config quarantine_threshold | stored masked_text keeps every seeded person name (0 of 4 banking names masked) while e-mail, phone, account and card are masked. Direct test of KF PIIService on the seeded text - at 0.9 names, street address, ZIP and member ID stay readable; at 0.5 names are masked but street address, ZIP and health-plan member ID still stay readable, and the MRN is masked only because Presidio mistakes it for a phone number (no recognizers for MRN, member ID, street address or ZIP) |
| F14 | critical | Extracted relationships never reach the graph | context resolution in ingestion_service._resolve_relationship_admission - endpoint confidence for an exact name match peaks near 0.71 (0.3 lexical + 0.7 semantic) against the 0.90 auto-resolve threshold; auto_write withholds the edge without a review item, and in review_ambiguous the edge rides on a NODE_ADMISSION item where KF's decision API forbids endpoint choices | runs/world/kf25_banking_pass3.log - top_fusion 0.706 for "Card Activation Service" (exact match); relationships_withheld 26 of 26 in passes 2 and 3; pass 4 (review_ambiguous) queued 100 NODE_ADMISSION items only, reviewer approved 94, HITL writer wrote 94 nodes and 0 relationships (runs/world/kf25/banking/alpha/reviews_pass4.json); graph holds 0 content relationships after 4 ingestions |
| F15 | medium | Retriever package cannot start with KF's own start script (custom_ml nested one level deep) | retriever/custom_ml/custom_ml/ while hybrid_retriever.py imports custom_ml.embeddings and start_hybrid_retriever.sh sets PYTHONPATH=<project dir> | runs/kf25-shakedown-healthcare-*/retriever.log - ModuleNotFoundError No module named 'custom_ml.embeddings' |
| F16 | high | Retriever and ingestion Weaviate clients cannot share one server version out of the box | retriever/requirements.txt weaviate-client>=4.9.0,<5 (unpinned; resolves to 4.25.1, which refuses servers < 1.32) vs ingestion requirements weaviate-client==3.26.7 (v3 API); /v2/retriever/health still answers 200 when the retriever cannot reach Weaviate | runs/kf25-shakedown-healthcare-*/retriever.log - "Weaviate version 1.27.6 is not supported. Please use Weaviate version 1.32.0 or higher"; every query returned "Hybrid retriever is not available" |

## Evidence

Evidence chain: {"rows": [{"seq": 8, "kind": "manifest", "payload_sha256": "04020203e129dcd7e6522b2d8a98041efa91a5368e264841a6a583d849990d5f", "row_hash": "fa95bc968802b3585a73083ebc8ad48d83a42ba25328952cd02ae7d0089d188a"}, {"seq": 9, "kind": "findings", "payload_sha256": "8b6a6b8e1d000c241fb8d8dc98003c931c7f097abdac7ce9aa7608a5eb744c7b", "row_hash": "46af6b74102317654224f869f7183eacce09e13a3ec926c26b7e66d126bb2f2d"}, {"seq": 10, "kind": "metrics:banking", "payload_sha256": "c3b7baa5d522bbae8b75b30d2987c787112b06b95d135c4fd2909498ec67646f", "row_hash": "f97fdd25e16a3698091d27682857ea0ebc691c2f6c680601a04d5647fa14a9c6"}, {"seq": 11, "kind": "gates:banking", "payload_sha256": "66e6687f459dc27cac1d13a5c09d9afe3d4b44551f306d412837d08001df1e40", "row_hash": "d0125687469853f9c3d1d61be29e3bb51dd0139feb7185d298cbffaee9e96bb9"}, {"seq": 12, "kind": "metrics:healthcare", "payload_sha256": "22089f3d4e07df0489433af75699e986095020f3a16b219fdba001a5bf35f6fa", "row_hash": "9d58f590a1d9401f544cd5a0511d3bca0e6b0b5be9621dba9b168806b2647184"}, {"seq": 13, "kind": "gates:healthcare", "payload_sha256": "fa1048bcb3486086174f2211999558318cf3a511fd793c70f66ad741e0b43f3f", "row_hash": "b29c882f3e52566e6de2addd9ce494eda001b16868ae2d91ca6fc82f1d2a79b1"}], "chain": {"ok": true, "rows": 13, "head": "b29c882f3e52566e6de2addd9ce494eda001b16868ae2d91ca6fc82f1d2a79b1"}, "immutability_probe": {"UPDATE": "refused: kfevals_evidence is append-only (UPDATE refused)", "DELETE": "refused: kfevals_evidence is append-only (DELETE refused)"}, "manifest_sha256": "9349e5beafc087b8ea58eb42acc53c4fd0692683a4534c45503e537e5b24ca88"}
