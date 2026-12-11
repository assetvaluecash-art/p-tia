# Knowledge Fabric V2.5 context upgrade

The final Knowledge Fabric release, formerly KF-V6.2-fixed: KF-V6.2 with the defects from the 10 Dec 2026 review fixed, and the tests, documents and data
files that the V6.2 zip left out put back. Ingestion is in `ingestion/KFabric-Ingestion-V6.2`, the
retriever in `retriever/`.

- What changed, and how it was checked: [CHANGES.md](CHANGES.md).
- Running the API and Ray on different machines: [ingestion/KFabric-Ingestion-V6.2/docs/DEPLOY-REMOTE-RAY.md](ingestion/KFabric-Ingestion-V6.2/docs/DEPLOY-REMOTE-RAY.md).
- Checking a change: `python scripts/run_checks.py` in `ingestion/KFabric-Ingestion-V6.2` (needs `KBF_ENV_FILE`).

Banking IE uses the v6 ontology/policy pack (26 product lines, ANCHORED_TO, confidence bands
0.95 write / 0.75 review / 0.55 and below drop).
