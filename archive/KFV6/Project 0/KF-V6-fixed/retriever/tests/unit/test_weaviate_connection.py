"""
SCENARIO: WEAVIATE_URL must drive the TCP host/port the v4 client actually dials.

A GKE pod that only sets WEAVIATE_URL would still connect to the LAN IP in
kbfabric.yaml if we only overwrote the unused ``url`` field.
"""

import os
import sys

sys.path.insert(0, ".")
from kbfabric_hybrid_retriever.config import resolve_weaviate_connection

passed, failed = 0, 0


def check(name, expect, actual):
    global passed, failed
    ok = expect == actual
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"      expected: {expect}\n      actual:   {actual}")
    passed += ok
    failed += not ok


_saved = {k: os.environ.get(k) for k in list(os.environ) if k.startswith("WEAVIATE_")}
for key in list(os.environ):
    if key.startswith("WEAVIATE_"):
        del os.environ[key]

yaml_cfg = {
    "host": "192.168.68.17",
    "port": 8080,
    "secure": False,
    "grpc_port": 50051,
    "url": "http://192.168.68.17:8080",
}

lan = resolve_weaviate_connection(yaml_cfg)
check("yaml host used when no env", "192.168.68.17", lan["host"])
check("yaml port used when no env", 8080, lan["port"])
check("yaml grpc port used when no env", 50051, lan["grpc_port"])
check("http is not secure", False, lan["secure"])

os.environ["WEAVIATE_URL"] = "http://weaviate.weaviate.svc.cluster.local:8080"
k8s = resolve_weaviate_connection(yaml_cfg)
check("WEAVIATE_URL overrides yaml host", "weaviate.weaviate.svc.cluster.local", k8s["host"])
check("WEAVIATE_URL overrides yaml port", 8080, k8s["port"])
check("grpc host follows http host", "weaviate.weaviate.svc.cluster.local", k8s["grpc_host"])
check("WEAVIATE_URL http is not secure", False, k8s["secure"])

os.environ["WEAVIATE_GRPC_PORT"] = "50051"
os.environ["WEAVIATE_GRPC_HOST"] = "weaviate-grpc.weaviate.svc.cluster.local"
grpc = resolve_weaviate_connection(yaml_cfg)
check("explicit grpc host", "weaviate-grpc.weaviate.svc.cluster.local", grpc["grpc_host"])
check("explicit grpc port", 50051, grpc["grpc_port"])
check("http host still from URL", "weaviate.weaviate.svc.cluster.local", grpc["host"])

del os.environ["WEAVIATE_GRPC_PORT"]
del os.environ["WEAVIATE_GRPC_HOST"]
os.environ["WEAVIATE_URL"] = "https://weaviate.example.com"
tls = resolve_weaviate_connection({"host": "localhost", "port": 8080, "secure": False})
check("https URL sets secure", True, tls["secure"])
check("https URL without port keeps yaml port", 8080, tls["port"])

for key in list(os.environ):
    if key.startswith("WEAVIATE_"):
        del os.environ[key]
for key, value in _saved.items():
    if value is not None:
        os.environ[key] = value

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
