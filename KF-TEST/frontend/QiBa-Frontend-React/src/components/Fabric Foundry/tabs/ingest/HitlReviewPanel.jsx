import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import IconButton from "@mui/material/IconButton";
import { Tooltip } from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { showAlert } from "../../../../common/AlertMessage";
import { REVIEW_ACTIONS } from "../../ingestStudioConstants";
import {
  getHitlReview,
  getHitlReviewHistory,
  listHitlReviews,
  recordHitlDecision,
  recordHitlDecisionsBulk,
  retryHitlWrite,
} from "../../fabricFoundryService";

const QUEUE_TABS = [
  {
    id: "nodes",
    label: "Node admission",
    hint: "Decide new node or reuse an existing one",
    queueTypes: ["NODE_ADMISSION"],
  },
  {
    id: "context",
    label: "Context resolution",
    hint: "View-only · relationship impacts for the selected node",
    queueTypes: ["CONTEXT_RESOLUTION", "UNRESOLVED_TARGET"],
  },
];

function statusChipClass(status) {
  if (status === "PENDING") return "ff-chip-amber";
  if (status === "APPROVED") return "ff-chip-green";
  return "ff-chip-gray";
}

function needsEntity(action) {
  return action === "APPROVE_REUSE" || action === "APPROVE_REUSE_WITH_ALIAS";
}

function availableReviewActions(hasCandidates) {
  return REVIEW_ACTIONS.filter(
    (option) => !needsEntity(option.value) || hasCandidates
  );
}

