"""Fills {ontology_context} in the extraction prompt. DRAFT: not wired into Pulse; the Pulse loader was never supplied.
Usage:  from ontology_context_hook import build_ontology_context
        text, top_functions = build_ontology_context(product_line, block_text)
Product line is the customer-selected one for the document. Always writes the product line and every Function description;
writes SubFunction descriptions only for the top_k Functions ranked most relevant to the block (keyword ranking here;
an embedding ranker can replace rank_functions without changing anything else)."""
import json, math, re, collections, os
_HERE = os.path.dirname(os.path.abspath(__file__))
_CTX = [json.loads(l) for l in open(os.path.join(_HERE, 'capability_context_v6.jsonl'))]
_tok = lambda t: collections.Counter(re.findall(r'[a-z0-9]{3,}', t.lower()))
_DF = collections.Counter(w for c in _CTX if c['level'] == 'Function' for w in set(_tok(c['context_text'])))
def rank_functions(product_line, text):
    q = _tok(text); scored = []
    for c in (c for c in _CTX if c['level'] == 'Function' and c['product_line'] == product_line):
        t = _tok(c['context_text'] + ' ' + ' '.join(c['subfunctions']))
        scored.append((sum(min(q[w], 3) * math.log(1 + 97 / max(1, _DF[w])) for w in q if w in t), c['name']))
    return [n for _, n in sorted(scored, reverse=True)]
def build_ontology_context(product_line, block_text, top_k=3, provenance=True):
    top = rank_functions(product_line, block_text)[:top_k]
    pl = next(c for c in _CTX if c['level'] == 'ProductLine' and c['name'] == product_line)
    out = ['PRODUCT LINE: ' + pl['context_text']]
    for f in (c for c in _CTX if c['level'] == 'Function' and c['product_line'] == product_line):
        out.append('FUNCTION: ' + f['context_text'] + (('  PROVENANCE: ' + f['provenance_text']) if provenance and f.get('provenance_text') else ''))
        if f['name'] in top:
            for s in (x for x in _CTX if x['level'] == 'SubFunction' and x['product_line'] == product_line and x['function'] == f['name']):
                out.append('  SUBFUNCTION: ' + s['context_text'] + (('  PROVENANCE: ' + s['provenance_text']) if provenance and s.get('provenance_text') else ''))
        else:
            out.append('  SubFunctions: ' + '; '.join(f['subfunctions']))
    return '\n'.join(out), top
if __name__ == '__main__':
    import sys
    t, top = build_ontology_context(sys.argv[1], sys.argv[2]); print(t[:1500]); print('...top functions:', top)
