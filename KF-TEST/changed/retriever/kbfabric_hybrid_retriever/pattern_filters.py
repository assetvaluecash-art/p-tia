"""Category-filter decision for pattern enforcement.

Prior to this fix, primary_categories/secondary_categories from
retrieval_patterns.yaml only applied a soft post-hoc score multiplier
(Weaviate: 1.2/1.0/0.9, Neo4j: 1.3/1.15/1.0) — never a hard filter. This
meant a strong-but-wrong-category match could outrank a weaker-but-correct
one, making the pattern's declared intent a nudge rather than a guarantee.

Design: filtered-first, unfiltered top-up. A category filter is applied,
and if it returns fewer than the requested limit, the shortfall is topped
up from an unfiltered query (deduped against what the filter already
found). This means: category-correct results always take priority and
are never discarded, but a query never comes back thinner than requested
just because a category is sparse in this data store. Zero filtered
results is not a failure case — it degrades gracefully to a fully
unfiltered result, same as if no filter had been declared.
"""

from __future__ import annotations


def should_use_category_filter(primary_categories: list[str] | None) -> bool:
    return bool(primary_categories)
