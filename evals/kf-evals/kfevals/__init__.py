"""KF-Evals: deterministic evaluation harness for Knowledge Fabric (KF 2.5 / V6).

Pure-Python modules here (gold, oracle) are imported both by the harness
(evals environment) and by the world builder that runs inside KF's own
ingestion environment, so they depend only on the standard library and PyYAML.
"""

__version__ = "0.1.0"
