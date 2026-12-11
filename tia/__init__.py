"""TIA - Technical Impact Analysis."""

__version__ = "1.0.0"

from .adapters import versions as _adapter_versions

# python/java/data are built into tia.extract_*; the rest come from the adapter registry (built-in Go, C#, Kotlin, TypeScript adapters
# plus any installed third-party adapter), so installing or upgrading an adapter changes the cache key and re-extracts.
# 10 Dec 2026 (plan Parts B and C): py-12 = test imports recorded as module names, client classes and checked statuses on call sites,
# Python projects as services; java-10 = checked statuses and client classes; oa-1 = OpenAPI read by content, descriptions, errors and
# references (one forced re-scan for all of it)
# 11 Dec 2026: oa-2 = the servers' URL path is part of each OpenAPI 3 route, each operation's own line, operation ids (and Connexion's
# x-openapi-router-controller) kept to link a specified operation to the function that serves it; py-13 = Flask / Connexion error
# statuses (return body, 404 / abort(404)); java-11 = new ResponseEntity<>(..., HttpStatus.X); py-14 = also copies of one project in
# several folders are separate services, Header(alias=) and Header()'s hyphenated names, File()/UploadFile and Optional request models
# are not query parameters
EXTRACTOR_VERSIONS = {"python": "py-14", "java": "java-11", "data": "data-2", "openapi": "oa-2", **_adapter_versions()}
EXTRACTOR_VERSION = "+".join(EXTRACTOR_VERSIONS.values())      # cache key: any adapter change re-extracts
# sev-2 (10 Dec 2026, plan C3): a breaking change to an endpoint no analysed repository calls is a finding (SEV-BREAKING-NO-KNOWN-CONSUMER)
CONFIG_VERSION = "cfg-2;sev-2;inf-2"
