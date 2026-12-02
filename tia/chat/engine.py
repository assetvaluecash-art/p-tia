"""One question in, a ranked answer out: intent -> component -> TIA -> rank.

    ChatRetriever(client).ask("who uses the job client?")          # client: tia.chat.Client, built by the API for the current request

The answer always says how the question was read (`intent`, `resolved`), what TIA could not see (`limits`) and, when the name was not
clear, which other components it could have meant (`alternatives`). `status` is one of:

  ok            answered
  ambiguous     several components fit about equally; each is answered and labelled
  needs_choice  too many fit equally to answer them all: `alternatives` lists them, ask again with one (`component=` a node id)
  empty         the component was found; TIA has no rows for this question
  not_found     no component (or no analysed change) matches
  no_component  the question names nothing to look up
"""
from __future__ import annotations

import re
from typing import Callable, Optional

from ..kfbridge import ISSUE_KEY
from ..kfrouter import COMMIT, NOT_ISSUE_PREFIXES, PR, anchors
from . import retrieve
from .client import TiaError
from .index import IndexCache
from .intent import answer_type, aspect, classify
from .rank import top
from .resolve import Candidate, Resolution, resolve
from .settings import Settings

MAX_QUESTION = 1000
_ANCHOR_WORDS = {"issue_key": "issue", "pull_request": "pull request", "commit": "commit"}
_NOT_ANALYSED = "TIA has not analysed the change the question names."
_DEFAULT_NOTE = ("No question type was recognised, so this shows who uses the component. Ask \"what does it depend on\", "
                 "\"which tests cover it\" or \"show its flow\" for the other views.")


CHANGE_TYPES = ("issue_key", "pull_request", "commit")


def change_anchors(question: str) -> list:
    """The exact identifiers of a change in the question (tia.kfrouter.anchors): what makes it a question about a finished report."""
    return [a for a in anchors(question) if a["type"] in CHANGE_TYPES]


def spans(question: str) -> list:
    """The pieces of text the change anchors were read from, so they are not also read as component names."""
    q = str(question or "")
    out = [m.group(0) for m in PR.finditer(q)]
    out += [m.group(1) for m in COMMIT.finditer(q) if re.search(r"[0-9]", m.group(1)) and re.search(r"[a-f]", m.group(1))]
    out += [k for k in ISSUE_KEY.findall(q) if k.split("-")[0] not in NOT_ISSUE_PREFIXES]
    return out


def _plural(n, one: str, many: Optional[str] = None) -> str:
    return f"{n} {one if n == 1 else (many or one + 's')}"


