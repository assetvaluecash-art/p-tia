# Simulation of the v6 stack on Sriram's documents (first pass)

Method: 51 documents (13 attachments plus the demo corpus), 881 blocks, run through a model-run simulation with haiku agents. NEW = v6 policy, prompt, ontology (with ANCHORED_TO) and the v5 spine. OLD = frozen prompt and policy, for comparison. This is a simulation, not the real pipeline. No gold labels exist, so precision is not measured.

## Headline (NEW vs OLD)
| Measure | NEW | OLD |
|---|---|---|
| Nodes extracted | 1,830 | 3,598 |
| Nodes passing >0.90 | 1,163 (64%) | 682 (19%) |
| Confidence off the 4 bands | 0 | 3,071 (85%) |
| Id-type values that are a bare id | 0 of 803 | 1,597 of 2,041 |
| Anchor is a valid SubFunction (all / passing) | 1,231 / 811 | 2,888 / 570 (50 invalid names) |
| Anchored to Function only, or empty | 239 + 360 | 1 + 659 |
| Relationships | 690 | 2,153 |
| Relationships with allowed type triple and endpoints present | 687 of 690 | 2,091 of 2,153 |
| Relationships that also pass >0.90 | 153 | 44 |
| ANCHORED_TO edges derived (all / passing nodes) | 625 | 420 |

Reading: the NEW stack extracts about half as many nodes but about 1.7 times as many that clear the bar. It also removes the bare ids and the off-band confidences. OLD's raw volume is mostly low-confidence noise.

## What passed in the NEW first pass (1,163 nodes)
- By type: System 419, Rule 158, DataEntity 109, Actor 100, TestCase 78, Control 66, Requirement 64, UserStory 47, AcceptanceCriteria 39, Process 30, Regulation 26, FormCapture 14, Defect 8, Incident 5.
- By product line: Private Banking and Wealth 1,013; Securities Trading 56; Trade Finance 48; Business Banking 46. The attachments are mostly wealth documents, so wealth dominates.
- Passing nodes anchored to 31 distinct SubFunctions. Busiest: Client Risk Profiling 207, Product Suitability Assessment 103, Suitability Exceptions and Overrides 72, Wealth Client Onboarding 64, Portfolio Rebalancing 52.
- Function level: Suitability and Appropriateness 442, Wealth Advisory 205, Portfolio Management 118, Trade Finance 27, Business Lending and Cards 10, Order Management 7, Securities Brokerage 2.
- Spine coverage: SubFunctions touched = Wealth 22 of 51, Trade 5 of 34, Securities 3 of 55, Business Banking 1 of 9. Low coverage means the samples are narrow, not that the spine is wrong.
- Relationships passing and valid: USES 62, PERFORMS 56, INTEGRATES_WITH 18, PRODUCES 12, IMPACTS 4, GOVERNED_BY 1.

## Things to look at
1. Governance relationships are thin: only one GOVERNED_BY and no ENFORCED_BY or MITIGATES edge passes >0.90. Rule, Control and Regulation links sit at 0.75 because the text rarely states them outright. Real data may differ.
2. Process is the smallest id-bearing group (30 passing, against 544 extracted by OLD). OLD over-labelled narrated steps and rules as Process. The NEW decision procedure pushes them to Rule or Control. This needs a human spot-check against the documents.
3. The no-wording rule drops id-only references. System and Actor values need a descriptor from the same block. Both cut volume and may under-extract governance tables.
4. 360 NEW nodes have no anchor and 239 anchor only to a Function. They get no ANCHORED_TO edge, which is the intended behaviour but means about a third of the output is unanchored.
5. 5 of 133 NEW tasks first came back in the wrong schema. They were rerun with an explicit schema. Real pipeline code would validate this.

## Caveats
Haiku stands in for the real model. Some agents skimmed the long NEW prompt. The MSME spreadsheet was sampled. No gold labels, so these are rates of conformance, not accuracy. An independent judge sample is the next step if you want a precision number.

Files: results/nodes_NEW.jsonl, edges_NEW.jsonl, anchored_to_NEW.jsonl (and OLD equivalents), results/summary.json, out/ (raw model answers), analyze_sim.py.
