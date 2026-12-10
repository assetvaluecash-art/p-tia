# Pulse extraction policy v6: change log, bands, procedure, coverage, contradictions

Files in this folder (nothing in `baseline_frozen/` or `spine_v5/` was touched):

| File | What it is |
|---|---|
| `extraction_policy_v6.yaml` | The policy. Same top-level keys, node types, block categories, relationship types, `maps_to_node` values and placeholders as the frozen policy. Parses with `yaml.safe_load`. |
| `prompts_v6.py` | Same `SYSTEM_PROMPTS` structure. `ie_text` keeps `{ontology_context}`, `{classification_tree}`, `{formatted_examples}`; `ie_vision` keeps `{domain}`, `{ontology_context}`. |
| `check_policy_v6.py` | Mechanical checks (run `python3 -I check_policy_v6.py [--matrix]`). Currently 0 errors (the per-finding tables are in 6b and 6c). |
| `example_tags_v6.json` | Side file used only by the checker: domain, mixed flag and the reason for every non-0.95 band, per example. Not part of the policy format. |
| `build_policy_v6.py`, `src/` | Source of the YAML (examples are written once in `src/ex_*.py`; repeated wording lives once in `src/text.py`, so descriptions and examples cannot drift apart). Re-run `python3 -I build_policy_v6.py` after editing. |

## 1. Change log

Against the frozen policy and the v5 draft:

1. **Identifier rule (requirement a).** Every identifier-bearing node type (Requirement, Process, Rule, Control, UserStory, AcceptanceCriteria, TestCase, Defect, Incident, and form or report ids) now has `value` = identifier + one space + a 3 to 14 word description. Bare ids, `ID: text`, `ID - text` and `[ID] text` are wrong. The old rule "`value` must remain the stable identifier" is removed everywhere (10 places). The system prompt has a NODE NAMES section with a right/wrong list and a before/after pair; `ie_vision` has the same rule. Each id-bearing type has five id anti-examples. A referenced id with no wording at all gets no entity and no relationship (kept in `extracted_knowledge`). Relationship `from_value`/`to_value` must repeat the entity value strings exactly.
2. **Four confidence bands (requirement b).** 0.95 / 0.75 / 0.55 / 0.30, defined in the prompt, in every node description (tests per type), and in every block category description (block-level tests). All node examples (now 181, see 6c) and the 17 relationship-type examples were rewritten to those bands. The relationship-type examples carry no confidence key (frozen keys only, see 6c R1-35). Relationship confidence may not exceed the weaker endpoint (checked mechanically).
3. **Decision procedure and contrast pairs (requirement d).** Ordered Q0 to Q5 plus eight tie-breakers (a to h), written once and inserted into the Requirement, Process, Rule, Control and Regulation descriptions, with the relevant contrast pairs. A short version is in the system prompt. Every anti-example for those types names the correct alternative type (Q number).
4. **Coverage (requirement c).** 181 node examples across 14 required domains plus every spine product line (matrix below), 21 mixed passages (every node type with examples has at least one; 2 each for Requirement, Process, Rule, Control, Regulation, System, DataEntity), plus 18 text examples for TechnicalOps, Reference, Diagram, Narrative. Block category `examples` are generated from the same texts as the node examples, so a category and its node cannot disagree. Retail lending, mortgages and corporate lending together account for 4 of the 181 node examples. Every product line has at least one example whose spine_node is one of its own Functions or SubFunctions (checked, not only tagged).
5. **Examples that conflicted with the procedure were removed or rewritten** (section 6): the pricing-override Rule, the CET1 Rule, the KYC gate as a Rule-like Control, the bare-id Requirement/Control references, the invalid `block_category: DataEntity` (v5), the Requirement-to-Regulation link, the batch-job PRODUCES example, and others.
6. **TechnicalSpec** examples are now real interface or data specifications (API catalogues, FIX specification, data dictionary). In the frozen policy they were copies of the TechnicalSystem examples.
7. **Process values may not equal a Function or SubFunction name.** The v5 anti-example listed names that are not in the spine (EMI Calculation, Eligibility Check, NAB Classification, Disbursement); it now cites real spine names and the checker enforces it.
8. **Spine anchoring kept as in v5:** the SPINE ANCHORING block in the prompt, the five anchoring anti-examples on Requirement, Process, Rule, Control, System and DataEntity, and the v5 ProductLine/Function/SubFunction descriptions. New: leave `spine_node` empty when a passage spans Functions that park in different places (13 of the 14 mixed passages do this, with the reason in the sidecar; the wealth and compliance Requirement passage anchors to its shared SubFunction).
9. **Relationship examples** (17) were rewritten with id+description values, across domains, with a band. COMPLIANT_WITH is back to Process to Regulation as in the frozen `model.yaml`; no example uses a triple that the frozen model forbids (checked).
10. Kept unchanged: `evidence_gate` and `reject_names`, name patterns for non-id types, `System` description, DomainRoot, frozen block category list and mappings.

## 2. Confidence bands

Only these four numbers are allowed in the policy (examples, anti-examples, descriptions). The prompts name 0.9, 0.85, 0.8 and 0.7 only as numbers the model must not use.

| Band | Name | Meaning | Used for |
|---|---|---|---|
| 0.95 | EXPLICIT | The source states it and every test for that type is met by words in the block. | Passes extraction |
| 0.75 | PROBABLE | Type is right but one test is missing (name composed by the model, no owner or evidence, obligation on the bank not the solution, code without title). | Review |
| 0.55 | PLAUSIBLE | Two readings equally possible, or only named in passing. | Review |
| 0.30 | WEAK | Guess from topic or from context outside the block. | Review, usually rejected |

Rules stated to the model: pick the band by checking the tests, never average; when in doubt take the lower band; do not lift a band to push an item through; a relationship is never higher than its weaker endpoint and is 0.75 or lower when the relation is implied rather than stated; block confidence uses the same bands. `spine_node` carries no number: fill it only when the capability's business object is named and no other parking rule claims it, otherwise leave it empty.

Tests per node type (the 0.95 column is what must be present in the source text). The table is generated from `src/text.py`.

| Node type | 0.95 (passes) | 0.75 (review) | 0.55 (review) | 0.30 (review) |
|---|---|---|---|---|
| Requirement | explicit shall/must/will/should be able to (or a present-tense 'the system does X' in a requirements section) whose subject is the solution, a concrete behaviour or measure, and an identifier with its wording or a place in a requirements list; also a requirement cited by id and title in an explicit Requirement, Parent or Violates field of a test, criterion or defect. | clear obligation but on the bank or its staff, or a requirements section with no modal verb, or a shall-sentence with no id outside a requirements list. | desired capability, nice to have, 'support for X' without obligation wording. | an aspiration with no obligation verb, measure or subject (emit rarely). |
| Process | the process name appears in the text as an activity (verbatim or trivially inflected) and the text gives two or more ordered steps by named actors or systems, or another statement in the block acts on that named activity (a requirement, control, defect or incident). | the name is composed by you from a verb or a payment or product type, or only one step or the set-up of the process is described (a Process from single-step text is allowed at this band). | named with no steps, actors or outcome. | an activity word with no object or context, inferred. |
| Rule | explicit condition and explicit consequence about a business object (account, payment, customer, exposure) with the thresholds or values given. | the condition or the consequence is only implied (an allocation order, a tier table without a trigger). | direction without a testable condition or defined consequence (the only band where a part of the Rule may be missing). | a sentence that only hints at a decision, with no condition and no consequence. |
| Control | a standing safeguard that the source calls a control, check, gate, approval, reconciliation or screening (or whose risk it names), with a named mechanism and an owner (role, team or system) or evidence (log, sign-off, report). | a clear standing safeguard with a named mechanism but no owner and no evidence. | a check or approval inside a narrated flow that could equally be a Process step. | oversight hinted at in a sentence with no mechanism, owner or evidence. |
| Regulation | an external instrument named in words ('Basel III', 'Market Abuse Regulation (EU) 596/2014', 'MiFID II Directive 2014/65/EU'), an acronym with its title, or an official sanctions list named in words ('OFAC SDN List'). | an acronym or code alone with no title or subject in the block ('GDPR', 'UCP 600', 'CRR'). | an external body or kind of instrument is mentioned but no instrument is identified. | 'regulatory requirements' in general. |
| FormCapture | form or screen title stated and three or more field labels listed. | form named but no fields, or fields listed without a title. | screen mentioned inside a step or sentence only. | UI inferred. |
| UserStory | role and goal both explicit in 'As a ... I want ...' form (with an id or a short title). | role and goal present but not in story form, or an id with no role. | epic or theme. | feature wish with no role or goal. |
| AcceptanceCriteria | Given/When/Then or an explicit acceptance label, an identifier, and a parent requirement or story identifiable in the block. | testable condition without an id or without an identifiable parent. | condition not clearly testable. | inferred. |
| TestCase | test id and title, at least one step and an expected result. | steps and expected result but no id, or id and title but no expected result. | scenario title only. | inferred from a requirement. |
| Defect | defect id, title and a statement of unintended behaviour or expected versus actual. | unintended behaviour stated with no id. | a vague issue mention. | inferred. |
| Incident | incident id, a production event and at least one of time, affected service or impact. | production event described with no id. | an incident mentioned in passing. | inferred. |
| System | proper product, platform, gateway or component name written as a name in the text (Murex, SWIFT Gateway, PayHub, CaseFlow). | lower-case role descriptor ('the issuer host', 'the core ledger') or an abbreviation whose meaning is clear. | a network, vendor or category only. | a generic word. |
| DataEntity | a named record, report, register or master object whose content, fields or production the text describes. | a named object with no content described. | a generic data word ('customer data'). | a field or attribute. |
| Actor | a role or team named and shown carrying out an action in the text. | a role or team named as the party that will handle or decide next, without a performed action ('the case goes to Compliance'). | a department named only as owner or as an informed party, with nothing to handle ('Operations will be informed'). | 'user' or an individual person. |
| System, Actor value | name + one space + 1 to 4 word role descriptor taken from words in the same block (rule a applies to id-bearing types, System and Actor; Regulation, DataEntity and FormCapture values are names as written, see 6c R2-02) | | | |

