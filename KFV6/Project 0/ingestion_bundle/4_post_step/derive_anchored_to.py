"""Pipeline post-step: derive ANCHORED_TO edges. The model never emits ANCHORED_TO.
Input: extracted nodes (dicts with type, value, confidence, spine_node) plus the block's product line.
Rule: one primary edge per node, only for Requirement, Rule, Control, Process, DataEntity, System, UserStory, only when
spine_node names a SubFunction of that product line (Function-level or empty anchors give no edge). Only nodes with confidence > 0.90 should be written."""
import csv, collections, os
_HERE = os.path.dirname(os.path.abspath(__file__))
ANCHORABLE = {'Requirement', 'Rule', 'Control', 'Process', 'DataEntity', 'System', 'UserStory'}
def _load():
    sf = collections.defaultdict(set)
    for r in csv.DictReader(open(os.path.join(_HERE, '..', '2_spine_preload', 'spine_preload.tsv')), delimiter='\t'): sf[r['product_line']].add(r['subfunction'])
    return sf
_SF = _load()
def derive(nodes, product_line, threshold=0.90):
    edges = []
    for n in nodes:
        if n.get('type') not in ANCHORABLE or float(n.get('confidence') or 0) <= threshold: continue
        k = str(n.get('spine_node') or '').split(' / ')[-1].split(' > ')[-1].strip()
        if k in _SF[product_line]: edges.append({'rel_type': 'ANCHORED_TO', 'from_type': n['type'], 'from_value': n['value'], 'to_type': 'SubFunction', 'to_value': k})
    return edges