function asList(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function confidenceOf(item) {
  const raw =
    item?.fusion_score ??
    item?.confidence ??
    item?.score ??
    item?.lexical_score ??
    item?.rrf_score ??
    item?.similarity ??
    item?.extraction_confidence;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

function confidenceLabel(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return value <= 1 ? `${Math.round(value * 100)}%` : `${Math.round(value)}%`;
}

function incomingEntity(review) {
  const incoming = review?.mapping_context_json?.incoming_entity || {};
  if (!incoming.name && !incoming.temporary_id) return null;
  return {
    name: incoming.name || incoming.temporary_id || "Entity",
    type: incoming.node_type || review?.ontology_context_json?.kg_node_type || "",
    description: incoming.description || "",
    confidence: confidenceOf(incoming),
  };
}

function unwrapCandidate(item, { requireEntityId = false } = {}) {
  if (!item || typeof item !== "object") return null;
  const nested =
    item.candidate && typeof item.candidate === "object" ? item.candidate : item;
  const raw = nested.raw && typeof nested.raw === "object" ? nested.raw : {};
  const entityId =
    nested.entity_id ||
    raw.entity_id ||
    item.entity_id ||
    "";
  if (requireEntityId && !entityId) return null;
  const label =
    nested.name_display ||
    nested.name ||
    raw.name_display ||
    raw.name ||
    item.name ||
    item.target_value ||
    item.other_value ||
    entityId;
  if (!label) return null;
  const type =
    nested.kg_node_type ||
    nested.node_type ||
    nested.labels?.[0] ||
    raw.kg_node_type ||
    raw.labels?.[0] ||
    item.node_type ||
    item.target_type ||
    item.other_type ||
    "";
  return {
    entity_id: entityId ? String(entityId) : "",
    label: String(label),
    type,
    score: confidenceOf(item) ?? confidenceOf(nested),
    lexical: confidenceOf({ fusion_score: item.lexical_score ?? nested.lexical_score }),
    semantic:
      item.semantic_source === "unavailable"
        ? null
        : confidenceOf({
            fusion_score: item.semantic_score ?? nested.semantic_score,
          }),
    reason: item.justification || item.reason || item.rationale || "",
  };
}

function collectNodeCandidates(review) {
  const rows = [];
  const seen = new Set();
  asList(review?.mapping_context_json?.candidate_scores).forEach((item) => {
    const candidate = unwrapCandidate(item, { requireEntityId: true });
    if (!candidate?.entity_id) return;
    if (seen.has(candidate.entity_id)) return;
    seen.add(candidate.entity_id);
    rows.push(candidate);
  });
  return rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 3);
}

function resolutionKey(item, index = 0) {
  if (!item || typeof item !== "object") return `rel-${index}`;
  return [
    item.rel_type || "",
    item.direction || "",
    item.target_value || item.other_value || "",
    item.target_type || item.other_type || "",
    item.source_entity_id || "",
    String(index),
  ].join("|");
}

function collectResolutions(review) {
  const rows = [];
  const seen = new Set();
  const push = (item) => {
    if (!item || typeof item !== "object") return;
    const relType = item.rel_type || "";
    const target = item.target_value || item.other_value || "";
    if (!relType && !target && !asList(item.candidates).length) return;
    const key = `${relType}|${item.direction || ""}|${target}|${item.source_entity_id || ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(item);
  };
  asList(review?.context_resolution_json).forEach(push);
  asList(review?.relationship_evidence_json).forEach(push);
  asList(review?.execution_plan_json?.context_resolutions).forEach(push);
  asList(review?.mapping_context_json?.proposed_outgoing).forEach(push);
  asList(review?.mapping_context_json?.proposed_incoming).forEach(push);
  return rows;
}

function collectContextCandidates(resolution) {
  const rows = [];
  const seen = new Set();
  asList(resolution?.candidates).forEach((item) => {
    const candidate = unwrapCandidate(item);
    if (!candidate) return;
    if (seen.has(candidate.entity_id)) return;
    seen.add(candidate.entity_id);
    rows.push(candidate);
  });
  return rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 3);
}

function flattenContextItems(review) {
  if (!review?.review_id) return [];
  const source = incomingEntity(review);
  return collectResolutions(review).map((resolution, index) => {
    const target = resolution.target_value || resolution.other_value || "";
    const targetType = resolution.target_type || resolution.other_type || "";
    const relType = resolution.rel_type || "RELATES";
    const direction = resolution.direction || "outgoing";
    const sourceName = source?.name || "Entity";
    const sourceType = source?.type || "";
    const candidateCount = asList(resolution.candidates).length;
    const conf = confidenceOf(resolution);
    return {
      review_id: `${review.review_id}::ctx::${resolutionKey(resolution, index)}`,
      parent_review_id: review.review_id,
      isContextItem: true,
      queue_type: "CONTEXT_RESOLUTION",
      status: review.status,
      priority: review.priority,
      write_status: review.write_status,
      plan_id: review.plan_id,
      short_summary:
        direction === "incoming"
          ? `${target || "?"} ${relType} ${sourceName}`
          : `${sourceName} ${relType} ${target || "?"}`.trim(),
      decision_question:
        resolution.justification ||
        `Which ${targetType || "node"} does "${sourceName}" ${relType}?`,
      sourceName,
      sourceType,
      sourceDescription: source?.description || "",
      targetType,
      candidateCount,
      confidence: conf,
      resolution,
    };
  });
}

function nodeListLabel(item) {
  if (!item) return "";
  const entity = incomingEntity(item);
  if (entity?.name) {
    return entity.type ? `${entity.type}: ${entity.name}` : entity.name;
  }
  return item.short_summary || item.plan_id || item.review_id || "";
}

function preferredAction(candidates) {
  return candidates?.length ? "APPROVE_REUSE" : "APPROVE_AS_NEW";
}

function resolveBulkDecision(item, cachedReview) {
  const review = cachedReview || item;
  const candidates = collectNodeCandidates(review);
  let nextAction =
    review?.execution_plan_json?.action_hint || preferredAction(candidates);
  if (needsEntity(nextAction) && !candidates[0]?.entity_id) {
    nextAction = "APPROVE_AS_NEW";
  }
  const entityId = needsEntity(nextAction) ? candidates[0]?.entity_id || "" : "";
  return {
    review_id: item.review_id,
    action: nextAction,
    notes: "bulk submit",
    selected_entity_id: entityId || undefined,
  };
}

function collectCandidates(row, review) {
  if (row?.isContextItem || row?.resolution) {
    return collectContextCandidates(row.resolution);
  }
  if (
    row?.queue_type === "CONTEXT_RESOLUTION" ||
    row?.queue_type === "UNRESOLVED_TARGET"
  ) {
    const resolution =
      collectResolutions(review || row)[0] ||
      asList(review?.context_resolution_json)[0];
    const fromResolution = collectContextCandidates(resolution);
    if (fromResolution.length) return fromResolution;
  }
  return collectNodeCandidates(review || row);
}

function relationshipView(resolution) {
  if (!resolution?.rel_type && !resolution?.target_value && !resolution?.other_value) {
    return null;
  }
  return {
    relType: resolution.rel_type || "",
    direction: resolution.direction || "",
    target: resolution.target_value || resolution.other_value || "",
    targetType: resolution.target_type || resolution.other_type || "",
    justification: resolution.justification || resolution.reason_code || "",
    confidence: confidenceOf(resolution),
  };
}

function reviewProvenance(review, resolution) {
  const provenance = review?.provenance_json || {};
  const source = review?.source_context_json || {};
  const documentContext = review?.document_context_json || {};
  const fileName =
    (typeof provenance.source_document === "string" && provenance.source_document) ||
    source.source_file ||
    documentContext.source_file ||
    (typeof provenance.source_file === "string" && provenance.source_file) ||
    "";
  const page = source.page_number ?? provenance.page_number ?? null;
  const document =
    fileName || page != null
      ? { name: fileName || "Source document", page }
      : null;
  const excerpt = source.masked_text || source.source_text || source.excerpt || "";
  const entity = incomingEntity(review);
  const relationship = relationshipView(resolution);
  const mapping = review?.mapping_context_json || {};
  const scores = mapping.score_breakdown || {};
  const contextLine = [
    provenance.product_line_name || documentContext.product_line_name,
    provenance.domain_display_name,
    provenance.classified_node_type || entity?.type,
    source.block_type,
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    document,
    excerpt,
    entity,
    relationship,
    contextLine,
    matchScore: confidenceOf(mapping) ?? confidenceOf(scores),
    lexical: confidenceOf({ fusion_score: scores.lexical_score }),
    semantic: confidenceOf({ fusion_score: scores.semantic_score }),
  };
}

function reviewPlan(review) {
  const plan = review?.execution_plan_json || {};
  const targets = asList(plan.write_targets).map((target) =>
    typeof target === "string" ? target : target?.store || target?.name || ""
  );
  return {
    actionHint: plan.action_hint || plan.recommended_action || "",
    rationale:
      plan.rationale || plan.explanation || plan.reason || review?.reason_code || "",
    writeTargets: targets.filter(Boolean),
  };
}

export default function HitlReviewPanel({ scope, jobLabel }) {
  const [queueTab, setQueueTab] = useState("nodes");
  const [allItems, setAllItems] = useState([]);
  const [selectedByTab, setSelectedByTab] = useState({});
  const [detail, setDetail] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [panelMode, setPanelMode] = useState("edit");
  const [action, setAction] = useState("APPROVE_AS_NEW");
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [editAction, setEditAction] = useState("APPROVE_AS_NEW");
  const [editEntityId, setEditEntityId] = useState("");
  const [editCandidates, setEditCandidates] = useState([]);
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [bulkSaving, setBulkSaving] = useState(false);
  const loadedDetailId = useRef("");
  const detailCache = useRef({});
  const [parentVersion, setParentVersion] = useState(0);

  const activeTab = QUEUE_TABS.find((tab) => tab.id === queueTab) || QUEUE_TABS[0];
  const nodeItems = useMemo(
    () =>
      (allItems || []).filter(
        (item) =>
          item.status === "PENDING" && item.queue_type === "NODE_ADMISSION"
      ),
    [allItems]
  );
  const selectedNodeId =
    (selectedByTab.nodes &&
      nodeItems.some((item) => item.review_id === selectedByTab.nodes) &&
      selectedByTab.nodes) ||
    nodeItems[0]?.review_id ||
    "";
  const contextItems = useMemo(() => {
    if (!selectedNodeId) return [];
    const base =
      nodeItems.find((item) => item.review_id === selectedNodeId) || null;
    if (!base) return [];
    const richer =
      (detail?.review_id === selectedNodeId && detail) ||
      detailCache.current[selectedNodeId]?.item ||
      base;
    return flattenContextItems(richer);
  }, [selectedNodeId, nodeItems, detail, parentVersion]);
  const visibleTabs = QUEUE_TABS.filter(
    (tab) => tab.id !== "context" || contextItems.length > 0
  );
  const items = queueTab === "context" ? contextItems : nodeItems;
  const selectedId =
    (selectedByTab[queueTab] &&
      items.some((item) => item.review_id === selectedByTab[queueTab]) &&
      selectedByTab[queueTab]) ||
    items[0]?.review_id ||
    "";
  const selectedRow = items.find((item) => item.review_id === selectedId) || null;
  const parentReviewId = selectedRow?.parent_review_id || selectedId;
  const isContextView =
    queueTab === "context" || Boolean(selectedRow?.isContextItem);
  const checkedCount = checkedIds.size;
  const allNodesSelected =
    nodeItems.length > 0 &&
    nodeItems.every((item) => checkedIds.has(item.review_id));
  const someNodesSelected =
    !allNodesSelected &&
    nodeItems.some((item) => checkedIds.has(item.review_id));

  const setSelectedId = (reviewId) => {
    setSelectedByTab((prev) =>
      prev[queueTab] === reviewId ? prev : { ...prev, [queueTab]: reviewId }
    );
  };

  const toggleChecked = (reviewId, event) => {
    event?.stopPropagation?.();
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(reviewId)) next.delete(reviewId);
      else next.add(reviewId);
      return next;
    });
  };

  const toggleSelectAllNodes = () => {
    if (allNodesSelected) {
      setCheckedIds(new Set());
      return;
    }
    setCheckedIds(new Set(nodeItems.map((item) => item.review_id)));
  };

  const loadList = useCallback(async ({ silent } = {}) => {
    if (!scope?.ingestion_batch_id) return;
    if (!silent) setLoading(true);
    try {
      const res = await listHitlReviews(scope, { status: "PENDING" });
      const merged = (res?.items || []).filter((item) => item.status === "PENDING");
      setAllItems(merged);
    } catch (e) {
      showAlert(e.message || "Failed to load HITL queue", "error");
      setAllItems([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    setSelectedByTab({});
    setCheckedIds(new Set());
    setDetail(null);
    setHistory([]);
    loadedDetailId.current = "";
    detailCache.current = {};
    loadList();
  }, [loadList]);

  useEffect(() => {
    setCheckedIds((prev) => {
      if (!prev.size) return prev;
      const valid = new Set(nodeItems.map((item) => item.review_id));
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [nodeItems]);

  useEffect(() => {
    setEditingId("");
  }, [queueTab]);

  useEffect(() => {
    setSelectedByTab((prev) => {
      if (!prev.context) return prev;
      const next = { ...prev };
      delete next.context;
      return next;
    });
  }, [selectedNodeId]);

  useEffect(() => {
    if (queueTab === "context" && contextItems.length === 0) {
      setQueueTab("nodes");
    }
  }, [queueTab, contextItems.length, selectedNodeId]);

  useEffect(() => {
    let cancelled = false;
    const fetchId =
      selectedRow?.parent_review_id ||
      selectedId ||
      (queueTab === "context" ? selectedNodeId : "");
    const applyDetail = (item, events = []) => {
      setDetail(item);
      setHistory(events);
      const row =
        selectedRow?.parent_review_id === item.review_id
          ? selectedRow
          : items.find((entry) => entry.parent_review_id === item.review_id) ||
            selectedRow;
      const nextCandidates = collectCandidates(row, item);
      setSelectedEntityId(nextCandidates[0]?.entity_id || "");
      const hinted =
        item?.execution_plan_json?.action_hint || preferredAction(nextCandidates);
      setAction(
        needsEntity(hinted) && !nextCandidates.length
          ? "APPROVE_AS_NEW"
          : hinted
      );
    };
    async function loadDetail() {
      if (!fetchId || !scope) return;
      const cached = detailCache.current[fetchId];
      if (cached) {
        loadedDetailId.current = fetchId;
        applyDetail(cached.item, cached.history);
        return;
      }
      try {
        const [item, historyRes] = await Promise.all([
          getHitlReview(fetchId, scope),
          getHitlReviewHistory(fetchId, scope).catch(() => ({ events: [] })),
        ]);
        if (cancelled) return;
        loadedDetailId.current = fetchId;
        const events = historyRes?.events || [];
        detailCache.current[fetchId] = { item, history: events };
        setParentVersion((n) => n + 1);
        applyDetail(item, events);
      } catch (e) {
        if (!cancelled) {
          showAlert(e.message || "Failed to load review", "error");
          loadedDetailId.current = "";
          setDetail(null);
          setHistory([]);
        }
      }
    }
    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedId, selectedRow, selectedNodeId, queueTab, items, scope]);

  const submitDecision = async (review, nextAction, entityId, nextNotes) => {
    const reviewId = review.parent_review_id || review.review_id;
    const payload = {
      action: nextAction,
      notes: nextNotes || "",
    };
    if (needsEntity(nextAction) && entityId) {
      payload.selected_entity_id = entityId;
    }
    return recordHitlDecision(reviewId, scope, payload);
  };

  const parentOf = (row) =>
    (detail &&
      (detail.review_id === (row?.parent_review_id || row?.review_id) ||
        detail.review_id === row?.review_id) &&
      detail) ||
    detailCache.current[row?.parent_review_id || row?.review_id]?.item ||
    row;

  const handleDecide = async () => {
    const current = parentOf(selectedRow);
    if (!current?.review_id) return;
    const nodeCandidates = collectNodeCandidates(current);
    const nextAction =
      needsEntity(action) && !nodeCandidates.length ? "APPROVE_AS_NEW" : action;
    if (needsEntity(nextAction) && !selectedEntityId) {
      showAlert("Select a candidate before saving this status.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await submitDecision(
        selectedRow || current,
        nextAction,
        selectedEntityId,
        null
      );
      showAlert(
        `Decision ${res.reviewer_action} · write ${res.execution_status}`,
        "success"
      );
      const refreshId = current.review_id;
      loadedDetailId.current = "";
      delete detailCache.current[refreshId];
      await loadList({ silent: true });
      const refreshed = await getHitlReview(refreshId, scope);
      const historyRes = await getHitlReviewHistory(refreshId, scope).catch(
        () => ({ events: [] })
      );
      const events = historyRes?.events || [];
      detailCache.current[refreshId] = { item: refreshed, history: events };
      loadedDetailId.current = refreshId;
      setParentVersion((n) => n + 1);
      setDetail(refreshed);
      setHistory(events);
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Decision failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDecisions = async (mode) => {
    if (isContextView) return;
    const targets =
      mode === "reject-all"
        ? nodeItems
        : nodeItems.filter((item) => checkedIds.has(item.review_id));
    if (!targets.length) {
      showAlert(
        mode === "reject-all"
          ? "No pending node reviews to reject."
          : "Select at least one node review.",
        "error"
      );
      return;
    }
    if (mode === "reject-all" || mode === "reject-selected") {
      const label =
        mode === "reject-all"
          ? `Reject all ${targets.length} pending node review${
              targets.length === 1 ? "" : "s"
            }?`
          : `Reject ${targets.length} selected review${
              targets.length === 1 ? "" : "s"
            }?`;
      if (!window.confirm(label)) return;
    }
    const decisions =
      mode === "submit-selected"
        ? targets.map((item) =>
            resolveBulkDecision(item, detailCache.current[item.review_id]?.item)
          )
        : targets.map((item) => ({
            review_id: item.review_id,
            action: "REJECT",
            notes: mode === "reject-all" ? "bulk reject all" : "bulk reject",
          }));
    setBulkSaving(true);
    setSaving(true);
    try {
      const result = await recordHitlDecisionsBulk(scope, decisions);
      result.succeeded.forEach((row) => {
        delete detailCache.current[row.review_id];
      });
      setCheckedIds(new Set());
      loadedDetailId.current = "";
      await loadList({ silent: true });
      setParentVersion((n) => n + 1);
      if (result.failed.length && result.succeeded.length) {
        showAlert(
          `Bulk complete · ${result.succeeded.length} saved, ${result.failed.length} failed`,
          "error"
        );
      } else if (result.failed.length) {
        showAlert(
          result.failed[0]?.message ||
            `Bulk failed for ${result.failed.length} review(s)`,
          "error"
        );
      } else {
        const verb =
          mode === "submit-selected" ? "Submitted" : "Rejected";
        showAlert(
          `${verb} ${result.succeeded.length} review${
            result.succeeded.length === 1 ? "" : "s"
          }`,
          "success"
        );
      }
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Bulk decision failed", "error");
    } finally {
      setBulkSaving(false);
      setSaving(false);
    }
  };

  const renderBulkBar = () => {
    if (isContextView || !nodeItems.length) return null;
    const busy = saving || bulkSaving;
    return (
      <div className="ff-hitl-bulk-bar" role="toolbar" aria-label="Bulk HITL actions">
        <label className="ff-hitl-bulk-select">
          <input
            type="checkbox"
            checked={allNodesSelected}
            ref={(el) => {
              if (el) el.indeterminate = someNodesSelected;
            }}
            disabled={busy}
            onChange={toggleSelectAllNodes}
            aria-label="Select all pending node reviews"
          />
          <span>
            {allNodesSelected
              ? "All selected"
              : checkedCount
                ? `${checkedCount} selected`
                : "Select all"}
          </span>
        </label>
        <div className="ff-hitl-bulk-actions">
          <button
            type="button"
            className="ff-btn ff-btn-ghost ff-hitl-bulk-btn"
            disabled={busy || !nodeItems.length}
            onClick={() => handleBulkDecisions("reject-all")}
          >
            Reject all
          </button>
          <button
            type="button"
            className="ff-btn ff-btn-ghost ff-hitl-bulk-btn"
            disabled={busy || !checkedCount}
            onClick={() => handleBulkDecisions("reject-selected")}
          >
            Reject selected
          </button>
          <button
            type="button"
            className="ff-btn ff-btn-primary ff-hitl-bulk-btn"
            disabled={busy || !checkedCount}
            onClick={() => handleBulkDecisions("submit-selected")}
          >
            {bulkSaving ? "Submitting…" : "Submit selected"}
          </button>
        </div>
      </div>
    );
  };

  const startInlineEdit = async (item, event) => {
    event.stopPropagation();
    setEditingId(item.review_id);
    const parent = parentOf(item);
    const listed = collectCandidates(item, parent);
    const hinted =
      parent?.execution_plan_json?.action_hint || preferredAction(listed);
    setEditAction(
      needsEntity(hinted) && !listed.length ? "APPROVE_AS_NEW" : hinted
    );
    if (listed.length) {
      setEditCandidates(listed);
      setEditEntityId(listed[0]?.entity_id || "");
      return;
    }
    try {
      const full = await getHitlReview(item.parent_review_id || item.review_id, scope);
      detailCache.current[full.review_id] = {
        item: full,
        history: detailCache.current[full.review_id]?.history || [],
      };
      setParentVersion((n) => n + 1);
      const nextCandidates = collectCandidates(item, full);
      setEditCandidates(nextCandidates);
      setEditEntityId(nextCandidates[0]?.entity_id || "");
      const nextHinted =
        full?.execution_plan_json?.action_hint || preferredAction(nextCandidates);
      setEditAction(
        needsEntity(nextHinted) && !nextCandidates.length
          ? "APPROVE_AS_NEW"
          : nextHinted
      );
    } catch (e) {
      setEditCandidates([]);
      setEditEntityId("");
      setEditAction("APPROVE_AS_NEW");
    }
  };

  const saveInlineStatus = async (item) => {
    const nextAction =
      needsEntity(editAction) && !editCandidates.length
        ? "APPROVE_AS_NEW"
        : editAction;
    if (needsEntity(nextAction) && !editEntityId) {
      showAlert("Select a candidate before saving this status.", "error");
      return;
    }
    setSaving(true);
    try {
      const reviewId = item.parent_review_id || item.review_id;
      const review = parentOf(item)?.review_id === reviewId
        ? parentOf(item)
        : await getHitlReview(reviewId, scope);
      const res = await submitDecision(item, nextAction, editEntityId, null);
      showAlert(`Status saved · ${res.status}`, "success");
      setEditingId("");
      loadedDetailId.current = "";
      delete detailCache.current[review.review_id || reviewId];
      await loadList({ silent: true });
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Decision failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRetryWrite = async () => {
    const current = parentOf(selectedRow);
    if (!current?.review_id) return;
    setSaving(true);
    try {
      const res = await retryHitlWrite(current.review_id, scope);
      showAlert(`Write retry: ${res.execution_status}`, "success");
      const refreshed = await getHitlReview(current.review_id, scope);
      const historyRes = await getHitlReviewHistory(current.review_id, scope).catch(
        () => ({ events: [] })
      );
      const events = historyRes?.events || [];
      detailCache.current[current.review_id] = { item: refreshed, history: events };
      loadedDetailId.current = current.review_id;
      setParentVersion((n) => n + 1);
      setDetail(refreshed);
      setHistory(events);
    } catch (e) {
      showAlert(e.message || "Retry failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const visibleDetail =
    (detail &&
      (detail.review_id === parentReviewId ||
        items.some(
          (item) =>
            item.review_id === detail.review_id ||
            item.parent_review_id === detail.review_id
        )) &&
      detail) ||
    detailCache.current[parentReviewId]?.item ||
    null;
  const candidates = collectCandidates(selectedRow, visibleDetail);
  const decisionActions = availableReviewActions(
    !isContextView && candidates.length > 0
  );
  const effectiveAction = decisionActions.some((option) => option.value === action)
    ? action
    : "APPROVE_AS_NEW";
  const provenance = reviewProvenance(
    visibleDetail,
    selectedRow?.resolution ||
      (queueTab === "context" ? collectResolutions(visibleDetail)[0] : null)
  );
  const plan = reviewPlan(visibleDetail);
  const listLoading = loading && !allItems.length;
  const displayTitle =
    isContextView
      ? selectedRow?.short_summary || ""
      : nodeListLabel(visibleDetail || selectedRow) ||
        selectedRow?.short_summary ||
        visibleDetail?.short_summary ||
        visibleDetail?.plan_id ||
        "";
  const displayQuestion = isContextView
    ? selectedRow?.decision_question ||
      provenance.relationship?.justification ||
      "Inspect how this node connects in the knowledge graph."
    : selectedRow?.decision_question ||
      visibleDetail?.decision_question ||
      "Record a reviewer decision.";
  const displayQueueType = isContextView
    ? "Relationship impact"
    : visibleDetail?.queue_type || "NODE_ADMISSION";
  const noNodeCandidates = !isContextView && !candidates.length;
  const parentEntityLabel =
    provenance.entity?.name ||
    selectedRow?.sourceName ||
    nodeListLabel(visibleDetail) ||
    "Parent entity";

  return (
    <div className="ff-hitl-layout">
      <div className="ff-card ff-hitl-card">
        <div className="ff-card-head-row">
          <div>
            <span className="ff-cap-panel-kicker">HITL</span>
            <h2>Review queue</h2>
            <p className="ff-card-intro" style={{ marginBottom: 0 }}>
              {activeTab.hint}
              {jobLabel ? ` · ${jobLabel}` : ""}
              {scope?.ingestion_batch_id
                ? ` · ${scope.ingestion_batch_id}`
                : ""}
            </p>
          </div>
          <div
            className="ff-view-toggle"
            data-mode={panelMode}
            role="tablist"
            aria-label="HITL view"
          >
            <span className="ff-view-toggle-thumb" aria-hidden="true" />
            <Tooltip title="Edit" arrow placement="bottom">
              <button
                type="button"
                role="tab"
                className={`ff-view-toggle-btn ${
                  panelMode === "edit" ? "is-active" : ""
                }`}
                aria-label="Edit"
                aria-selected={panelMode === "edit"}
                onClick={() => setPanelMode("edit")}
              >
                <EditOutlinedIcon fontSize="small" />
              </button>
            </Tooltip>
            <Tooltip title="Review" arrow placement="bottom">
              <button
                type="button"
                role="tab"
                className={`ff-view-toggle-btn ${
                  panelMode === "review" ? "is-active" : ""
                }`}
                aria-label="Review"
                aria-selected={panelMode === "review"}
                onClick={() => setPanelMode("review")}
              >
                <VisibilityOutlinedIcon fontSize="small" />
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="ff-tabs ff-hitl-queue-tabs" role="tablist">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              className={`ff-tab${queueTab === tab.id ? " active" : ""}`}
              aria-selected={queueTab === tab.id}
              onClick={() => {
                if (tab.id === queueTab) return;
                setQueueTab(tab.id);
              }}
            >
              {tab.label}
              {tab.id === "context" && contextItems.length
                ? ` (${contextItems.length})`
                : ""}
            </button>
          ))}
        </div>

        {panelMode === "review" ? (
          listLoading ? (
            <div className="ff-loading">Loading reviews…</div>
          ) : items.length === 0 ? (
            <p className="ff-muted-note">
              {isContextView
                ? "This node has no nested relationship evidence."
                : "No node admission reviews pending for this job."}
            </p>
          ) : (
            <div className="ff-hierarchy-grid ff-hitl-grid">
              <div className="ff-hierarchy-grid-head">
                <span className="ff-hierarchy-grid-label">
                  Review · {activeTab.label}
                </span>
                <span className="ff-muted-note" style={{ margin: 0 }}>
                  {items.length} item{items.length === 1 ? "" : "s"}
                </span>
              </div>
              {renderBulkBar()}
              <div className="ff-hierarchy-table-wrap">
                <table className="ff-hierarchy-table ff-hitl-grid-table">
                  <thead>
                    <tr>
                      {!isContextView ? (
                        <th scope="col" className="ff-hitl-check-col">
                          <span className="ff-sr-only">Select</span>
                        </th>
                      ) : null}
                      <th scope="col">
                        {isContextView ? "Relationship" : "Entity"}
                      </th>
                      <th scope="col">
                        {isContextView ? "Endpoints" : "Match"}
                      </th>
                      <th scope="col">Priority</th>
                      <th scope="col">Status</th>
                      {!isContextView ? <th scope="col">Write</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const editing = !isContextView && editingId === item.review_id;
                      const entity = item.isContextItem
                        ? null
                        : incomingEntity(item);
                      const matchCount = item.isContextItem
                        ? Number(item.candidateCount) || 0
                        : collectNodeCandidates(item).length;
                      const matchLabel =
                        matchCount === 0
                          ? item.isContextItem
                            ? "No targets"
                            : "New entity"
                          : `${matchCount} candidate${matchCount === 1 ? "" : "s"}`;
                      return (
                        <tr
                          key={item.review_id}
                          className={`ff-hrow ${
                            selectedId === item.review_id ? "is-selected" : ""
                          }`}
                          onClick={() => {
                            setSelectedId(item.review_id);
                            setPanelMode("edit");
                          }}
                        >
                          {!isContextView ? (
                            <td
                              className="ff-hitl-check-col"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={checkedIds.has(item.review_id)}
                                disabled={saving || bulkSaving}
                                aria-label={`Select ${nodeListLabel(item)}`}
                                onChange={(e) =>
                                  toggleChecked(item.review_id, e)
                                }
                              />
                            </td>
                          ) : null}
                          <td>
                            <strong className="ff-hitl-summary">
                              {item.isContextItem
                                ? item.short_summary || item.plan_id
                                : nodeListLabel(item)}
                            </strong>
                            {item.isContextItem ? (
                              <span className="ff-table-sub">
                                {[
                                  item.resolution?.rel_type,
                                  item.resolution?.direction,
                                  item.resolution?.target_type ||
                                    item.resolution?.other_type,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            ) : entity?.type ? (
                              <span className="ff-table-sub">{entity.type}</span>
                            ) : null}
                          </td>
                          <td>
                            <span
                              className={`ff-chip ${
                                matchCount === 0 ? "is-skip" : "is-applicable"
                              }`}
                            >
                              {matchLabel}
                            </span>
                          </td>
                          <td>{item.priority || "—"}</td>
                          <td
                            className="ff-hcell-state"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isContextView ? (
                              <span className="ff-chip ff-chip-gray">View only</span>
                            ) : editing ? (
                              <div className="ff-hitl-status-edit">
                                <select
                                  className="ff-input"
                                  value={
                                    availableReviewActions(editCandidates.length > 0).some(
                                      (option) => option.value === editAction
                                    )
                                      ? editAction
                                      : "APPROVE_AS_NEW"
                                  }
                                  onChange={(e) => setEditAction(e.target.value)}
                                >
                                  {availableReviewActions(editCandidates.length > 0).map(
                                    (option) => (
                                      <option key={option.value} value={option.value}>
                                        {option.label}
                                      </option>
                                    )
                                  )}
                                </select>
                                {needsEntity(editAction) && editCandidates.length ? (
                                  <select
                                    className="ff-input"
                                    value={editEntityId}
                                    onChange={(e) =>
                                      setEditEntityId(e.target.value)
                                    }
                                  >
                                    {editCandidates.map((candidate) => (
                                      <option
                                        key={candidate.entity_id}
                                        value={candidate.entity_id}
                                      >
                                        {candidate.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : null}
                                <button
                                  type="button"
                                  className="ff-btn ff-btn-primary ff-hitl-inline-btn"
                                  disabled={saving}
                                  onClick={() => saveInlineStatus(item)}
                                >
                                  {saving ? "Saving…" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  className="ff-btn ff-btn-ghost ff-hitl-inline-btn"
                                  onClick={() => setEditingId("")}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="ff-hitl-status-cell">
                                <span
                                  className={`ff-chip ${statusChipClass(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                                {item.status === "PENDING" ? (
                                  <Tooltip title="Edit status" arrow>
                                    <IconButton
                                      size="small"
                                      aria-label="Edit status"
                                      onClick={(e) => startInlineEdit(item, e)}
                                    >
                                      <EditOutlinedIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                ) : null}
                              </div>
                            )}
                          </td>
                          {!isContextView ? (
                            <td>{item.write_status || "—"}</td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : (
          <div className="ff-md-split ff-ctx-md-split ff-hitl-md-split">
            <div className="ff-md-master">
              <div className="ff-md-master-head">
                {isContextView ? "Relationships" : "Queue"}
              </div>
              {renderBulkBar()}
              <div className="ff-md-tree">
                {listLoading ? (
                  <div className="ff-loading">Loading reviews…</div>
                ) : items.length === 0 ? (
                  <p className="ff-muted-note" style={{ padding: 12 }}>
                    {isContextView
                      ? "This node has no nested relationship evidence."
                      : "No node admission reviews pending."}
                  </p>
                ) : (
                  items.map((item) => {
                    const entity = item.isContextItem
                      ? null
                      : incomingEntity(item);
                    const matchCount = item.isContextItem
                      ? Number(item.candidateCount) || 0
                      : collectNodeCandidates(item).length;
                    const kindLine = item.isContextItem
                      ? [
                          item.resolution?.rel_type || "RELATES",
                          item.resolution?.direction,
                          matchCount
                            ? `${matchCount} match${matchCount === 1 ? "" : "es"}`
                            : "no matches",
                          "view only",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : [
                          entity?.type,
                          matchCount
                            ? `${matchCount} match${matchCount === 1 ? "" : "es"}`
                            : "approve as new",
                          item.status,
                        ]
                          .filter(Boolean)
                          .join(" · ");
                    return (
                      <div
                        key={item.review_id}
                        className={`ff-md-row ${
                          selectedId === item.review_id ? "is-selected" : ""
                        } ${
                          !isContextView && checkedIds.has(item.review_id)
                            ? "is-checked"
                            : ""
                        }`}
                      >
                        {!isContextView ? (
                          <label
                            className="ff-hitl-row-check"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={checkedIds.has(item.review_id)}
                              disabled={saving || bulkSaving}
                              aria-label={`Select ${nodeListLabel(item)}`}
                              onChange={(e) =>
                                toggleChecked(item.review_id, e)
                              }
                            />
                          </label>
                        ) : null}
                        <button
                          type="button"
                          className="ff-md-row-main"
                          onClick={() => setSelectedId(item.review_id)}
                        >
                          <span
                            className={`ff-md-dot ${
                              item.status === "PENDING"
                                ? "is-skip"
                                : item.status === "APPROVED"
                                  ? "is-applicable"
                                  : "is-not-applicable"
                            }`}
                            aria-hidden
                          />
                          <span className="ff-md-row-text">
                            <span className="ff-md-row-name">
                              {item.isContextItem
                                ? item.short_summary || item.plan_id
                                : nodeListLabel(item)}
                            </span>
                            <span className="ff-md-row-kind">{kindLine}</span>
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="ff-md-detail">
              {!visibleDetail ? (
                <div className="ff-md-empty">
                  {isContextView
                    ? "Select a relationship to inspect impacts."
                    : "Select a review item to decide."}
                </div>
              ) : isContextView ? (
                <div className="ff-md-detail-inner ff-hitl-detail-board ff-hitl-rel-board">
                  <div className="ff-hitl-detail-band ff-hitl-rel-hero">
                    <div className="ff-md-detail-top">
                      <div>
                        <div className="ff-md-kind">{displayQueueType}</div>
                        <h3 className="ff-md-detail-title">{displayTitle}</h3>
                        <p className="ff-md-detail-desc">{displayQuestion}</p>
                      </div>
                      <span className="ff-chip ff-chip-gray">View only</span>
                    </div>
                    <p className="ff-hitl-viewonly-banner">
                      Decisions are recorded on <strong>Node admission</strong> for{" "}
                      <strong>{parentEntityLabel}</strong>. This tab shows
                      relationship impacts only.
                    </p>
                    <div className="ff-hitl-impact-row" aria-label="Impact summary">
                      <span className="ff-hitl-impact-chip is-source">
                        Parent · {parentEntityLabel}
                      </span>
                      {provenance.relationship?.direction ? (
                        <span className="ff-hitl-impact-chip is-direction">
                          {provenance.relationship.direction}
                        </span>
                      ) : null}
                      {provenance.relationship?.confidence != null ? (
                        <span className="ff-hitl-impact-chip is-score">
                          Edge {confidenceLabel(provenance.relationship.confidence)}
                        </span>
                      ) : null}
                      {plan.writeTargets.map((target) => (
                        <span
                          key={target}
                          className="ff-hitl-impact-chip is-write"
                        >
                          Writes {target}
                        </span>
                      ))}
                      <span className="ff-hitl-impact-chip is-count">
                        {candidates.length
                          ? `${candidates.length} endpoint candidate${
                              candidates.length === 1 ? "" : "s"
                            }`
                          : "No endpoint candidates"}
                      </span>
                    </div>
                  </div>

                  <div className="ff-hitl-detail-band ff-hitl-rel-graph">
                    <h4>Relationship</h4>
                    <div
                      className="ff-hitl-triplet ff-hitl-triplet--vivid"
                      role="group"
                      aria-label="Relationship triplet"
                    >
                      <span className="ff-hitl-triplet-node is-source">
                        <em>
                          {provenance.entity?.type ||
                            selectedRow?.sourceType ||
                            "Source"}
                        </em>
                        <strong>
                          {provenance.entity?.name ||
                            selectedRow?.sourceName ||
                            "Entity"}
                        </strong>
                      </span>
                      <span className="ff-hitl-triplet-rel is-rel">
                        {provenance.relationship?.relType ||
                          selectedRow?.resolution?.rel_type ||
                          "RELATES"}
                        {provenance.relationship?.direction ||
                        selectedRow?.resolution?.direction
                          ? ` · ${
                              provenance.relationship?.direction ||
                              selectedRow?.resolution?.direction
                            }`
                          : ""}
                      </span>
                      <span className="ff-hitl-triplet-node is-target">
                        <em>
                          {provenance.relationship?.targetType ||
                            selectedRow?.targetType ||
                            "Target"}
                        </em>
                        <strong>
                          {provenance.relationship?.target ||
                            selectedRow?.resolution?.target_value ||
                            selectedRow?.resolution?.other_value ||
                            "—"}
                        </strong>
                      </span>
                    </div>
                    {provenance.relationship?.justification ? (
                      <p className="ff-hitl-hint is-rel">
                        {provenance.relationship.justification}
                      </p>
                    ) : null}
                    {provenance.document || provenance.excerpt ? (
                      <div className="ff-hitl-rel-source">
                        {provenance.document ? (
                          <p className="ff-muted-note" style={{ marginTop: 8 }}>
                            <strong>{provenance.document.name}</strong>
                            {provenance.document.page != null
                              ? ` · p.${provenance.document.page}`
                              : ""}
                            {provenance.contextLine
                              ? ` · ${provenance.contextLine}`
                              : ""}
                          </p>
                        ) : null}
                        {provenance.excerpt ? (
                          <p className="ff-hitl-plan-note">{provenance.excerpt}</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="ff-hitl-detail-band ff-hitl-rel-candidates">
                    <span className="ff-hitl-side-label">
                      Endpoint candidates
                      {candidates.length ? ` · top ${candidates.length}` : ""}
                    </span>
                    {candidates.length ? (
                      <div className="ff-hitl-cand-cards">
                        {candidates.map((candidate, index) => {
                          const pct =
                            candidate.score == null
                              ? 0
                              : candidate.score <= 1
                                ? Math.round(candidate.score * 100)
                                : Math.min(100, Math.round(candidate.score));
                          return (
                            <div
                              key={candidate.entity_id}
                              className={`ff-hitl-cand-card is-rank-${Math.min(index + 1, 3)}`}
                            >
                              <span className="ff-hitl-cand-rank">#{index + 1}</span>
                              <div className="ff-hitl-cand-body">
                                <strong>{candidate.label}</strong>
                                <em>
                                  {candidate.type || "Node"}
                                  {candidate.lexical != null
                                    ? ` · lex ${confidenceLabel(candidate.lexical)}`
                                    : ""}
                                  {candidate.semantic != null
                                    ? ` · sem ${confidenceLabel(candidate.semantic)}`
                                    : ""}
                                </em>
                                <span
                                  className="ff-hitl-cand-meter"
                                  aria-hidden
                                >
                                  <i style={{ width: `${pct}%` }} />
                                </span>
                              </div>
                              <span className="ff-hitl-cand-score">
                                {confidenceLabel(candidate.score)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="ff-hitl-hint">
                        No ranked endpoint matches for this relationship yet.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="ff-md-detail-inner ff-hitl-detail-board">
                  <div className="ff-hitl-detail-band">
                    <div className="ff-md-detail-top">
                      <div>
                        <div className="ff-md-kind">{displayQueueType}</div>
                        <h3 className="ff-md-detail-title">{displayTitle}</h3>
                        <p className="ff-md-detail-desc">{displayQuestion}</p>
                      </div>
                      <span className={`ff-chip ${statusChipClass(visibleDetail.status)}`}>
                        {visibleDetail.status}
                      </span>
                    </div>
                    {plan.actionHint || plan.rationale ? (
                      <p className="ff-hitl-plan-note">
                        {plan.actionHint ? (
                          <strong>
                            {REVIEW_ACTIONS.find((item) => item.value === plan.actionHint)
                              ?.label || plan.actionHint}
                          </strong>
                        ) : null}
                        {plan.writeTargets.length
                          ? ` · writes ${plan.writeTargets.join(", ")}`
                          : ""}
                        {plan.rationale ? ` · ${plan.rationale}` : ""}
                      </p>
                    ) : null}
                  </div>

                  <div className="ff-hitl-detail-split">
                    <div className="ff-hitl-detail-band ff-hitl-evidence">
                      <h4>Incoming entity</h4>
                      {provenance.entity ? (
                        <>
                          <span className="ff-hitl-triplet-node ff-hitl-triplet-node--solo">
                            <em>{provenance.entity.type || "Entity"}</em>
                            <strong>{provenance.entity.name}</strong>
                          </span>
                          {provenance.entity.description ? (
                            <p className="ff-hitl-hint">
                              {provenance.entity.description}
                            </p>
                          ) : null}
                          <ul className="ff-hitl-kv">
                            {provenance.entity.confidence != null ? (
                              <li>
                                <span>Extraction</span>
                                <strong>
                                  {confidenceLabel(provenance.entity.confidence)}
                                </strong>
                              </li>
                            ) : null}
                            {provenance.matchScore != null ? (
                              <li>
                                <span>Mapping</span>
                                <strong>
                                  {confidenceLabel(provenance.matchScore)}
                                  {provenance.lexical != null
                                    ? ` · lexical ${confidenceLabel(provenance.lexical)}`
                                    : ""}
                                  {provenance.semantic != null
                                    ? ` · semantic ${confidenceLabel(provenance.semantic)}`
                                    : ""}
                                </strong>
                              </li>
                            ) : null}
                          </ul>
                        </>
                      ) : (
                        <p className="ff-muted-note">
                          No incoming entity payload on this review.
                        </p>
                      )}
                      {noNodeCandidates ? (
                        <p className="ff-hitl-hint is-accent">
                          No eligible KG match — approve as a new node to admit
                          this entity.
                        </p>
                      ) : null}
                      {provenance.document ? (
                        <p className="ff-muted-note" style={{ marginTop: 8 }}>
                          <strong>{provenance.document.name}</strong>
                          {provenance.document.page != null
                            ? ` · p.${provenance.document.page}`
                            : ""}
                          {provenance.contextLine
                            ? ` · ${provenance.contextLine}`
                            : ""}
                        </p>
                      ) : null}
                      {provenance.excerpt ? (
                        <p className="ff-hitl-plan-note">{provenance.excerpt}</p>
                      ) : null}
                      {history.length ? (
                        <div className="ff-hitl-graph">
                          <span>History</span>
                          {history.map((event) => (
                            <p key={event.event_id || `${event.action}-${event.created_at}`}>
                              {event.action || event.event_type || "Event"}
                              {event.status_before || event.status_after
                                ? ` · ${event.status_before || "—"} → ${event.status_after || "—"}`
                                : ""}
                              {event.reviewer_notes ? ` · ${event.reviewer_notes}` : ""}
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="ff-hitl-detail-side">
                      <div className="ff-hitl-detail-band">
                        <span className="ff-hitl-side-label">
                          Identity candidates
                          {candidates.length ? ` · top ${candidates.length}` : ""}
                        </span>
                        {candidates.length ? (
                          <div className="ff-hitl-candidate-list">
                            {candidates.map((candidate) => (
                              <label
                                key={candidate.entity_id}
                                className={`ff-hitl-candidate ${
                                  selectedEntityId === candidate.entity_id
                                    ? "is-selected"
                                    : ""
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="hitl-candidate-nodes"
                                  checked={selectedEntityId === candidate.entity_id}
                                  disabled={visibleDetail.status !== "PENDING"}
                                  onChange={() =>
                                    setSelectedEntityId(candidate.entity_id)
                                  }
                                />
                                <span>
                                  <strong>{candidate.label}</strong>
                                  <em>
                                    {confidenceLabel(candidate.score)}
                                    {candidate.type ? ` · ${candidate.type}` : ""}
                                    {candidate.lexical != null
                                      ? ` · lex ${confidenceLabel(candidate.lexical)}`
                                      : ""}
                                    {candidate.semantic != null
                                      ? ` · sem ${confidenceLabel(candidate.semantic)}`
                                      : ""}
                                  </em>
                                </span>
                              </label>
                            ))}
                          </div>
                        ) : noNodeCandidates ? (
                          <p className="ff-hitl-hint is-accent">
                            New entity — use <strong>Approve as new</strong> to
                            create this node in the graph.
                          </p>
                        ) : (
                          <p className="ff-muted-note">No ranked candidates.</p>
                        )}
                      </div>
                      {visibleDetail.status === "PENDING" ? (
                        <div className="ff-hitl-detail-band ff-hitl-decision-band">
                          <label className="ff-field ff-hitl-compact-field">
                            <span>Decision</span>
                            <select
                              className="ff-input"
                              value={effectiveAction}
                              onChange={(e) => setAction(e.target.value)}
                            >
                              {decisionActions.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="ff-hitl-save-row">
                            <button
                              type="button"
                              className="ff-btn ff-btn-primary"
                              disabled={saving}
                              onClick={handleDecide}
                            >
                              {saving ? "Saving…" : "Save"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="ff-hitl-detail-band">
                          <p>
                            <strong>{visibleDetail.reviewer_action}</strong> by{" "}
                            {visibleDetail.reviewer_id || "—"} · write{" "}
                            {visibleDetail.write_status}
                          </p>
                          {visibleDetail.write_status === "FAILED" ||
                          visibleDetail.write_status === "PENDING" ? (
                            <button
                              type="button"
                              className="ff-btn ff-btn-ghost"
                              disabled={saving}
                              onClick={handleRetryWrite}
                            >
                              Retry approved write
                            </button>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