Block categories repeat a one-line block-level version of the same tests in their descriptions.

**Pass threshold: CONFIRMED by the owner.** An item passes when `confidence > 0.90`, which with these bands means only the 0.95 band passes; 0.75, 0.55 and 0.30 exist for review. Any cut-off above 0.75 and below 0.95 gives the same result. No policy change is needed if the cut-off moves.

Band usage in the examples (entities only): 0.95: 206, 0.75: 119, 0.55: 54, 0.30: 8, so 53% of example entities are at 0.95 (was 78%). Entities and relationships together: 0.95: 247, 0.75: 188, 0.55: 59, 0.30: 8.

## 3. Decision procedure

Written once in `src/text.py` and inserted unchanged into five descriptions.

* **Q0** An artifact record of its own type (user story, Given/When/Then criterion, test case, defect, incident, form with fields) keeps that type; Q2 to Q5 are not applied to its text.
* **Q1** Every external named instrument (law, regulation, supervisory circular, scheme rulebook, published standard, official sanctions list) is extracted as **Regulation**. This does not end the procedure.
* Then for each statement in the bank's own wording, first YES wins:
  * **Q2** Subject is the solution (system, platform, app, service, API, product) with shall, must, will, should be able to (present tense counts inside a requirements or specification section), or a measurable quality of it: **Requirement**.
  * **Q3** Standing safeguard written as a general statement (only after, cannot, every), shown as a named mechanism with an owner or evidence, or called a control by the source: **Control** (0.75 when the mechanism is clear but owner and evidence are missing). An approval narrated as one step of a flow is Q4.
  * **Q4** Two or more ordered steps by named actors or systems, with a trigger or outcome, narrated in sequence: **Process**.
  * **Q5** Business condition and consequence about a business object, not about the solution: **Rule**.
  * Otherwise no entity.
* **Tie-breakers:** (a) wording decides, not topic; (b) one primary entity from Q2 to Q5 per statement, with instruments and named systems, actors, data and processes as extra entities; (c) a Requirement that mentions a control stays a Requirement, extract the Control only if stated separately, link IMPACTS; (d) internal policies are not Regulation, classify their clauses; (e) a step in a narrated flow stays in the Process unless stated as a standing safeguard or called a control, then Control MITIGATES Process; (f) a concrete measurable constraint on the bank inside a requirements section is a Requirement at 0.75, compliance with a named instrument gives only the Regulation, a bare threshold gives no Rule; (g) an IF branch inside a process narrative stays in the Process; (h) one condition-consequence per Rule.

Contrast pairs (same content, different wording, different type):

| Wording | Type | Why |
|---|---|---|
| The platform shall screen every outbound payment against the sanctions list before release. | Requirement | Q2, the platform is the subject |
| Payments Compliance screens every outbound payment against the sanctions list before release and records the decision in the case system. | Control | Q3, mechanism, owner, evidence |
| The system shall stop interest accrual when an account reaches 90 days past due. | Requirement | Q2 |
| Interest accrual stops when an account reaches 90 days past due. | Rule | Q5, the account is the subject |
| A payment above GBP 50,000 is classed as High Value. | Rule | Q5, classification, no safeguard, owner or evidence |
| A payment above GBP 50,000 is released only after a second authoriser approves it, and the approval is logged. | Control | Q3 |
| The maker keys the payment, the checker approves it and the system releases it. | Process | Q4, nothing is called a control |
| Maker-checker control: payments above the limit are released only after a second authoriser approves them. | Control | Q3 |
| The relationship manager captures the application, the system validates it and the approver releases the credit. | Process | Q4 |
| The system shall capture the application, validate it and route it to an approver. | Requirement | Q2 comes first |
| An exposure above 25% of Tier 1 capital is a limit breach. | Rule | Q5 |
| An exposure above 25% of Tier 1 capital breaches the large exposure limit of the Capital Requirements Regulation (EU) 575/2013. | Rule + Regulation | Q5, plus Q1 for the named instrument, linked ENFORCED_BY |
| Staff must follow the Group Anti-Bribery Policy. | none | internal policy is not Regulation |
| Staff must follow the UK Bribery Act 2010. | Regulation | Q1 |

## 4. Coverage matrix (node examples by domain tag)

The 14 required domains come first, then extra tags (securities_trading, commercial_cards, corporate_lending, lending, nonfinancial_risk, investment_banking, retail_investments, retail_channels) so that every product line in the spine has at least one example that is tagged and anchored (spine_node inside that product line; checked). Counts of node-type examples per domain tag (a mixed passage counts once in each of its domains, and once in the `mixed` column). Generated by `check_policy_v6.py --matrix`.

| node type | retail_accounts | cards | payments | corporate_cash | trade_finance | treasury_markets | securities_services | funds | wealth | credit_risk | market_liquidity_risk | financial_crime | compliance | finance_reporting | commercial_cards | corporate_lending | investment_banking | lending | nonfinancial_risk | retail_channels | retail_investments | securities_trading | mixed | total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Requirement | 1 | 1 | 2 | 1 | 1 | 1 | 2 | 1 | 2 | 1 | 1 | 1 | 1 | 2 | 1 | . | 1 | . | 1 | . | 1 | . | 2 | 19 |
| Process | 2 | 1 | 2 | 2 | 1 | 2 | 1 | 1 | 2 | 1 | 1 | 1 | 1 | 2 | 1 | . | 1 | . | 1 | . | 1 | . | 2 | 22 |
| Rule | 2 | 3 | 2 | 1 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 1 | 1 | 1 | 1 | . | . | . | . | . | . | 2 | 22 |
| Control | 1 | 1 | 3 | 2 | 1 | 1 | 1 | 1 | 1 | 1 | . | 2 | 1 | 2 | . | . | . | . | 2 | . | 1 | 1 | 2 | 20 |
| Regulation | 1 | 2 | 2 | 2 | 3 | 1 | 1 | 2 | 1 | 1 | 1 | 2 | 1 | 1 | 1 | . | 1 | . | 1 | . | 1 | 1 | 2 | 23 |
| FormCapture | 3 | . | 1 | . | 1 | . | . | 1 | 1 | . | . | 1 | . | . | 1 | . | . | . | . | . | . | . | 1 | 8 |
| UserStory | . | 1 | . | 1 | . | . | 1 | 1 | 1 | . | . | 1 | 1 | . | 1 | . | 1 | . | . | . | 1 | . | 1 | 9 |
| AcceptanceCriteria | 1 | 1 | . | . | 1 | . | . | 1 | . | . | 1 | . | 1 | . | . | . | . | . | . | . | 2 | . | 1 | 7 |
| TestCase | . | 1 | 2 | 1 | . | 1 | 1 | . | . | . | . | . | . | 2 | . | 1 | . | . | . | . | . | . | 1 | 8 |
| Defect | . | 1 | 1 | . | 2 | 1 | . | 1 | 1 | . | . | 1 | . | 1 | . | . | . | . | . | . | . | . | 1 | 8 |
| Incident | . | . | 2 | . | . | . | 1 | 2 | . | . | . | . | . | . | 1 | . | . | . | . | 1 | . | . | 1 | 6 |
| System | . | . | 2 | . | 1 | 2 | . | . | 1 | . | . | 1 | . | 1 | 1 | . | . | 1 | . | . | 1 | 1 | 2 | 10 |
| DataEntity | . | 1 | 1 | . | . | 1 | 1 | 1 | 1 | 1 | . | 1 | . | 1 | . | . | 1 | 1 | 1 | . | . | 1 | 2 | 11 |
| Actor | . | . | 1 | 1 | . | . | . | 1 | 1 | . | . | 2 | 1 | 1 | 1 | . | . | . | . | . | . | . | 1 | 8 |
WARN  Requirement[10]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Requirement[11]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Requirement[14]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Requirement[15]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Requirement[16]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Requirement[17]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Requirement[18]: no 0.95 entity of type Requirement (band-teaching example)
WARN  Process[15]: no 0.95 entity of type Process (band-teaching example)
WARN  Process[16]: no 0.95 entity of type Process (band-teaching example)
WARN  Process[17]: no 0.95 entity of type Process (band-teaching example)
WARN  Process[18]: no 0.95 entity of type Process (band-teaching example)
WARN  Process[19]: no 0.95 entity of type Process (band-teaching example)
WARN  Process[20]: no 0.95 entity of type Process (band-teaching example)
WARN  Process[21]: no 0.95 entity of type Process (band-teaching example)
WARN  Rule[11]: no 0.95 entity of type Rule (band-teaching example)
WARN  Rule[12]: no 0.95 entity of type Rule (band-teaching example)
WARN  Rule[17]: no 0.95 entity of type Rule (band-teaching example)
WARN  Rule[18]: no 0.95 entity of type Rule (band-teaching example)
WARN  Rule[19]: no 0.95 entity of type Rule (band-teaching example)
WARN  Rule[20]: no 0.95 entity of type Rule (band-teaching example)
WARN  Rule[21]: no 0.95 entity of type Rule (band-teaching example)
WARN  Control[14]: no 0.95 entity of type Control (band-teaching example)
WARN  Control[15]: no 0.95 entity of type Control (band-teaching example)
WARN  Control[16]: no 0.95 entity of type Control (band-teaching example)
WARN  Control[17]: no 0.95 entity of type Control (band-teaching example)
WARN  Control[18]: no 0.95 entity of type Control (band-teaching example)
WARN  Control[19]: no 0.95 entity of type Control (band-teaching example)
WARN  Regulation[12]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[13]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[17]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[18]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[19]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[20]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[21]: no 0.95 entity of type Regulation (band-teaching example)
WARN  Regulation[22]: no 0.95 entity of type Regulation (band-teaching example)
WARN  FormCapture[5]: no 0.95 entity of type FormCapture (band-teaching example)
WARN  FormCapture[7]: no 0.95 entity of type FormCapture (band-teaching example)
WARN  UserStory[5]: no 0.95 entity of type UserStory (band-teaching example)
WARN  UserStory[7]: no 0.95 entity of type UserStory (band-teaching example)
WARN  UserStory[8]: no 0.95 entity of type UserStory (band-teaching example)
WARN  AcceptanceCriteria[4]: no 0.95 entity of type AcceptanceCriteria (band-teaching example)
WARN  AcceptanceCriteria[6]: no 0.95 entity of type AcceptanceCriteria (band-teaching example)
WARN  TestCase[4]: no 0.95 entity of type TestCase (band-teaching example)
WARN  TestCase[6]: no 0.95 entity of type TestCase (band-teaching example)
WARN  TestCase[7]: no 0.95 entity of type TestCase (band-teaching example)
WARN  Defect[4]: no 0.95 entity of type Defect (band-teaching example)
WARN  Defect[6]: no 0.95 entity of type Defect (band-teaching example)
WARN  Defect[7]: no 0.95 entity of type Defect (band-teaching example)
WARN  Incident[5]: no 0.95 entity of type Incident (band-teaching example)
WARN  System[7]: no 0.95 entity of type System (band-teaching example)
WARN  System[8]: no 0.95 entity of type System (band-teaching example)
WARN  System[9]: no 0.95 entity of type System (band-teaching example)
WARN  DataEntity[8]: no 0.95 entity of type DataEntity (band-teaching example)
WARN  DataEntity[9]: no 0.95 entity of type DataEntity (band-teaching example)
WARN  DataEntity[10]: no 0.95 entity of type DataEntity (band-teaching example)
WARN  Actor[6]: no 0.95 entity of type Actor (band-teaching example)
WARN  Actor[7]: no 0.95 entity of type Actor (band-teaching example)
WARN  /node_types[5]/anti_examples[22]: quoted snippet also appears in example text (Regulation/Regulation): 'SEPA Instant Credit Transfer Scheme Rulebook'
WARN  /node_types[6]/anti_examples[6]: quoted snippet also appears in example text (Rule/Rule): 'larger exposures to weaker borrowers should receive closer r'
WARN  /node_types[9]/anti_examples[3]: quoted snippet also appears in example text (FormCapture/FormCapture): 'the agent goes to the Customer Search screen'
WARN  /node_types[10]/anti_examples[8]: quoted snippet also appears in example text (UserStory/UserStory): 'As a fraud analyst I want an alert to show the payee account'
WARN  /block_categories[1]/anti_examples[22]: quoted snippet also appears in example text (Regulation/Regulation): 'SEPA Instant Credit Transfer Scheme Rulebook'
WARN  /block_categories[2]/anti_examples[6]: quoted snippet also appears in example text (Rule/Rule): 'larger exposures to weaker borrowers should receive closer r'
WARN  /block_categories[8]/anti_examples[8]: quoted snippet also appears in example text (UserStory/UserStory): 'As a fraud analyst I want an alert to show the payee account'
WARN  /block_categories[15]/anti_examples[3]: quoted snippet also appears in example text (FormCapture/FormCapture): 'the agent goes to the Customer Search screen'

