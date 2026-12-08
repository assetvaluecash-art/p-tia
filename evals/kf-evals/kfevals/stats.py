"""Statistics for gate decisions: intervals, paired tests and zero-failure bounds.

* Rates (pass/fail per item) get Wilson score intervals (statsmodels).
* Means of per-query scores get percentile bootstrap intervals (seeded, so reproducible).
* Paired comparisons (clean vs noisy query, version A vs B) use a paired bootstrap of the
  mean difference plus an exact Wilcoxon signed-rank test (SciPy).
* A zero-failure hard gate reports the exact one-sided 95% upper bound
  p_max = 1 - 0.05 ** (1 / n), which the "rule of three" approximates as 3 / n.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import Sequence

from scipy import stats as _sps
from statsmodels.stats.proportion import proportion_confint

SEED = 20261207
B = 2000


@dataclass
class Estimate:
    value: float
    low: float
    high: float
    n: int
    method: str

    def as_dict(self) -> dict:
        def r(x: float) -> float | None:
            return None if x is None or math.isnan(x) else round(x, 4)
        return {"value": r(self.value), "ci95": [r(self.low), r(self.high)], "n": self.n, "method": self.method}


def wilson(successes: int, n: int) -> Estimate:
    if n == 0:
        return Estimate(float("nan"), float("nan"), float("nan"), 0, "wilson")
    lo, hi = proportion_confint(successes, n, alpha=0.05, method="wilson")
    return Estimate(successes / n, float(lo), float(hi), n, "wilson")


def bootstrap_mean(values: Sequence[float], *, seed: int = SEED, b: int = B) -> Estimate:
    vals = [float(v) for v in values]
    n = len(vals)
    if n == 0:
        return Estimate(float("nan"), float("nan"), float("nan"), 0, "bootstrap")
    mean = sum(vals) / n
    if n == 1:
        return Estimate(mean, mean, mean, 1, "bootstrap")
    rng = random.Random(seed)
    means = sorted(sum(vals[rng.randrange(n)] for _ in range(n)) / n for _ in range(b))
    return Estimate(mean, means[int(0.025 * b)], means[int(0.975 * b) - 1], n, "bootstrap")


def paired_difference(a: Sequence[float], b_: Sequence[float], *, seed: int = SEED, b: int = B) -> dict:
    """Mean of (b - a) with a paired bootstrap CI and a Wilcoxon signed-rank p-value."""
    if len(a) != len(b_):
        raise ValueError("paired samples must have equal length")
    diffs = [float(y) - float(x) for x, y in zip(a, b_)]
    est = bootstrap_mean(diffs, seed=seed, b=b)
    nonzero = [d for d in diffs if d != 0]
    p = float(_sps.wilcoxon(diffs, zero_method="wilcox", alternative="two-sided").pvalue) if nonzero else 1.0
    return {"mean_difference": round(est.value, 4), "ci95": [round(est.low, 4), round(est.high, 4)],
            "n": est.n, "wilcoxon_p": round(p, 4), "method": "paired bootstrap + Wilcoxon signed-rank"}


def zero_failure_upper_bound(n: int, confidence: float = 0.95) -> float:
    """Exact one-sided upper bound on the failure rate after n trials with zero failures."""
    if n <= 0:
        return 1.0
    return 1.0 - (1.0 - confidence) ** (1.0 / n)


def rule_of_three(n: int) -> float:
    return 3.0 / n if n > 0 else 1.0


def percentile(values: Sequence[float], q: float) -> float:
    vals = sorted(float(v) for v in values)
    if not vals:
        return float("nan")
    k = (len(vals) - 1) * q
    f, c = math.floor(k), math.ceil(k)
    if f == c:
        return vals[int(k)]
    return vals[f] + (vals[c] - vals[f]) * (k - f)