class ChatRetriever:
    def __init__(self, client, settings: Optional[Settings] = None, cache: Optional[IndexCache] = None, llm=None,
                 semantic: Optional[Callable] = None):
        """llm: an optional llm.QuestionReader (off unless given). semantic(index, text) -> [(node id, score, detail)]: an optional
        last resolution tier (off unless given). When llm is set and semantic is not, llm.semantic is used."""
        self.client = client
        self.settings = settings or Settings()
        self.cache = cache or IndexCache()
        self.llm = llm
        if semantic is not None:
            self.semantic = semantic
        elif llm is not None and hasattr(llm, "semantic"):
            self.semantic = llm.semantic
        else:
            self.semantic = None

    # ---- the whole flow -----------------------------------------------------------------------------------------------------------
    def ask(self, question: str, *, top_n: Optional[int] = None, repository: Optional[str] = None, context: Optional[dict] = None,
            component: Optional[str] = None, intent: Optional[str] = None) -> dict:
        """context: the `context` of the previous answer in the same conversation ("and its tests?" is then asked of the same
        component). component: a node id chosen from `alternatives`. intent: overrides the phrase rules."""
        q = " ".join(str(question or "").split())
        if not q:
            raise ValueError("the question is empty")
        if len(q) > MAX_QUESTION:
            raise ValueError(f"the question is longer than {MAX_QUESTION} characters")
        s = self.settings.with_(top_n=top_n)
        index = self.cache.get(self.client, repository)
        out = {"question": q, "status": "ok", "intent": None, "resolved": [], "answers": [], "answers_total": 0, "alternatives": [],
               "summary": "", "totals": [], "notes": [], "limits": list(index.notes), "graph_version": index.graph_version,
               "context": context or None}
        if not index.entries:
            out.update(status="not_found", intent=classify(q, intent),
                       summary="TIA has no analysed code you can read: ingest a repository first.")
            return out
        # phase 5: pass the name-index snapshot so the LLM can ground aliases in real labels
        read = self.llm.read(q, index=index) if self.llm is not None else None

        # 1. a named change (pull request, commit, issue key): the finished report, never a guess
        named = change_anchors(q) if component is None else []
        skip = tuple(spans(q))
        if named:
            what = ", ".join(f"{_ANCHOR_WORDS[a['type']]} {a['value']}" for a in named)
            try:
                analyses = self.client.resolve(named).get("analyses") or []
            except TiaError as e:
                analyses = []
                out["notes"].append(f"TIA could not look up {what}: {e}")
            if analyses:
                out["intent"] = {"value": "change", "how": "anchor", "matched": what}
                found = retrieve.change(self.client, q, analyses, aspect(q), s)
                return self._finish(out, found, s, self._change_summary)
            out["notes"].append(f"TIA has no analysis that names {what}. It does not guess a change from a question: analyse the change "
                                "in TIA first, then ask again.")

        # 2. what is asked (phrase rules win when they match; the LLM fills in only when rules have no phrase)
        rule = classify(q, intent)
        if intent is None and read and read.get("intent") and rule["how"] == "default":
            out["intent"] = {"value": read["intent"], "how": "llm", "matched": None}
        else:
            out["intent"] = rule
        kind = out["intent"]["value"]
        if kind == "change":
            out.update(status="not_found", summary=_NOT_ANALYSED if named else
                       "The question is about a change but does not name one. TIA answers for a change that is named exactly: a pull "
                       "request number (PR 123), a commit hash or an issue key.")
            return out
        if out["intent"]["how"] == "default":
            out["notes"].append(_DEFAULT_NOTE)
        if kind == "hotspots":
            return self._finish(out, retrieve.hotspots(self.client, s), s, self._hotspot_summary)

        # 3. which component ("which endpoints call X": `endpoints` is the kind of answer wanted, not part of X's name)
        wanted, said = answer_type(q)
        if wanted:
            skip += (said,)
        res = self._resolve(q, read, index, s, kind, skip, component, context)
        out["notes"] += res.notes
        out["resolved"] = [c.public() for c in res.resolved]
        out["alternatives"] = [c.public() for c in res.alternatives]
        landscape = kind == "coverage" and res.status in ("not_found", "none_named")
        if landscape and res.words:
            out["notes"].append(f"No component matches {', '.join(res.words)}: coverage is shown for all entry points.")
        if not landscape and res.status in ("not_found", "none_named", "needs_choice"):
            return self._unresolved(out, res, kind, named)
        if res.resolved:
            out["context"] = {"components": [{"node": c.entry.id, "score": round(c.score, 3)} for c in res.resolved], "intent": kind}

        # 4. ask TIA, 5. rank
        if kind == "coverage":
            found = retrieve.coverage(self.client, res.resolved, s, repository, only_api=wanted == "endpoint")
            if found is None:
                out["notes"].append("Coverage is kept per entry point; for other code the tests that exercise it are listed instead.")
                kind = "tests"
                out["intent"] = {**out["intent"], "value": "tests"}
                found = retrieve.component_rows(self.client, kind, res.resolved, s, repository)
            return self._finish(out, found, s, self._coverage_summary if kind == "coverage" else self._component_summary, res)
        if kind == "flow":
            return self._finish(out, retrieve.flows(self.client, index, res.resolved, s, repository), s, self._flow_summary, res)
        found = retrieve.component_rows(self.client, kind, res.resolved, s, repository, focus=out["intent"].get("focus"),
                                        only_type=wanted if kind in ("consumers", "dependencies") else None)
        if kind == "tests" and not found.answers:
            # TIA attaches tests to code, not to routes: for an entry point its coverage view is where its tests are listed
            eps = [c for c in res.resolved if c.entry.type in ("endpoint", "listener")]
            cov = retrieve.coverage(self.client, eps, s, repository) if eps else None
            if cov is not None and cov.answers:
                out["notes"].append("TIA's graph attaches no test to this entry point itself; its coverage view (the technical aspects "
                                    "of the entry point and the tests that address each) is shown instead.")
                out["intent"] = {**out["intent"], "value": "coverage"}
                return self._finish(out, cov, s, self._coverage_summary, res)
        return self._finish(out, found, s, self._component_summary, res)

    # ---- steps --------------------------------------------------------------------------------------------------------------------
    def _resolve(self, q: str, read: Optional[dict], index, s: Settings, kind: str, skip: tuple, component: Optional[str],
                 context: Optional[dict]) -> Resolution:
        if component is not None:
            e = index.by_id.get(component)
            if e is None:
                return Resolution("not_found", notes=[f"No component with the id {component} is in the current graph."])
            return Resolution("ok", [Candidate(e, 1.0, "chosen", "chosen by the user")], close=1)
        semantic = (lambda t: self.semantic(index, t)) if self.semantic is not None else None
        prefer = "endpoint" if kind in ("flow", "coverage") else None
        only_tests = kind == "covers"

        def _resolve(text: str, use_semantic: bool = True) -> Resolution:
            return resolve(text, index, s, only_tests=only_tests, prefer_type=prefer, skip=skip,
                           semantic=semantic if use_semantic else None)

        # LLM aliases first when present (synonyms like terminate -> cancel_job), then mentions+aliases, then the raw question
        res = Resolution("none_named")
        tried = []
        if read and read.get("aliases"):
            tried.append(" ".join(read["aliases"]))
        if read and (read.get("mentions") or read.get("aliases")):
            tried.append(" ".join([*(read.get("mentions") or []), *(read.get("aliases") or [])]))
        tried.append(q)
        texts, seen_text = [], set()
        for text in tried:
            text = " ".join(text.split())
            if text and text not in seen_text:
                seen_text.add(text)
                texts.append(text)
        for i, text in enumerate(texts):
            cand = _resolve(text, use_semantic=(i == len(texts) - 1))
            if cand.status in ("ok", "ambiguous") and cand.resolved:
                res = cand
                break
            if cand.status == "needs_choice" and (res.status in ("none_named", "not_found") or not res.alternatives):
                res = cand
            elif res.status in ("none_named", "not_found") and cand.status != "none_named":
                res = cand
        # when many weak route/path hits pad a needs_choice, keep only the strong name hits if they fit
        if res.status == "needs_choice":
            strong = [c for c in res.alternatives
                      if c.match in ("exact_name", "endpoint", "node_id", "identifier_words") and c.score >= 0.90]
            if 1 <= len(strong) <= s.max_resolved:
                res = Resolution("ok" if len(strong) == 1 else "ambiguous", strong,
                                 [c for c in res.alternatives if c not in strong][:s.max_alternatives],
                                 close=len(strong), words=res.words, unknown=res.unknown, hint=res.hint, notes=res.notes)
        if res.status == "not_found" and kind == "covers":
            res.notes.append("\"What does it cover\" is asked of a test, and no test matches. For the tests of a component ask "
                             "\"which tests cover ...\".")
        if res.status == "none_named" and kind != "coverage" and context and context.get("components"):
            kept = [Candidate(index.by_id[c["node"]], float(c.get("score") or 1.0), "follow_up", "the component of the previous question")
                    for c in context["components"] if c.get("node") in index.by_id]
            if kind == "covers":
                kept = [c for c in kept if c.entry.type == "test"]
            if kept:
                return Resolution("ok" if len(kept) == 1 else "ambiguous", kept, close=len(kept), notes=res.notes)
        return res

    def _unresolved(self, out: dict, res: Resolution, kind: str, named: list) -> dict:
        if res.status == "needs_choice":
            out["status"] = "needs_choice"
            out["summary"] = (f"{res.close} components fit \"{' '.join(res.words) or out['question']}\" about equally, too many to answer "
                              "them all. Choose one of the alternatives, or name it more exactly (its class, its file).")
        elif res.status == "none_named" and named:           # the question is only about the change, and TIA has no report for it
            what = ", ".join(f"{_ANCHOR_WORDS[a['type']]} {a['value']}" for a in named)
            out.update(status="not_found", summary=_NOT_ANALYSED, intent={"value": "change", "how": "anchor", "matched": what})
            out["notes"] = [n for n in out["notes"] if n != _DEFAULT_NOTE]
        elif res.status == "none_named":
            out["status"] = "no_component"
            out["summary"] = "The question names no component. Name a function, an endpoint (GET /path), a class, a test or a file."
        else:
            out["status"] = "not_found"
            out["summary"] = "No component in the analysed code matches" + (f" \"{' '.join(res.words)}\"." if res.words else " the question.")
        return out

    def _finish(self, out: dict, found, s: Settings, summarise, res: Optional[Resolution] = None) -> dict:
        out["answers"] = ([{"rank": i, **a} for i, a in enumerate(found.answers[:s.top_n], 1)] if found.ranked
                          else top(found.answers, s.top_n))
        out["answers_total"] = len(found.answers)
        out["totals"] = found.totals
        out["notes"] += found.notes
        for x in found.limits:
            if x not in out["limits"]:
                out["limits"].append(x)
        if not out["answers"]:
            out["status"] = "empty"
        elif res is not None and res.status == "ambiguous":
            out["status"] = "ambiguous"
        out["summary"] = summarise(out)
        if self.llm is not None and out["answers"]:
            text = self.llm.word(out)
            if text:
                out["summary_rules"], out["summary"], out["summary_by"] = out["summary"], text, "llm"
        return out

    # ---- summaries: counts TIA gave, in a sentence -------------------------------------------------------------------------------------
    @staticmethod
    def _shown(out: dict) -> str:
        n, total = len(out["answers"]), out["answers_total"]
        return "" if not n else (f" All {n} are shown." if n == total and n > 1 else f" The top {n} of {total} are shown." if n < total else "")

    def _component_summary(self, out: dict) -> str:
        kind = out["intent"]["value"]
        parts = []
        for t in out["totals"]:
            name = t["component"]
            if kind == "consumers":
                text = f"{name} is used by {_plural(t.get('consumers', 0), 'component')}"
                if t.get("consumers"):
                    text += f", {t.get('entry_points', 0)} of them entry points"
                if t.get("services"):
                    text += f", in {_plural(t['services'], 'other service')}"
                if t.get("tests"):
                    text += f"; {_plural(t['tests'], 'test is', 'tests are')} attached"
            elif kind == "dependencies":
                text = f"{name} depends on {_plural(t.get('dependencies', 0), 'component')}"
                extra = [_plural(t[k], label) for k, label in (("data", "data item"), ("topics", "topic"),
                                                               ("endpoints_of_other_services", "endpoint of other services",)) if t.get(k)]
                if extra:
                    text += f" ({', '.join(extra)})"
            elif kind == "tests":
                text = f"{name} is exercised by {_plural(t.get('tests', 0), 'test')}"
                if t.get("tests"):
                    text += f": {t.get('direct', 0)} directly, {t.get('through_callers', 0)} through its callers"
            else:
                text = (f"{name} is attached to {_plural(t.get('attached_to', 0), 'component')} and exercises "
                        f"{t.get('also_exercises', 0)} more through them")
            parts.append(text + ".")
        if not parts:
            return "TIA could not answer for the resolved component."
        lead = f"{len(parts)} components fit the words about equally; each is answered. " if out["status"] == "ambiguous" else ""
        return lead + " ".join(parts) + self._shown(out)

    def _flow_summary(self, out: dict) -> str:
        if not out["answers"]:
            return "TIA has no flow to show for the resolved component."
        return " ".join(f"{a['name']} runs {_plural(a['lines_total'] - 1, 'step')}." for a in out["answers"])

    def _coverage_summary(self, out: dict) -> str:
        parts = []
        for t in out["totals"]:
            if t["component"] == "all entry points":
                parts.append(f"{t.get('percent')}% of {t.get('aspects')} technical aspects over {t.get('entry_points')} entry points and pages "
                             f"are covered ({t.get('covered')} covered, {t.get('partial')} partial, {t.get('missing')} missing), from "
                             f"{t.get('automated_tests')} automated and {t.get('written_tests')} written tests. The entry points with the "
                             "largest gaps come first.")
            else:
                parts.append(f"{t['component']}: {t.get('covered')} of {t.get('total')} technical aspects covered ({t.get('percent')}%), "
                             f"{t.get('missing')} missing. The missing ones come first.")
        return " ".join(parts) + self._shown(out)

    def _hotspot_summary(self, out: dict) -> str:
        t = out["totals"][0] if out["totals"] else {}
        if not out["answers"]:
            return "TIA lists no component that several entry points share."
        text = f"{_plural(t.get('shared_components', 0), 'component is', 'components are')} shared by two or more entry points; the most shared come first."
        if t.get("rule_gaps"):
            text += f" TIA also lists {_plural(t['rule_gaps'], 'rule gap')} (a rule one consumer applies and another does not)."
        return text + self._shown(out)

    def _change_summary(self, out: dict) -> str:
        t = out["totals"][0]
        of = f" of {t['repository']}" if t.get("repository") else ""
        pr = f", pull request {t['pull_request']}" if t.get("pull_request") else ""
        rev = f", revision {t['revision']}" if t.get("revision") else ""
        return (f"Analysis {t['component']}{of}{pr}{rev} (status {t.get('status')}): {_plural(t.get('findings', 0), 'finding')} besides "
                f"what TIA could not determine (see limits)." + self._shown(out))