Block categories: every category has at least 3 examples spread over at least 3 domains (checked). TechnicalOps, Reference, Diagram and Narrative have 4 or 5 text examples each.

## 5. What the checker verifies

No bare identifier as any example value (regex, plus 3 to 14 words after an id, no colon form); every confidence in the band set (examples, relationships, and any decimal in any description or anti-example); every `spine_node` exists in `state_tree.tsv` and agrees with the tagged domain; both prompts format with all four placeholders; the bands and the id rule appear in `ie_text` and `ie_vision`; relationship endpoints exist in the same example, triples are allowed by the frozen `model.yaml`, and confidence does not exceed the weaker endpoint; descriptions are verbatim from `block_text`; 0.95 entities are grounded in the text (at least 60% of value words present, id present); Process examples pass an approximation of the evidence gate and contain no exclusion keyword; Process values never equal a spine name; coverage counts per node type and domain, mixed passages, band usage; old frozen identifier rules cannot reappear.

## 6. Contradictions found and how each was resolved

Quotes are from `baseline_frozen/extraction_policy.yaml` (F) and `spine_v5/pulse_fit/extraction_policy_v5.yaml` (v5).

1. **Identifier as value vs identifier plus description.** F Requirement anti-example: "`value` must remain the stable identifier used for graph linking (e.g. FR-04)" and F name pattern "ID when present in source (FR-xx, REQ-xxx)", with the same rule repeated for UserStory, AcceptanceCriteria, TestCase, Defect, Incident; F/v5 prompt: "Preserve identifiers and titles in value." against the owner's rule that value is id + description. Resolved in favour of the owner: rule, name patterns, anti-examples and prompt rewritten; graph linking now relies on the exact id+description string repeated in relationships.
2. **Bare ids inside examples.** F AcceptanceCriteria example creates Requirement `FR-04` with no description, and F anti-example says "leave description empty on that reference"; F TestCase example creates Requirement `DEL_CL_RTM_001`; F FormCapture example creates Control `CTRL-KYC-001`. Resolved: an id with no wording gets no entity; with wording it takes the form id + description (examples now supply the parent wording).
3. **Same id as two types.** F Defect example types `USR-365` as Requirement ("Linked: USR-365") while F IMPLEMENTS example says "User story USR-365 implements the EMI schedule generation requirement FR-04", and the F UserStory name pattern lists `USR-xxx`. Resolved: example removed; new defect examples cite requirement ids with their wording.
4. **Requirement example vs Rule anti-example.** F Requirement example: "The system must validate that collateral value exceeds 120% of loan amount before approval can proceed" (it states a consequence) against F Rule anti-example "Do NOT extract threshold constraints as Rule when no consequence is stated — collateral must exceed 120% is a Requirement not a Rule". Resolved by Q2: the system is the subject, so it is a Requirement; the anti-example now says so and covers the three wordings.
5. **Rule needs condition and consequence, but examples had neither.** F Rule description: "BOTH condition AND consequence must be stated"; F Rule example: "Repayment priority follows: Interest → Charges → Tax → Principal" extracted as Rule at 0.9. Resolved: kept only as a 0.75 band example (implied condition) in the cards domain.
6. **Threshold without consequence extracted as Rule.** F Rule description: "Threshold constraints without a stated consequence are Requirements not Rules"; F Regulation example extracts Rule "CET1 Minimum 8% Plus Conservation Buffer" from "maintains a minimum CET1 ratio of 8%". Resolved: the Rule was dropped from the Regulation example; Rule examples now carry a stated consequence.
7. **Pricing override sentence.** F Rule example: "If a pricing override is submitted, the user must provide documented justification, and the system must log user ID, timestamp, old rate, new rate, and reason" classified Rule, but "the system must log" is an obligation on the system (Q2) and the justification and log are Control evidence (Q3). Resolved: removed; no sentence of that mixed form remains in the examples.
8. **Control vs Rule vs Requirement for the same content.** v5 Requirement example: "FR-31: The platform shall screen every outbound payment against sanctions and fraud rules" (Requirement) against F Control example: "Real-time sanctions screening must execute on all outbound payments above $5,000" (Control), and F Control example "KYC completion gate: No account can be activated until KYC verification status = COMPLETE" which satisfies the F Rule definition (condition and consequence) and is separated from a Rule only by the word control. Also F Control description "Distinct from Rule (which states the logic)" gave no test. Resolved: Q2 (subject is the solution), Q3 (named mechanism with owner or evidence, or self-labelled), Q5, plus contrast pairs and anti-examples naming the right type.
9. **Internal policy.** F Regulation anti-example: "Do NOT extract internal policies as Regulation — those are Rules" against F Rule anti-example "Do NOT extract narrative descriptions of policy background as Rule". Resolved: an internal policy is neither; its individual clauses are classified by Q2 to Q5 (tie-breaker d).
10. **Regulation direction.** F Regulation description: "These are external to the bank and enforce Controls" against the relationship ENFORCED_BY (Control or Rule "is enforced by" Regulation). Resolved: description reworded; ENFORCED_BY description now says when 0.95 applies.
11. **Batch job as Process source.** F PRODUCES example: "The batch job generates the portfolio outstanding report" (from `Regulatory Reporting Batch`) against F Process anti-example "Do NOT extract scheduled batch jobs, cron tasks, or automated events as Process — classify as TechnicalOps" and the evidence-gate exclusion keywords (`batch`, `scheduled job`). Resolved: PRODUCES example replaced by Month-End Close to Trial Balance; an anti-example added to PRODUCES.
12. **Stale spine names in an anti-example.** F/v5 Process anti-example: "EMI Calculation, Eligibility Check, Disbursement, NAB Classification, Repayment Processing are pre-seeded SubFunction nodes"; only Repayment Processing exists in `state_tree.tsv`. Also F Rule example used `spine_node: Interest Accrual` and entity Process `Interest Accrual` (same string). Resolved: anti-example rewritten with real spine names; checker rejects a Process value equal to any spine name.
13. **Process vs Requirement.** F Process description requires "concrete operational steps" but F Requirement example 1 ("FR-04 ... auto-generate a repayment schedule ... upon loan booking") also extracts Processes `Loan Booking` and `EMI Schedule Generation` at 0.9 and 0.85 with no steps. Resolved: a process named only as the target of another statement is 0.95 only if the name appears as an activity; composed names are 0.75.
14. **TechnicalSpec examples.** F TechnicalSpec description: "A machine-readable or otherwise explicit interface contract, schema, or endpoint definition" while its first example is the PayHub/Temenos integration paragraph (identical to TechnicalSystem). Resolved: new TechnicalSpec examples (API catalogue, REST endpoints, FIX interface, data dictionaries).
15. **Invalid block category in v5 examples.** v5 DataEntity example used `block_category: DataEntity` and a System example used `block_category: System`; neither is a block category. Resolved: data-dictionary examples use TechnicalSpec; every example category is checked against the category list.
16. **Requirement-to-Regulation link.** v5 COMPLIANT_WITH example: "FR-77 applies strong customer authentication ... as required by PSD2" (Requirement to Regulation) against F `model.yaml` (COMPLIANT_WITH is Process to Regulation only; the widening is only in `model_v5_proposed.yaml`) and F COMPLIANT_WITH description "Process must comply". Resolved: example reverted; anti-example added; checker uses the frozen triples. See open question 5.
17. **Department as Actor.** F Actor anti-example: "Do NOT extract department names as Actor unless they represent a specific role" against the v5 runtime-test gold entity `Fraud Ops` as Actor. Resolved: a team that performs a step is an Actor (0.95); a department that only receives information or owns a document is 0.55.
18. **System description.** F System description lists "Payment Hub", "Core Banking System", "Statement Generation System" as valid and also says "NOT generic module references without a product name". Not rewritten (frozen text kept); the band test now separates capitalised names (0.95) from lower-case descriptors (0.75). See open question 6.

## 6b. Second review (FOUR_EYE_REVIEW_V6, 36 findings) and what was done

Every finding was addressed; the checker now enforces the mechanical ones.

| Finding | Resolution |
|---|---|
| FE6-01 System and Actor values were bare names | Owner rule (a) applies to id-bearing types, System and Actor (the claim 'every node type' was wrong, corrected in round 2, see 6c R2-02): System and Actor values are name + one space + 1 to 4 word descriptor (`PayHub payments platform`, `Back-Office Clerk account closure checks`). Value rule in the two descriptions, name patterns, anti-examples ("Do NOT use a bare product name") and prompt. Checker: at least 3 words, name known, never a spine name. |
| FE6-02 about 220 entities had no description | Every example entity now has a description copied verbatim from the block; checker requires it. Prompt says what description is (supporting source wording, no metadata, no id). |
| FE6-03, 04, 09 Q3 vs tie-breaker (e), Process pair, Control examples | Q3 now covers a standing safeguard written as a general statement (only after, cannot, every) with mechanism and owner or evidence, or self-called a control. A narrated sequence in which someone approves one item is Q4. Tie-breaker (e), the contrast pair, Control anti-example and the prompt use the same wording. Q2 accepts present-tense 'the system does X' inside a requirements or specification section. |
| FE6-05, 16 0.30 headings, global vs per-type band meanings | Per-type 0.30 definitions no longer describe headings, background prose or states (anti-examples forbid them); the prompt says never emit headings. Global 0.55 and 0.30 meanings rewritten to cover the per-type meanings (weak evidence or wish; only a hint). The Control 0.30 example is now a sentence, not a heading. |
| FE6-06 over-banded Requirements | PayHub 10-second sentence (no id, no list) is 0.75. Parent Requirements cited by id and title in a Requirement, Parent or Violates field of a test, criterion or defect are 0.95 by an explicit clause in the Requirement band, so traceability links can pass. |
| FE6-07 one statement one entity vs Q1 | Tie-breaker (b) and prompt: one primary entity from Q2 to Q5; instruments and named systems, actors, data and processes are extra entities. |
| FE6-08 Control 0.75 without owner or evidence | Q3 states it: a clear standing safeguard with a named mechanism but no owner or evidence is Control at 0.75. |
| FE6-10 bank obligations | Tie-breaker (f) narrowed to concrete measurable constraints in a requirements section; compliance with a named instrument gives only the Regulation; Rule anti-example aligned. |
| FE6-11 Rule 0.55 vs definition | Definition says 0.55 and 0.30 are the only bands where a part may be missing. |
| FE6-12, 13 Rule pair and Rule examples with two readings | Pair now 'classed as High Value'; NAV and suitability Rule examples rewritten as classifications with one reading; Actor threshold changed to GBP 75,000. |
| FE6-14 Incident RTGS system band | System and link set to 0.75. A checker rule requires a 0.95 System name to appear written as a name (case-sensitive) in the text. |
| FE6-15 Actor bands | Description and band agree: owner or informed party is 0.55 at most; handler or decider named passively is 0.75. The dashboard 'user' example is categorised Requirement. |
| FE6-17 relationship examples | Relationship-type examples now use 0.95, 0.75 and 0.55 consistently with their endpoints; checker requires at least 3 distinct bands. Endpoint-cap breaches cannot occur (builder caps, checker verifies). |
| FE6-18, 19 PART_OF and GOVERNED_BY/MITIGATES | PART_OF example is an extracted Process to a Function, with an anti-example against spine-to-spine edges. MITIGATES (control is the subject) and GOVERNED_BY (process is the subject) are separated, never both for one pair. |
| FE6-20 anchoring anti-example vs examples | SEPA Instant rulebook example anchors to Payment Scheme and Clearing Participation; ISO 20022 camt.052 example has no anchor; pain.002 example anchors to Payments Processing. |
| FE6-21 OFAC | Regulation now includes official sanctions lists; OFAC is a body (anti-example), the SDN List is the instrument; Rule anti-example reworded. |
| FE6-22 acronym rule | Name in words is 0.95; acronym or code alone is 0.75; description list shows names with titles. |
| FE6-23 sweep 17:00 vs 18:00, MT700 vs MT707 | Both aligned (17:00; MT707). |
| FE6-24 mixed passages and product lines | One mixed passage added for each of FormCapture, UserStory, AcceptanceCriteria, TestCase, Defect, Incident, Actor; Corporate Lending, Commercial Cards and Merchant Services, Investment Banking and Retail Investments now have examples; matrix header and counts regenerated by script; checker requires a mixed passage per type and an example per product line. |
| FE6-25 Actor equal to spine name | Checker rejects any value equal to a spine name; Actor values carry descriptors. |
| FE6-26 prompt procedure shorter than policy | Prompt Q0 to Q5 aligned with the policy wording (should be able to, trigger or outcome, Q1 continues, (b), (f), (h)). |
| FE6-27 value length | All values 80 characters or fewer; name patterns say so; checker enforces. |
| FE6-28 Rule granularity | Tie-breaker (h): one condition-consequence per Rule; KYC and exposure examples split into two Rules each. |
| FE6-29 second sentences | The FR-12 cooling-off sentence was removed; tie-breaker (h) covers stand-alone logic next to a requirement; (g) covers IF branches in a process narrative. |
| FE6-30 description duplicates title | Prompt now defines description as the supporting source wording; titles may overlap where the source statement is the title. |
| FE6-31 code position, colon | Colon removed from the Basel III value; pain.002 value kept as written in the source; checker rejects a colon followed by space inside any value. |
| FE6-32 same id, different value text | Prompt: inside one block exact strings; across blocks the identifier is the join key and wording may differ. FR-12 and REQ-LIQ-14 strings were aligned; a clashing FR-NAV-05 id was renumbered to FR-NAV-04. |
| FE6-33 band skew | 0.75 examples rose from 82 to 93 and relationship examples now span three bands; the passing band is still the largest because most examples teach the passing case. Recorded, not forced further. |
| FE6-34 citations | Wording corrected (UK Financial Intelligence Unit; Regulation (EU) 2015/847 on information accompanying transfers of funds; Regulation (EU) No 575/2013). A compliance check is still recommended. |
| FE6-35 extra keys | Fixed in round 2 (6c R1-35): relationship-type examples use only the frozen keys. |
| FE6-36 Process from single step | Process description and band allow a single-step or composed-name Process at 0.75. |

New contradictions found by the review, added to section 6: Q3 versus tie-breaker (e) and the Process contrast pair ("Q3 ... approval ... with an owner" versus "'The maker keys the payment, the checker approves it ...' = Process"); tie-breaker (b) "One statement gives one entity" versus Q1 "this does not end the procedure" and the Rule-plus-Regulation pair; Control 0.75 "no owner and no evidence" versus Q3 "together with an owner ... or evidence"; tie-breaker (f) versus the anti-examples "The bank complies with PSD2" and "no system subject and no consequence there is no entity"; 0.30 band "heading, topic label" versus "Do NOT extract section headings ... as Requirement"; OFAC as a Regulation versus "Do NOT extract a regulator" and Rule anti-example "Basel III, OFAC, PSD2"; the PART_OF example (two spine nodes) versus "Never create the pre-seeded ... spine nodes"; GOVERNED_BY (Process to Control) versus MITIGATES (Control to Process) for one pair.

## 6c. Third review (FOUR_EYE_REVIEW_V6_ROUND2, 11 partly fixed, 2 not fixed, 7 new) and what was done

Result of the rebuild: 181 node examples, 0 errors from `check_policy_v6.py`; 53% of example entities at 0.95; every product line anchored.

| Finding | What was done |
|---|---|
| R1-33 (not fixed) top band 78% of example entities | 42 new lower-band examples (`src/ex_bands.py`), each a realistic passage in which one named test is not met, with a "why" per entity; cited parent Requirements in AC, TestCase and Defect examples moved to 0.75 (R2-06). Entity share at 0.95 is now 53% (206 of 387); 0.75 119, 0.55 54, 0.30 8. The checker now fails below 40% or above 58%. |
| R1-35 (not fixed) extra keys in relationship examples | Removed `confidence` from all 17 relationship-type examples, and `from_type`/`to_type` from the 11 types that did not have them in the frozen file (they stay on PART_OF, IMPACTS, GOVERNED_BY, VIOLATES, MITIGATES, ENFORCED_BY). Checker compares the key set with the frozen file. `confidence` stays on relationships inside `ie_examples` because the frozen output contract requires it (open question 3). The "three distinct bands in relationship examples" check was dropped with the key. |
| R1-01 / R2-01 descriptors not from the block | The global per-name descriptor map is gone. Each System/Actor descriptor is now chosen per block in `src/ds_table.py` and uses only words of that block (examples: "Compliance Desk approves reserve increase", "Middle Office validates rate", "Murex risk calculation", "CardCase dispute application", "Operations informed of rejected payment"). The "Compliance review function" string no longer exists. Checker rule: every descriptor word must occur in the block text. |
| R2-02 rule not applied to all node types | Exception stated, not extended: id-bearing types take id + description; System and Actor take name + descriptor; Regulation, DataEntity and FormCapture values are names as written (code first when a code and a title are given). Stated in the prompt (NODE NAMES) and in this file; the earlier claim "every node type" is corrected in section 2 and in FE6-01. |
| R2-03 / R1-28 Rule granularity vs (h) | (h) rewritten: one condition with its consequences is one Rule; a complementary "otherwise", "below that" or "unless" sentence, a tier table in one statement, and a statement with one rule id all stay in that Rule; a different condition is a new Rule. BR-21, the contactless PIN rule and the forward Long-Dated rule now agree with (h); the KYC re-verification and exposure examples stay split because they carry different conditions. Same wording in `text.py`, the five heavy descriptions and the prompt. |
| R2-04 / R1-20 / R1-24 product-line anchors | Merchant Onboarding Form, IB-212, AC-INS-04, INC-ACQ-0212 and the merchant risk Actor example are anchored to their SubFunctions; Rule#11, Regulation#12 (PCI DSS), camt.052, the second UCP 600 example, Defect#4, AC#4, the fund accountant story, Control#15, the Customer Search form and several others are anchored. Examples left empty on purpose: the payments/retail pricing Rule, the credit/finance exposure Rule, the documentary credit and guarantee Regulation example, the generic "Users can view the dashboard" Actor, and the multi-system architecture notes. New anchored examples cover Commercial Cards and Merchant Services (9), Investment Banking and Capital Markets (5), Non-Financial Risk and Resilience (6), Retail Investments and Insurance Distribution (8). Checker now requires an anchored example per product line and reports the counts. |
| R2-05 standing vs narrated | The merchant risk Actor passage is rewritten as a clear narration (reviews, sends the case, approves, then tells the merchant) and its "why" says why it is Process, not Control. The "Dealing cut-off control" Control example now states that it is a Control because the source calls it one (Q3 self-label) and names mechanism, owner and evidence. |
| R2-06 parent Requirement clause | Cited-only parents are now 0.75 (a reference, not the obligation); clause removed from the 0.95 test, added to the 0.75 definition in the Requirement band, the prompt and the checker-run examples; the relationship to the parent is therefore also 0.75. |
| R2-07 0.30 vs "NO to all" | The decision procedure and the prompt say: NO to all = no entity, except the rare 0.30 band of a type for a statement that hints at it. Control anti-example no longer says "that is at most 0.30" for topic words; it says no entity. |
| R1-05 | Same as R2-07. |
| R1-06 | Regulation#2 value no longer contains "SCT Inst" (now "PayHub meets the 10-second execution time"); parent clause fixed as R2-06. |
| R1-15 | The informed-party Actor example is now a Process passage (operator corrects and resubmits; Operations informed of a payment rejected twice), so its block category is Process and its descriptor "informed of rejected payment" comes from the text. Operations is 0.55, no PERFORMS link. |
| R1-18 | PART_OF rule written in the prompt and the PART_OF anti-example: emit it only when the block itself names the Function; otherwise the spine_node anchor is enough. |
| R1-22 | Boundary written in the Regulation band, prompt and checker: a name of ordinary words plus a numeral or year (Basel III, Bribery Act 2010) is a name in words (0.95); an abbreviation or code (GDPR, UCP 600, MiFID II, PSD2, CRR, UCITS, MAR) is 0.75 unless the block also gives the title or official reference. Checker: a 0.95 Regulation value must contain at least one ordinary title word. |
| R1-31 | Code first: "pain.002 Payment Status Report". |
| R1-34 | Incident#2 now cites MT545 (receive against payment confirmation), which produces confirmations; the status advice MT548 is gone from the example. |
| R1-20 camt.052 | Anchored to Balance and Transaction Reporting. |
| Other round-2 "fixed" items | No change. |

## 7. Open questions

1. **Pass threshold.** Confirmed by the owner as above 0.90 (section 2). Still open: whether anything else in Pulse reads `confidence` (for example ranking or graph edge weights), because the values are now only 0.95, 0.75, 0.55, 0.30.
2. **Policy size.** The YAML is about 217 KB against 64 KB for v5 (examples are about 85 KB of it). If `formatted_examples` injects every example, prompt size and cost rise sharply. Does Pulse select examples per block category? If not, a trimmed variant (for example 4 to 5 examples per type) is a one-line change in `build_policy_v6.py`.
3. **Key inside ie_examples relationships.** The `example` of each relationship type now has exactly the frozen keys (`from`, `to`, `evidence`, plus `from_type`/`to_type` only where the frozen file had them). `confidence` remains on relationships inside `ie_examples` because the frozen prompt's output contract says each relationship has `confidence`; the frozen ie_examples relationships had no such key. Please confirm the example formatter renders or ignores that one key.
4. **References without wording.** A test pack row that cites only `Requirement: DEL_CL_RTM_001` now produces no Requirement entity and no COVERS edge. Traceability would need a document-level join (id to title) outside the LLM, or an owner decision to accept a bare reference at 0.55 in the `description` field only.
5. **Requirement to Regulation.** BRDs cite regulation on requirements. The frozen model has no such triple. Adopting the v5 proposed widening would let examples link them; I did not assume it.
6. **Frozen System text.** Whether capitalised generic names ("Core Banking System", "Payment Hub") count as proper names. I treat them as 0.95 when written as names and lower-case descriptors as 0.75; the frozen "NOT generic module references" sentence is still there.
7. **Regulation acronym only.** "GDPR" or "UCP 600" with no title in the block is 0.75, so it does not pass. This will demote many bare citations; the alternative is to treat widely known acronyms as names.
8. **Process named like a capability.** If a document is literally titled "Documentary Credit Issuance", no Process entity is created (spine_node carries it). Confirm that this is wanted.
9. **Mixed passages and `spine_node`.** Passages with one primary capability are anchored to it and tagged with a second domain; passages that span Functions with no primary one (for example payments with retail account pricing) leave `spine_node` empty. If Pulse needs a value for every block, the alternative is anchoring to the dominant Function.
10. **Not tested at runtime.** I did not run the v6 policy against a model. The `runtime_test` passages should be re-run with `extraction_policy_v6.yaml` and `prompts_v6.py`, comparing 0.95-band precision and the Requirement, Control, Rule confusion rate with v5.
11. **Fact check.** Regulation citations in examples (PSD2, EBA RTS on SCA, PCI DSS 4.0, UCP 600, URDG 758, BCBS d457, BCBS d424, UCITS 2009/65/EC, MAR (EU) 596/2014, CRR (EU) 575/2013, EMIR (EU) 648/2012, CSDR (EU) 909/2014, MiFID II 2014/65/EU, Funds Transfer Regulation 2015/847, POCA 2002, MLR 2017) were written from memory and should be checked by a compliance specialist. System names PayHub, CardCase, BizPortal, TradeHub, CaseFlow, AdviceVault, WealthBook are fictional; Murex, Temenos Transact, Finastra TI+, Actimize and SWIFT products are real names used only as illustrations.
12. **Evidence gate.** The Process `evidence_gate` is kept as in the frozen policy. The checker approximates it (at least 3 of 5 keyword categories, no exclusion keyword); the real scoring code was not available.

## 8. Cross-capability flow examples (owner request: scenarios as the model for a Process that cuts across capabilities)

### 8.1 What was added

36 new node examples (181 to 217), written in `src/ex_xcap.py`: 8 flows, each cut as Process (8), Requirement (8), Rule (8) and Control (8), plus Regulation (4, in the flows where an external instrument is natural). Every example is a paraphrased bank document passage (BRD process section, FSD requirement list, credit or KYC policy, control catalogue, compliance register, operating procedure). No BIAN wording is used in `block_text`, entities or descriptions; the scenario id lives only in the sidecar (`example_tags_v6.json` keys `bian_scenario`, `flow`, `cross_capability`, `capabilities`, and `bian_xcap_map_v6.json`). The checker fails if `bs:` or the scenario id appears in the policy, the prompts or any block text.

Policy text changed: the Process description opens with the flow sentence ("A Process is a named, ordered flow that may cross several Functions ... Extract ONE Process entity per flow ... set spine_node to the Function that owns the trigger or the outcome, or leave it empty when the trigger and the outcome themselves park in different Functions"); the five heavy descriptions end with one CROSS-CAPABILITY FLOW contrast set (one credit facility flow cut as Process, Requirement, Rule, Control, Regulation plus Control); each of the five has a cross-capability anti-example naming the right type (Q numbers); the `ie_text` spine-anchoring section has one exception line for named Process flows. Nothing else in the frozen structure changed.

### 8.2 Scenarios used and why

The 374 scenarios contain no corporate action election, securities trade settlement, liquidity or limit monitoring (as such) or regulatory reporting flow; the groups are Wealth, Retail, Payments, Coreless, Business Development, Channels, Lending, Corporate Finance, Product and Price, Bank Relations, Card Products, Payment (New) and Corporate Banking Products. I used the nearest available flow for each requested theme: credit facility request (bs:55351), consumer loan disbursement (bs:54814), payment initiation and execution (bs:55048), card dispute (bs:55633), capital markets issuance in place of corporate action election (bs:55582, commercial paper), KYC (bs:55240), card scheme settlement in place of trade settlement (bs:55532), overdraft limit setting and monitoring in place of liquidity or limit monitoring (bs:55243). Regulatory reporting has no scenario; the closest (bs:54960, investor reporting) is not a regulatory report and was not used. Open question 13 asks whether to add those four themes from non-BIAN sources.

### 8.3 Mapping table (scenario participant to spine node, exact names)


**XC-01 bs:55351 Handle Request for Credit Facility** (Process anchor: Function *Corporate and Institutional Lending*)

| Scenario participant | Spine node |
|---|---|
| Credit Facility | Credit Limit Structure and Utilisation |
| Credit Management | Credit Analysis and Underwriting |
| Credit Risk Models | Credit Rating and Scoring Models |
| Underwriting | Credit Approval and Sanctioning |
| Collateral Allocation Management | Collateral and Security Administration |
| Party Asset Directory | Collateral and Security Administration |
| Party Lifecycle Management | KYC and Customer Due Diligence |
| Regulatory Compliance | Customer Due Diligence and KYC Profile |
| Fraud Evaluation | Application and Identity Fraud Prevention |
| Payment Order | Payments Processing |
| Correspondence | Customer Communications and Correspondence |
| Customer Relationship Management | Corporate and Institutional Lending |
| Customer Offer | Corporate and Institutional Lending |
| Session Dialogue | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Product Directory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Sales Product Agreement | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Legal Advisory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Financial Accounting | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Document Directory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Guideline Compliance | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Customer Product And Service Eligibility | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Customer Product and Service Directory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Contact Handler | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Product Expert Sales Support | none (sales support, dialogue, directory or document service with no capability in the spine) |
| (added by the paraphrase) | Loan Pricing and Profitability: pricing step of the credit management participant |
| (added by the paraphrase) | Large Exposures: group exposure check implied by the regulatory compliance and credit risk steps |

**XC-02 bs:54814 Disburse Uncollateralised Consumer Loan** (Process anchor: Function *Personal Lending*)

| Scenario participant | Spine node |
|---|---|
| Consumer Loan | Personal Lending |
| Disbursement | Loan Offer, Documentation and Disbursement |
| Current Account | Arranged and Unarranged Overdrafts |
| Payment Order | Customer Credit Transfers |
| Correspondence | Customer Communications and Correspondence |
| (added by the paraphrase) | Credit Limit and Line Management: release of the approved limit when an offer lapses (limit lifecycle around the disbursement) |
| (added by the paraphrase) | Payment Authorisation, Limits and Funds Control: approval of the payment order created by the disbursement participant |

**XC-03 bs:55048 Scenario 1: External Credit Transfer** (Process anchor: Function *Payments Processing*)

| Scenario participant | Spine node |
|---|---|
| Payment Order Initiation | Payment Initiation and Capture |
| Payee Management | Payment Initiation and Capture |
| Payment Confirmation | Payment Authorisation, Limits and Funds Control |
| Fraud Evaluation | Payment Screening and Fraud Check Integration |
| Payment Orchestration | Payment Routing, Execution and Clearing Submission |
| Payment Rail | Payment Routing, Execution and Clearing Submission |
| Payment Settlement | Payment Booking and Settlement Posting |
| Current Account | Payment Booking and Settlement Posting |
| Internal Bank Account | Payment Booking and Settlement Posting |
| Financial Gateway | Clearing Gateway, File Exchange and Cycle Operations |
| Operational Gateway | Clearing Gateway, File Exchange and Cycle Operations |
| Counterparty Administration | Correspondent Banking |
| Session Dialogue | none (sales support, dialogue, directory or document service with no capability in the spine) |
| (added by the paraphrase) | Financial Institution Clearing Services: correspondent routing of the payment-rail step |
| (added by the paraphrase) | Fraud Alert Triage and Customer Contact: review of payments held by the fraud evaluation participant |

**XC-04 bs:55633 Handle Cards Dispute which Is not Chargeback** (Process anchor: Function *Card Disputes and Chargebacks*)

| Scenario participant | Spine node |
|---|---|
| Customer Case | Cardholder Dispute and Claim Intake |
| Servicing Issue | Cardholder Dispute and Claim Intake |
| Credit Card | Card Accounts, Billing and Rewards |
| Card Transaction Capture | Provisional Credit and Dispute Accounting |
| Card Transaction Tracking | Provisional Credit and Dispute Accounting |
| Correspondence | Customer Communications and Correspondence |
| Session Dialogue | none (sales support, dialogue, directory or document service with no capability in the spine) |
| (added by the paraphrase) | Scheme Chargeback, Pre-Arbitration and Arbitration: the alternative branch (a dispute that is a chargeback), named in the rule |

**XC-05 bs:55582 Handle Request for Issuance of Commercial Paper** (Process anchor: Function *Capital Markets Origination and Underwriting*)

| Scenario participant | Spine node |
|---|---|
| ECM And DCM | Debt Capital Markets Origination |
| Asset And Liability Management | Underwriting Commitment and Commitments Committee |
| Party Lifecycle Management | KYC and Customer Due Diligence |
| Customer Credit Rating | Credit Rating and Scoring Models |
| Payment Order | Payments Processing |
| Corporate Loan | Corporate and Institutional Lending |
| Term Deposit | Corporate Accounts and Deposits |
| Suitability Checking | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Guideline Compliance | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Document Services | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Interbank Relationship Management | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Legal Entity Directory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Customer Product and Service Directory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Customer Relationship Management | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Session Dialogue | none (sales support, dialogue, directory or document service with no capability in the spine) |
| (added by the paraphrase) | Customer Due Diligence and KYC Profile: the corporate customer verification and compliance steps |

**XC-06 bs:55240 Perform Regulatory KYC Analysis** (Process anchor: Function *KYC and Customer Due Diligence*)

| Scenario participant | Spine node |
|---|---|
| Party Lifecycle Management | KYC and Customer Due Diligence |
| Regulatory Compliance | Customer Due Diligence and KYC Profile |
| Information Provider Operation | KYC Data Sourcing and Registry Checks |
| Legal Entity Directory | KYC Data Sourcing and Registry Checks |
| Customer Credit Rating | Credit Rating and Scoring Models |
| Customer Behavior Insights | Financial Crime Customer Risk Rating |
| Correspondence | Customer Communications and Correspondence |
| (added by the paraphrase) | Enhanced Due Diligence: political exposure and risk rating consequences |
| (added by the paraphrase) | Sanctions Alert Adjudication: sanction data checks of the information provider step |

**XC-07 bs:55532 Process Settlement by Issuer** (Process anchor: Function *Card Transaction Processing*)

| Scenario participant | Spine node |
|---|---|
| Financial Gateway | Scheme Settlement, Interchange and Scheme Fees |
| Card Financial Settlement | Scheme Settlement, Interchange and Scheme Fees |
| Card Clearing | Card Clearing, Matching and Posting |
| Payment Order | Payments Processing |
| (added by the paraphrase) | Payment Booking and Settlement Posting: booking of the settlement payment order |
| (added by the paraphrase) | Payment Authorisation, Limits and Funds Control: release of the settlement payment order |

**XC-08 bs:55243 EXT Handle Request for Overdraft Limit on Virtual Account** (Process anchor: Function *Corporate Accounts and Deposits*)

| Scenario participant | Spine node |
|---|---|
| Corporate Current Account | Overdraft and Account Limits |
| Virtual Account | Virtual Account Structure and Issuance |
| Party Lifecycle Management | Corporate Client Onboarding |
| Customer Workbench | Corporate Channels and Connectivity |
| eBranch Operations | Corporate Channels and Connectivity |
| Transaction Authorization | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Customer Product and Service Directory | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Point of Service | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Servicing Order | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Session Dialogue | none (sales support, dialogue, directory or document service with no capability in the spine) |
| Contact Handler | none (sales support, dialogue, directory or document service with no capability in the spine) |

### 8.4 Example index (flow x type, anchor, domains)

| Flow | Type | spine_node | Domains | Capabilities touched |
|---|---|---|---|---|
| XC-01 | Process | Corporate and Institutional Lending | corporate_lending, credit_risk, financial_crime | Credit Analysis and Underwriting; Credit Rating and Scoring Models; Collateral and Security Administration; Credit Approval and Sanctioning; Credit Limit Structure and Utilisation; Application and Identity Fraud Prevention; KYC and Customer Due Diligence; Payments Processing |
| XC-01 | Requirement | (empty) | corporate_lending, financial_crime, payments | Credit Approval and Sanctioning; Collateral and Security Administration; Customer Due Diligence and KYC Profile; Payments Processing |
| XC-01 | Rule | Corporate and Institutional Lending | corporate_lending | Collateral and Security Administration; Loan Pricing and Profitability |
| XC-01 | Control | Corporate and Institutional Lending | corporate_lending | Credit Approval and Sanctioning; Collateral and Security Administration; Credit Limit Structure and Utilisation |
| XC-01 | Regulation | (empty) | corporate_lending, credit_risk | Large Exposures; Credit Approval and Sanctioning |
| XC-02 | Process | Personal Lending | lending, retail_accounts, payments | Loan Offer, Documentation and Disbursement; Arranged and Unarranged Overdrafts; Customer Credit Transfers; Customer Communications and Correspondence |
| XC-02 | Requirement | (empty) | lending, retail_accounts, payments | Loan Offer, Documentation and Disbursement; Arranged and Unarranged Overdrafts; Customer Credit Transfers |
| XC-02 | Rule | (empty) | lending | Loan Offer, Documentation and Disbursement; Credit Limit and Line Management |
| XC-02 | Control | (empty) | lending, payments | Loan Offer, Documentation and Disbursement; Payment Authorisation, Limits and Funds Control |
| XC-03 | Process | Payments Processing | payments, financial_crime, retail_accounts | Payment Initiation and Capture; Payment Authorisation, Limits and Funds Control; Payment Screening and Fraud Check Integration; Payment Routing, Execution and Clearing Submission; Payment Booking and Settlement Posting |
| XC-03 | Requirement | (empty) | payments, retail_accounts | Payment Authorisation, Limits and Funds Control; Payment Routing, Execution and Clearing Submission; Payment Booking and Settlement Posting |
| XC-03 | Rule | (empty) | payments | Payment Routing, Execution and Clearing Submission; Financial Institution Clearing Services |
| XC-03 | Control | (empty) | payments, financial_crime | Payment Screening and Fraud Check Integration; Fraud Alert Triage and Customer Contact |
| XC-03 | Regulation | (empty) | payments, financial_crime | Payment Authorisation, Limits and Funds Control; Payment Initiation and Capture |
| XC-04 | Process | Card Disputes and Chargebacks | cards | Cardholder Dispute and Claim Intake; Card Accounts, Billing and Rewards; Provisional Credit and Dispute Accounting; Customer Communications and Correspondence |
| XC-04 | Requirement | Card Disputes and Chargebacks | cards | Cardholder Dispute and Claim Intake; Provisional Credit and Dispute Accounting |
| XC-04 | Rule | Card Disputes and Chargebacks | cards | Cardholder Dispute and Claim Intake; Scheme Chargeback, Pre-Arbitration and Arbitration; Provisional Credit and Dispute Accounting |
| XC-04 | Control | Card Disputes and Chargebacks | cards | Provisional Credit and Dispute Accounting; Cardholder Dispute and Claim Intake |
| XC-05 | Process | Capital Markets Origination and Underwriting | investment_banking, financial_crime, payments | Debt Capital Markets Origination; Underwriting Commitment and Commitments Committee; KYC and Customer Due Diligence; Credit Rating and Scoring Models; Payments Processing |
| XC-05 | Requirement | (empty) | investment_banking, compliance | Underwriting Commitment and Commitments Committee; Debt Capital Markets Origination |
| XC-05 | Rule | Capital Markets Origination and Underwriting | investment_banking | Debt Capital Markets Origination; Underwriting Commitment and Commitments Committee |
| XC-05 | Control | (empty) | investment_banking, compliance | Debt Capital Markets Origination; Customer Due Diligence and KYC Profile; Underwriting Commitment and Commitments Committee |
| XC-05 | Regulation | (empty) | investment_banking, compliance | Debt Capital Markets Origination; Underwriting Commitment and Commitments Committee |
| XC-06 | Process | KYC and Customer Due Diligence | financial_crime | Customer Due Diligence and KYC Profile; KYC Data Sourcing and Registry Checks; Financial Crime Customer Risk Rating; Enhanced Due Diligence; Customer Communications and Correspondence |
| XC-06 | Requirement | KYC and Customer Due Diligence | financial_crime | Customer Due Diligence and KYC Profile; Financial Crime Customer Risk Rating |
| XC-06 | Rule | KYC and Customer Due Diligence | financial_crime | Financial Crime Customer Risk Rating; Enhanced Due Diligence |
| XC-06 | Control | KYC and Customer Due Diligence | financial_crime | Financial Crime Customer Risk Rating; Enhanced Due Diligence; Customer Due Diligence and KYC Profile |
| XC-06 | Regulation | KYC and Customer Due Diligence | financial_crime | Customer Due Diligence and KYC Profile; Sanctions Alert Adjudication |
| XC-07 | Process | Card Transaction Processing | cards, payments | Scheme Settlement, Interchange and Scheme Fees; Card Clearing, Matching and Posting; Payments Processing |
| XC-07 | Requirement | Card Transaction Processing | cards | Scheme Settlement, Interchange and Scheme Fees; Card Clearing, Matching and Posting |
| XC-07 | Rule | (empty) | cards, payments | Scheme Settlement, Interchange and Scheme Fees; Payment Booking and Settlement Posting |
| XC-07 | Control | (empty) | cards, payments | Scheme Settlement, Interchange and Scheme Fees; Payment Authorisation, Limits and Funds Control |
| XC-08 | Process | Corporate Accounts and Deposits | corporate_cash | Overdraft and Account Limits; Virtual Account Structure and Issuance; Corporate Client Onboarding; Corporate Channels and Connectivity |
| XC-08 | Requirement | (empty) | corporate_cash | Overdraft and Account Limits; Virtual Account Structure and Issuance |
| XC-08 | Rule | (empty) | corporate_cash | Overdraft and Account Limits; Virtual Account Structure and Issuance |
| XC-08 | Control | (empty) | corporate_cash | Overdraft and Account Limits; Virtual Account Structure and Issuance |

### 8.5 Contrast pairs and anti-examples added

Contrast set (in all five heavy descriptions): the credit facility flow cut five ways (Process Q4, Requirement Q2, Rule Q5, Control Q3, Regulation Q1 plus Control Q3 linked ENFORCED_BY). In the examples the same pattern recurs: KYC flow, `BR-52` (Rule: sets the rating) against the MLRO sign-off (Control: who may sign off); `BR-09` (Rule) against `FR-44` (Requirement) in the loan disbursement flow; `FR-21` (Requirement) against the payment release control (Control) in the payment flow.

Anti-examples (one or two per type, each naming the right type): one Process per step or capability (Q4, one Process per flow); a standing approval or reconciliation sentence kept inside the Process only (Q3); narrated steps as Requirement (Q4 against Q2); a release step as Rule (Q4 or Q3 against Q5); narrated checks as Control (Q4 against Q3); the bank's own flow as Regulation (Q1, tie-breaker d, link Process COMPLIANT_WITH Regulation).

### 8.6 Band and structure rules kept

id + description values everywhere (Process BP-xx, Requirement FR-xx, Rule BR-xx; Controls and Regulations follow their existing name patterns); confidence only 0.95/0.75/0.55/0.30, each justified in the `why` field (lower-case System roles, committee named only as the party asked for approval, named data objects without content, generic "agreement" at 0.55); relationships not above the weaker endpoint and only frozen triples (Actor PERFORMS Process, Process USES System, Requirement IMPACTS System, Control ENFORCED_BY Regulation). I added 0.75 and 0.55 data objects and roles on purpose: the 0.95 share of example entities is 58% after the round-3 changes (57.9%), inside the checker range (40 to 58%) but with no headroom; it was 59% before the lower-band data objects were added. Process descriptions are the passage without its title sentence (the id is not repeated), 25 words or more, so the ordered steps, actors, systems and touched capabilities are visible.

### 8.7 New checks in `check_policy_v6.py` (section 5b)

Scenario ids in the map and in tags exist in `sources_extract/bian_scenarios.jsonl`, names match, mapped participants are real participants of that scenario; every mapped or added spine name exists; the anchor is a Function; at least 3 distinct spine nodes per scenario; capabilities in a tag are in the scenario mapping or its documented `also` list; at least 2 cross-capability examples per type from at least 2 scenarios (actual 8/8/8/8/4); at least 8 scenarios; each scenario has a Process, Requirement, Rule and Control cut; each Process flow has exactly one Process entity at 0.95, a Function (or empty) as `spine_node` equal to the mapped anchor, and at least 3 capabilities; the Process description has the flow sentence; the five descriptions have the contrast set and a cross-capability anti-example that names a Q number; no `bs:` id and no scenario id in policy, prompts or `block_text`. Result: 0 errors (65 advisory warnings, the same count as before; the Regulation anti-example quotes the Process title `BP-31 ...` as the wrong thing to call a Regulation, so the quote-also-in-an-example warning for it is deliberate).

### 8.8 New contradiction risks checked

| Risk | Finding and resolution |
|---|---|
| Process anchored to a Function while the prompt said "leave spine_node empty when the passage spans capabilities that park in different Functions" | Real conflict for flows. Resolved: the prompt has an exception line for named Process flows and the Process description says empty only when trigger and outcome themselves park in different Functions. All 8 flows have an owning Function. Other types (Requirement, Rule, Control, Regulation) keep the old rule: empty when the capabilities are in different Functions, Function when they are SubFunctions of one Function. Section 1 item 8 ("13 of 14 mixed passages leave spine_node empty") is now 13 of 14 old plus 8 anchored mixed or same-line Process examples. |
| Flow "approval" step against Q3 (Control) | Each flow's Process text narrates the approval as a step (tie-breaker e); the Control is a separate standing sentence with owner or evidence. No Rule example contains an approval or release gate: BR-41 was reworded to a class and fee because "needs committee approval" would have met Q3. BR-30 is a routing class; a fraud "hold above a score" rule was dropped because it meets Q3. |
| Requirement sentences that read like safeguards ("shall block ... until") | Q2 comes first and the subject is the system, so they are Requirements; the contrast set states it. |
| Rule against Requirement on limits (BR-14 against FR-36) | BR-14 has the business object as subject and a calculated consequence; FR-36 has CashPortal as subject. The two do not restate each other. |
| One statement, two primaries (tie-breaker b) | No block gets two of Q2 to Q5 for the same sentence. Regulation blocks carry a Control only where the source states the safeguard in its own words (credit exposure check, suitability check). |
| Regulation of an instrument inside a flow | Process COMPLIANT_WITH Regulation is not emitted where the flow is unnamed in the block (payment Regulation example has no Process); Control ENFORCED_BY Regulation is used where a Control exists. |
| Descriptions and examples | The Process flow sentence is reused unchanged in the prompt-facing description; all 8 Process entities are single per flow; entity descriptions are verbatim text. |
| Citations | CRR (EU) No 575/2013 large exposures, MiFID II Directive 2014/65/EU suitability, Directive (EU) 2015/849 (money laundering, due diligence, political exposure), PSD2 strong customer authentication, Regulation (EU) 2015/847 (transfer of funds information), OFAC SDN List. No article numbers are cited. |
| Evidence gate and exclusion keywords | All 8 Process passages pass the gate approximation; no "batch" or other exclusion word. BP-26 needed a system word and an actor word added. |

### 8.9 Open question 13

The scenario set has no corporate action election, securities trade settlement, liquidity monitoring or regulatory reporting flow. Should the cross-capability set be extended for those four themes from non-BIAN material (for example the securities services and funds Functions in the spine)? The structure in `src/ex_xcap.py` supports adding flows without checker changes beyond adding a map entry.


## 9. Round 3 review (FOUR_EYE_REVIEW_V6_ROUND3, 12 findings) and what was done

check_policy_v6.py: 0 errors after the changes. Examples are still 217.

| Id | Status | What was done |
|---|---|---|
| R3-01 | fixed | Process description, the `ie_text` spine section and the prompt exception are scoped. A Process inside one capability anchors to the most specific SubFunction (the Function if SubFunctions cannot be told apart); only a flow whose steps touch more than one Function anchors to the Function that owns the trigger or the outcome; empty only when trigger and outcome park in different Functions. The 21 older Process examples are single-capability and keep their SubFunction anchors. |
| R3-02 | fixed | Process#13 (account opening journey with KYC and screening steps) now anchors to the Function Current and Savings Accounts; its why text states the cross-Function rule. |
| R3-03 | fixed | Decision: the object in BP-52's siblings is the overdraft limit, a single capability. Requirement FR-36, Rule BR-14 and the monitoring Control now anchor to the SubFunction Overdraft and Account Limits; the BP-52 Process (a flow touching verification, virtual account structure and channel) keeps the Function Corporate Accounts and Deposits. |
| R3-04 | fixed | One band rule: a Process with one step, or a composed name with a step, is 0.75; a name composed from a requirement or rule sentence with no step is 0.55; an activity word with no object is 0.30. Written in the Process description and band text. Requirement#3 (Sweep Configuration) and #5 (Liquidity Coverage Ratio Calculation) composed Processes moved from 0.75 to 0.55 to match #14, #16, #17 and the Regulation examples. |
| R3-05 | fixed | Requirement#16 now has a deadline ("within 30 days"), the measurable element of tie-breaker (f); the why says so. |
| R3-06 | fixed | Rule#18 reduced to one condition ("The pricing tier follows the programme volume."), the rebate statement and its DataEntity removed. |
| R3-07 | fixed | Rule#20 reworded as a classification plus consequence ("are rated high risk and need enhanced due diligence"); the why explains Q5 against Q3; its Process is "Enhanced Due Diligence Review". |
| R3-08 | fixed | Process#17 Actor Desk raised to 0.95 (it updates the order book); Process#18 supplier Actor removed. |
| R3-09 | fixed | The corporate action requirement is now FR-79; the KYC one stays FR-77. The checker (section 5c) now fails when an identifier is used for more than one entity; it also found FR-12 cited under two titles in an acceptance criterion, now the same title as the requirement. |
| R3-10 | fixed | Process#19 System is "App start switch" (the block says only "the app"). |
| R3-11 | fixed | "Capital Requirements Regulation (EU) No 575/2013" everywhere (examples and contrast text). Control#17 rewritten as "Outsourcing arrangements are reviewed every year." (no owner and no evidence), so its 0.75 follows the band definition. |
| R3-12 | fixed | Actor rule written in the Process description: every named role or team that performs a step when the block names three or fewer; in a longer flow at least the role that starts and the role that approves or completes it. The flow examples now follow it (Customer added to BP-12, BP-19, BP-52, Card Reconciliation Team at 0.75 to BP-48). |


## 10. Spine rebuild (26 product lines, 108 Functions, 1031 SubFunctions; spine_v5/patches/p6_rulings_notes.md)

- **Checker tables:** `PL_DOMAIN` has three new product lines (Asset Management = `asset_management`, Business Banking = `business_banking`, Bank Treasury and Balance Sheet Management = `bank_treasury`). The product-line coverage and anchoring checks pick them up automatically.
- **Moved or removed anchors:** none of the 217 earlier examples anchored to a moved or removed node (the checker found no missing or domain-mismatched `spine_node`); the Bank Treasury and ALM Function moved to the new line but no earlier example anchored to it. The cross-capability map (section 8) uses only names that still exist.
- **New anchored examples (25, total now 242):** Asset Management (BP-64 mixed Process anchored to the Function Institutional Mandates and Consultant Relations, mixed Requirement FR-52, Rule BR-61, Control, Regulation AIFMD); Business Banking (mixed Process BP-71 anchored to the Function Business Accounts and Onboarding, Requirement FR-83, Rule BR-33, Control, mixed Regulation Directive (EU) 2015/849); Bank Treasury (mixed Process BP-82 anchored to the Function Bank Treasury and ALM, Requirement FR-95, Rule BR-48, Control, mixed Regulation Delegated Regulation (EU) 2015/61); new Function Account Platform Operations (Requirement NFR-61 on the Function, Rule BR-72, Control, single-capability Process BP-90 on its SubFunction, mixed Requirement FR-66 with the general ledger); new Function Statutory and Consumer Credit Data Reporting (Requirement FR-41, Rule BR-58, Control, mixed Process BP-93 on the Function, mixed Regulation GDPR). Source: `src/ex_newspine.py`. Process rule kept: single-capability flows anchor to the SubFunction, flows that touch several Functions to the owning Function.
- **Rules kept:** id + description values, only the four bands (0.95 share now 57.6%), identifiers unique (BP-64, 71, 82, 90, 93; FR-52, 83, 95, 66, 41; NFR-61; BR-61, 33, 48, 72, 58 are new), no batch or other exclusion word in Process text (Account Platform Operations Process avoids it), Control/Rule/Requirement cuts follow Q2 to Q5.
- **Contradiction risks checked:** the Account Platform Operations Requirement mentions job streams and restarts: Q2 (system subject) applies, it is not a TechnicalOps block; BR-61 'redemption gate' is a liquidity tool applied by a condition, not a safeguard with an owner, so Rule; Regulation blocks hold only the instrument, so no second primary entity.

## 11. ANCHORED_TO edge (owner approved as a dedicated edge, not PART_OF)

- **`model_v6_proposed.yaml`** is the frozen `model.yaml` plus one relationship type, ANCHORED_TO (and its natural-language verb "is anchored to"). Every existing triple is exactly the frozen one. I did NOT start from `model_v5_proposed.yaml`, because its two additions are not used by the v6 policy: the v6 COMPLIANT_WITH is Process to Regulation only (no Requirement to Regulation link anywhere in the examples or descriptions) and the v6 PART_OF is Process to Function only (no Process to SubFunction). If the owner later adopts either, the policy text and examples must change with it. ANCHORED_TO triples: Requirement, Rule, Control, Process, DataEntity, System, UserStory to SubFunction only. Its description says it records the node's `spine_node` and is derived 1:1 from it.
- **Policy entry** (same keys as the frozen entries: name, description, verb, example, anti_example): the rule "one edge per node, only when spine_node is a SubFunction; a Function-level or empty anchor produces no edge", one structured example (Requirement FR-12 to Payment Limits and Transaction Authentication) plus three cross-domain examples with bands inside the description (asset management Rule, retail accounts Process, asset management Control), and the Function-anchored BP-31 as the no-edge case. The frozen entries carry no confidence key, so the bands sit in the description text; the edge takes its node's band.
- **Decision: derived, not extracted.** The model sets `spine_node` and must NOT emit ANCHORED_TO. Reasons: one source of truth (an extracted edge and a `spine_node` could disagree); the edge is deterministic, so a confidence from the model would carry no information; it keeps the 0.95 pass logic on nodes only and adds no relationship noise to blocks. The prompt (ie_text, entity and evidence rules) states this, the policy description and anti-example state it, and the checker fails if any example emits ANCHORED_TO. The pipeline therefore needs one post-step: for each node with a SubFunction `spine_node`, create the edge (Function-level or empty gives none). Consequence for the examples: the Function-anchored Process flows (for example BP-31, BP-64, BP-93) get no ANCHORED_TO edge, by design.
- **Checker:** relationship names must be the frozen list plus ANCHORED_TO; `model_v6_proposed.yaml` must equal the frozen model for all existing types and keys; ANCHORED_TO triples must be exactly the seven above; policy entry keys, example triple, SubFunction targets, bands, required phrases; the prompt must say not to emit it. Result: 0 errors.
