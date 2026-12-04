import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Tooltip } from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { showAlert } from "../../../common/AlertMessage";
import {
  asList,
  getContextualizationPage,
  getDomainContextualization,
  getOntologyVersionDetail,
  getOntologyVersions,
  listIngestionCustomers,
  newRequestId,
  persistDomainContextualization,
  pickId,
  pickLabel,
  savedDecisionLabel,
} from "../fabricFoundryService";
import {
  ContextualizationMasterDetail,
  ContextualizationReviewTable,
} from "./contextualizationViews";

const STATE_OPTIONS = [
  {
    value: "applicable",
    label: "Applicable",
    short: "Applicable",
    tip: "Applicable — include this in the customer ontology",
  },
  {
    value: "not_applicable",
    label: "Not applicable",
    short: "Not applicable",
    tip: "Not applicable — exclude this after save",
  },
  {
    value: "skip",
    label: "Decide Later",
    short: "Decide Later",
    tip: "Decide Later — leave this undecided. It is not saved and stays editable.",
  },
];

function cloneTree(productLines = []) {
  return structuredClone(productLines);
}

function walkItems(productLines, visit) {
  for (const pl of productLines || []) {
    visit(pl, "product_line", null, null);
    for (const fn of pl.functions || []) {
      visit(fn, "function", pl, null);
      for (const sf of fn.sub_functions || []) {
        visit(sf, "sub_function", fn, pl);
      }
    }
  }
}

function childList(item, keys) {
  for (const key of keys) {
    if (Array.isArray(item?.[key])) return item[key];
  }
  return null;
}

function normalizeSpineItem(item) {
  const functions = childList(item, ["functions", "Functions"]);
  const subFunctions = childList(item, [
    "sub_functions",
    "subfunctions",
    "subFunctions",
  ]);
  const next = {
    ...item,
    id: item?.id || item?.canonical_id,
    configured: item?.configured === true,
    applicable: item?.applicable === true,
    locked: item?.locked === true,
    alias: item?.alias ?? null,
  };
  if (functions) next.functions = functions.map(normalizeSpineItem);
  if (subFunctions) next.sub_functions = subFunctions.map(normalizeSpineItem);
  return next;
}

function mergeLevel(primaryList = [], secondaryList = [], childKey) {
  const map = new Map();
  const order = [];
  const absorb = (item) => {
    const id = String(item.id);
    if (!map.has(id)) {
      const copy = { ...item };
      if (childKey) copy[childKey] = [...(item[childKey] || [])];
      map.set(id, copy);
      order.push(id);
      return;
    }
    if (!childKey) return;
    const existing = map.get(id);
    const nextChildKey = childKey === "functions" ? "sub_functions" : null;
    existing[childKey] = mergeLevel(
      existing[childKey] || [],
      item[childKey] || [],
      nextChildKey
    );
  };
  primaryList.forEach(absorb);
  secondaryList.forEach(absorb);
  return order.map((id) => map.get(id));
}

function lockAsAddition(item) {
  const next = normalizeSpineItem({
    ...item,
    applicable: true,
    configured: true,
    locked: true,
  });
  next.applicable = true;
  next.configured = true;
  next.locked = true;
  if (next.functions) next.functions = next.functions.map(lockAsAddition);
  if (next.sub_functions) next.sub_functions = next.sub_functions.map(lockAsAddition);
  return next;
}

function hasItemId(list, id) {
  return (list || []).some((item) => String(item.id) === String(id));
}

function findFunction(productLines, functionId) {
  for (const pl of productLines) {
    const found = (pl.functions || []).find(
      (item) => String(item.id) === String(functionId)
    );
    if (found) return found;
  }
  return null;
}

function placeAdditions(productLines, additions = {}) {
  (additions.product_lines || []).forEach((pl) => {
    const next = lockAsAddition(pl);
    if (!hasItemId(productLines, next.id)) productLines.push(next);
  });

  (additions.functions || []).forEach((fn) => {
    const parentId = fn.parent_product_line_id || fn.product_line_id || fn.parent_id;
    const parent = productLines.find((pl) => String(pl.id) === String(parentId));
    if (!parent) return;
    parent.functions = parent.functions || [];
    const next = lockAsAddition(fn);
    if (!hasItemId(parent.functions, next.id)) parent.functions.push(next);
  });

  (additions.sub_functions || []).forEach((sf) => {
    const parentId = sf.parent_function_id || sf.function_id || sf.parent_id;
    const parent = findFunction(productLines, parentId);
    if (!parent) return;
    parent.sub_functions = parent.sub_functions || [];
    const next = lockAsAddition(sf);
    if (!hasItemId(parent.sub_functions, next.id)) parent.sub_functions.push(next);
  });

  return productLines;
}

function mergeDisplayTree(persisted, canonicalDelta) {
  const persistedPl = cloneTree(persisted?.product_lines || []).map(normalizeSpineItem);
  const deltaPl = cloneTree(canonicalDelta?.product_lines || []).map(normalizeSpineItem);
  const productLines = mergeLevel(persistedPl, deltaPl, "functions");
  placeAdditions(productLines, persisted?.additions);
  return { product_lines: productLines };
}

function applyDecision(item, nextState) {
  if (nextState === "skip") {
    item.configured = false;
    item.applicable = false;
    item.skipped = true;
    return;
  }
  item.skipped = false;
  item.configured = true;
  item.applicable = nextState === "applicable";
}

function formatChangeSummary(summary, fallback = "No summary") {
  if (summary == null || summary === "") return fallback;
  if (typeof summary === "string") return summary;
  if (typeof summary !== "object") return String(summary);

  const parts = [];
  if (summary.operation) parts.push(String(summary.operation));
  const source = summary.source;
  if (source && typeof source === "object") {
    const name = source.ontology_name || source.ontology_id;
    if (name) {
      parts.push(
        source.ontology_version ? `${name} ${source.ontology_version}` : String(name)
      );
    }
  } else if (typeof source === "string") {
    parts.push(source);
  }
  const snapshot = summary.snapshot;
  if (snapshot && typeof snapshot === "object") {
    const counts = [
      snapshot.domains != null ? `${snapshot.domains} domains` : null,
      snapshot.product_lines != null
        ? `${snapshot.product_lines} product lines`
        : null,
      snapshot.functions != null ? `${snapshot.functions} functions` : null,
      snapshot.subfunctions != null
        ? `${snapshot.subfunctions} subfunctions`
        : null,
    ].filter(Boolean);
    if (counts.length) parts.push(counts.join(", "));
  }
  return parts.join(" · ") || fallback;
}

function displayText(value, fallback = "—") {
  if (value == null || value === "") return fallback;
  if (typeof value === "string" || typeof value === "number") return String(value);
  return formatChangeSummary(value, fallback);
}

function targetType(kind) {
  if (kind === "product_line") return "PRODUCT_LINE";
  if (kind === "function") return "FUNCTION";
  if (kind === "sub_function") return "SUB_FUNCTION";
  return "DOMAIN";
}

function aliasesOf(item) {
  if (Array.isArray(item?.aliases) && item.aliases.length) return item.aliases;
  if (item?.alias) return [item.alias];
  return [];
}

function collectBaseline(items) {
  const map = {};
  walkItems(items.product_lines, (item) => {
    map[item.id] = {
      applicable: !!item.applicable,
      configured: !!item.configured,
      alias: item.alias ?? null,
      locked: !!item.locked,
    };
  });
  return map;
}

function treeHasUnsavedChanges(draftTree, baseline, pendingAdditions) {
  if (!draftTree) return false;
  if (pendingAdditions?.length) return true;
  let dirty = false;
  walkItems(draftTree.product_lines, (item) => {
    if (dirty || item.locked || String(item.id).startsWith("local-add-")) return;
    const base = baseline?.[item.id];
    if (!base) {
      dirty = true;
      return;
    }
    const aliasNow = item.alias ?? null;
    if ((aliasNow || null) !== (base.alias || null)) {
      dirty = true;
      return;
    }
    if (!!item.configured !== !!base.configured) {
      dirty = true;
      return;
    }
    if (item.configured && !!item.applicable !== !!base.applicable) {
      dirty = true;
    }
  });
  return dirty;
}

export default function CustomerContextualizationTab({
  customerId,
  customerName,
  onCustomerSelect,
  onContinueToIngest,
  leaveGuardRef,
}) {
  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [pageState, setPageState] = useState(null);
  const [domains, setDomains] = useState([]);
  const [selectedDomainId, setSelectedDomainId] = useState("");
  const [domainDetail, setDomainDetail] = useState(null);
  const [versions, setVersions] = useState([]);
  const [expandedVersion, setExpandedVersion] = useState("");
  const [versionDetails, setVersionDetails] = useState({});
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [draftTree, setDraftTree] = useState(null);
  const [baseline, setBaseline] = useState({});
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadingDomain, setLoadingDomain] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [addingUnder, setAddingUnder] = useState(null);
  const [addName, setAddName] = useState("");
  const [addDescription, setAddDescription] = useState("");
  const [panelMode, setPanelMode] = useState("edit"); // edit = master-detail, review = table
  const [selectedItemId, setSelectedItemId] = useState("");
  const [leavePrompt, setLeavePrompt] = useState(null);
  const saveAttemptRef = useRef({ key: "", requestId: "" });
  const leavePromptRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadCustomers() {
      setLoadingCustomers(true);
      try {
        const res = await listIngestionCustomers();
        if (cancelled) return;
        setCustomers(res?.customers || []);
      } catch (e) {
        if (!cancelled) {
          showAlert(e.message || "Failed to load customers", "error");
          setCustomers([]);
        }
      } finally {
        if (!cancelled) setLoadingCustomers(false);
      }
    }
    loadCustomers();
    return () => {
      cancelled = true;
    };
  }, []);

  const customerOptions = useMemo(() => {
    if (!customerId || customers.some((c) => c.customer_id === customerId)) {
      return customers;
    }
    return [
      { customer_id: customerId, customer_name: customerName || customerId },
      ...customers,
    ];
  }, [customers, customerId, customerName]);

  const refreshPage = useCallback(async () => {
    if (!customerId) {
      setPageState(null);
      setDomains([]);
      setVersions([]);
      setSelectedDomainId("");
      setLoadingPage(false);
      return;
    }
    setLoadingPage(true);
    setError("");
    try {
      const [ctxPage, vers] = await Promise.all([
        getContextualizationPage(customerId),
        getOntologyVersions(customerId).catch(() => null),
      ]);
      setPageState(ctxPage);
      const domainList = asList(ctxPage, ["domains"]);
      setDomains(domainList);
      setVersions(asList(vers, ["versions"]));
      setSelectedDomainId((prev) => {
        if (prev && domainList.some((d) => String(pickId(d)) === String(prev))) {
          return prev;
        }
        return domainList[0] ? String(pickId(domainList[0])) : "";
      });
    } catch (e) {
      setError(e.message || "Failed to load contextualization");
    } finally {
      setLoadingPage(false);
    }
  }, [customerId]);

  useEffect(() => {
    refreshPage();
  }, [refreshPage]);

  useEffect(() => {
    saveAttemptRef.current = { key: "", requestId: "" };
    setAddingUnder(null);
    if (!customerId || !selectedDomainId) {
      setDomainDetail(null);
      setDraftTree(null);
      setBaseline({});
      setExpandedIds(new Set());
      setAddingUnder(null);
      setSelectedItemId("");
      setPanelMode("edit");
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingDomain(true);
      setError("");
      try {
        const detail = await getDomainContextualization(
          customerId,
          selectedDomainId
        );
        if (cancelled) return;
        setDomainDetail(detail);
        const merged = mergeDisplayTree(detail.persisted, detail.canonical_delta);
        setDraftTree(merged);
        setBaseline(collectBaseline(merged));
        setAddName("");
        setAddingUnder(null);
        setPanelMode("edit");
        const expandIds = [];
        (merged.product_lines || []).forEach((pl) => {
          expandIds.push(pl.id);
          (pl.functions || []).forEach((fn) => {
            if ((fn.sub_functions || []).length) expandIds.push(fn.id);
          });
        });
        setExpandedIds(new Set(expandIds));
        setSelectedItemId(expandIds[0] || "");
      } catch (e) {
        if (!cancelled) setError(e.message || "Failed to load domain");
      } finally {
        if (!cancelled) setLoadingDomain(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [customerId, selectedDomainId]);

  const toggleVersionExpand = async (ver) => {
    const key = String(ver);
    if (expandedVersion === key) {
      setExpandedVersion("");
      return;
    }
    setExpandedVersion(key);
    if (versionDetails[key] || !customerId) return;
    try {
      const detail = await getOntologyVersionDetail(customerId, key);
      setVersionDetails((prev) => ({ ...prev, [key]: detail }));
    } catch {
      setVersionDetails((prev) => ({
        ...prev,
        [key]: { error: "Could not load version detail." },
      }));
    }
  };

  const setItemState = (itemId, nextState) => {
    setDraftTree((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      walkItems(next.product_lines, (item, kind, parent, productLine) => {
        if (item.id !== itemId || item.locked) return;
        applyDecision(item, nextState);
        if (nextState !== "applicable") return;
        const ancestors =
          kind === "sub_function"
            ? [parent, productLine]
            : kind === "function"
              ? [parent]
              : [];
        ancestors.forEach((ancestor) => {
          if (
            ancestor &&
            !ancestor.locked &&
            !String(ancestor.id).startsWith("local-add-")
          ) {
            applyDecision(ancestor, "applicable");
          }
        });
      });
      return next;
    });
  };

  const setItemDescription = (itemId, description) => {
    setDraftTree((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      walkItems(next.product_lines, (item) => {
        if (item.id === itemId && !item.locked) item.description = description;
      });
      return next;
    });
  };

  const setItemAlias = (itemId, alias) => {
    setDraftTree((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      walkItems(next.product_lines, (item) => {
        if (item.id === itemId && !item.locked) item.alias = alias;
      });
      return next;
    });
  };

  const pendingAdditions = useMemo(() => {
    if (!draftTree) return [];
    const adds = [];
    walkItems(draftTree.product_lines, (item, kind) => {
      if (String(item.id).startsWith("local-add-")) {
        adds.push({ item, kind });
      }
    });
    return adds;
  }, [draftTree]);

  const hasUnsavedChanges = useMemo(
    () => treeHasUnsavedChanges(draftTree, baseline, pendingAdditions),
    [draftTree, baseline, pendingAdditions]
  );

  const discardDraftChanges = useCallback(() => {
    if (!domainDetail) {
      setDraftTree(null);
      setBaseline({});
      setAddingUnder(null);
      setAddName("");
      setAddDescription("");
      return;
    }
    const merged = mergeDisplayTree(
      domainDetail.persisted,
      domainDetail.canonical_delta
    );
    setDraftTree(merged);
    setBaseline(collectBaseline(merged));
    setAddingUnder(null);
    setAddName("");
    setAddDescription("");
  }, [domainDetail]);

  const closeLeavePrompt = useCallback(() => {
    leavePromptRef.current = null;
    setLeavePrompt(null);
  }, []);

  const requestLeave = useCallback(
    (proceed) => {
      if (typeof proceed !== "function") return;
      if (!hasUnsavedChanges) {
        proceed();
        return;
      }
      if (leavePromptRef.current) return;
      const prompt = {
        onSave: null,
        onDiscard: null,
      };
      prompt.onDiscard = () => {
        discardDraftChanges();
        closeLeavePrompt();
        proceed();
      };
      prompt.onSave = async () => {
        const ok = await handleSaveRef.current?.({
          keepPanelMode: true,
          silentSuccess: false,
        });
        if (!ok) return;
        closeLeavePrompt();
        proceed();
      };
      leavePromptRef.current = prompt;
      setLeavePrompt(prompt);
    },
    [hasUnsavedChanges, discardDraftChanges, closeLeavePrompt]
  );

  const handleSaveRef = useRef(null);

  useEffect(() => {
    if (!leaveGuardRef) return undefined;
    leaveGuardRef.current = {
      hasUnsavedChanges: () => hasUnsavedChanges,
      requestLeave,
    };
    return () => {
      leaveGuardRef.current = null;
    };
  }, [leaveGuardRef, hasUnsavedChanges, requestLeave]);

  useEffect(() => {
    const onBeforeUnload = (event) => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  const toggleExpanded = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildChanges = () => {
    if (!draftTree) return [];

    const applicability = new Map();
    const aliases = [];

    const remember = (item, kind, applicable) => {
      if (!item || item.locked || String(item.id).startsWith("local-add-")) return;
      applicability.set(item.id, {
        operation: "SET_APPLICABILITY",
        target: { type: targetType(kind), canonical_id: item.id },
        applicable: applicable === true,
      });
    };

    walkItems(draftTree.product_lines, (item, kind, parent, productLine) => {
      if (String(item.id).startsWith("local-add-")) return;

      const base = baseline[item.id];
      const aliasNow = item.alias ?? null;
      const aliasChanged = (aliasNow || null) !== ((base && base.alias) || null);
      if (aliasChanged && !item.locked) {
        aliases.push({
          operation: "SET_ALIAS",
          target: { type: targetType(kind), canonical_id: item.id },
          alias: aliasNow || "",
        });
      }

      if (item.locked || item.configured !== true) return;
      remember(item, kind, item.applicable === true);
      if (item.applicable !== true) return;

      if (kind === "sub_function") {
        remember(parent, "function", true);
        remember(productLine, "product_line", true);
      } else if (kind === "function") {
        remember(parent, "product_line", true);
      }
    });

    pendingAdditions.forEach(({ item, kind }) => {
      if (kind === "function") {
        const pl = (draftTree.product_lines || []).find(
          (line) => line.id === item._parent_product_line_id
        );
        remember(pl, "product_line", true);
      } else if (kind === "sub_function") {
        let parentFn = null;
        let parentPl = null;
        for (const pl of draftTree.product_lines || []) {
          parentFn = (pl.functions || []).find(
            (fn) => fn.id === item._parent_function_id
          );
          if (parentFn) {
            parentPl = pl;
            break;
          }
        }
        remember(parentFn, "function", true);
        remember(parentPl, "product_line", true);
      }
    });

    const applicabilityChanges = [];
    walkItems(draftTree.product_lines, (item) => {
      const change = applicability.get(item.id);
      if (change) applicabilityChanges.push(change);
    });

    const additions = [];
    pendingAdditions.forEach(({ item, kind }) => {
      const description = item.description || "";
      const itemAliases = aliasesOf(item);
      if (kind === "product_line") {
        additions.push({
          operation: "ADD_PRODUCT_LINE",
          product_line: {
            id: item.id.replace("local-add-", "pl-"),
            domain_id: selectedDomainId,
            name: item.name,
            description,
            aliases: itemAliases,
          },
        });
      } else if (kind === "function") {
        additions.push({
          operation: "ADD_FUNCTION",
          function: {
            id: item.id.replace("local-add-", "fn-"),
            parent_product_line_id: item._parent_product_line_id,
            name: item.name,
            description,
            aliases: itemAliases,
          },
        });
      } else if (kind === "sub_function") {
        additions.push({
          operation: "ADD_SUB_FUNCTION",
          sub_function: {
            id: item.id.replace("local-add-", "sf-"),
            parent_function_id: item._parent_function_id,
            name: item.name,
            description,
            aliases: itemAliases,
          },
        });
      }
    });

    return [...applicabilityChanges, ...aliases, ...additions];
  };

  const openAddCapabilities = (kind, parentId = null) => {
    setAddingUnder({ kind, parentId });
    setAddName("");
    setAddDescription("");
  };

  const confirmAddCapabilities = () => {
    if (!addName.trim() || !addingUnder) return;
    const { kind, parentId } = addingUnder;
    const description = addDescription.trim() || null;

    setDraftTree((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      const id = `local-add-${Date.now()}`;

      if (kind === "product_line") {
        if (!domainDetail?.operations?.can_add_product_line) return prev;
        next.product_lines.push({
          id,
          name: addName.trim(),
          description,
          applicable: true,
          alias: null,
          configured: true,
          locked: false,
          functions: [],
        });
        setExpandedIds((e) => new Set([...e, id]));
      } else if (kind === "function") {
        if (!domainDetail?.operations?.can_add_function) return prev;
        const pl = next.product_lines.find((p) => p.id === parentId);
        if (!pl) return prev;
        pl.functions = pl.functions || [];
        const fnId = id;
        pl.functions.push({
          id: fnId,
          name: addName.trim(),
          description,
          applicable: true,
          alias: null,
          configured: true,
          locked: false,
          sub_functions: [],
          _parent_product_line_id: parentId,
        });
        setExpandedIds((e) => new Set([...e, parentId, fnId]));
      } else if (kind === "sub_function") {
        if (!domainDetail?.operations?.can_add_sub_function) return prev;
        let parentFn = null;
        for (const pl of next.product_lines) {
          parentFn = (pl.functions || []).find((f) => f.id === parentId);
          if (parentFn) break;
        }
        if (!parentFn) return prev;
        parentFn.sub_functions = parentFn.sub_functions || [];
        parentFn.sub_functions.push({
          id,
          name: addName.trim(),
          description,
          applicable: true,
          alias: null,
          configured: true,
          locked: false,
          _parent_function_id: parentId,
        });
        setExpandedIds((e) => new Set([...e, parentId]));
      }
      return next;
    });

    setAddingUnder(null);
    setAddName("");
    setAddDescription("");
  };

  const handleSave = async ({ keepPanelMode = false } = {}) => {
    if (!customerId || !selectedDomainId) return false;
    const changes = buildChanges();
    if (!changes.length) {
      showAlert(
        "Choose Applicable or Not applicable for at least one item, or add an alias, before saving. Decide Later items are left unchanged.",
        "error"
      );
      return false;
    }
    const baseVersion =
      domainDetail?.customer_ontology_version ??
      pageState?.customer_ontology_version;
    if (baseVersion == null) {
      showAlert("Missing customer ontology version from contextualization.", "error");
      return false;
    }

    setSaving(true);
    setError("");
    const attemptKey = JSON.stringify(changes);
    const requestId =
      saveAttemptRef.current.key === attemptKey && saveAttemptRef.current.requestId
        ? saveAttemptRef.current.requestId
        : newRequestId();
    saveAttemptRef.current = { key: attemptKey, requestId };
    try {
      const res = await persistDomainContextualization(
        customerId,
        selectedDomainId,
        {
          customer_id: customerId,
          domain_id: selectedDomainId,
          base_customer_ontology_version: baseVersion,
          request_id: requestId,
          change_reason: "Customer domain contextualization",
          changes,
        }
      );
      const newVer = res?.customer_ontology_version;
      showAlert(
        newVer != null
          ? `Knowledge context saved. Customer ontology updated to version ${newVer}.`
          : "Knowledge context saved successfully.",
        "success"
      );
      await refreshPage();
      const detail = await getDomainContextualization(customerId, selectedDomainId);
      setDomainDetail(detail);
      const merged = mergeDisplayTree(detail.persisted, detail.canonical_delta);
      setDraftTree(merged);
      setBaseline(collectBaseline(merged));
      setVersionDetails({});
      setAddingUnder(null);
      setAddName("");
      setAddDescription("");
      if (!keepPanelMode) setPanelMode("review");
      saveAttemptRef.current = { key: "", requestId: "" };
      return true;
    } catch (e) {
      setError(e.message || "Save failed");
      showAlert(e.message || "Save failed", "error");
      return false;
    } finally {
      setSaving(false);
    }
  };
  handleSaveRef.current = handleSave;

  const configuredCount = domains.filter((d) => d.configured).length;
  const isFirstVisit = useMemo(() => {
    if (versions.length === 0) return true;
    return versions.every((v) => {
      const type = String(v.change_type || "").toUpperCase();
      return type === "ONBOARD" || type === "";
    });
  }, [versions]);

  const selectedDomainLabel = selectedDomainId
    ? pickLabel(domains.find((d) => pickId(d) === selectedDomainId), "Domain")
    : "Domain";

  if (loadingCustomers && !customerOptions.length) {
    return <div className="ff-loading">Loading customers…</div>;
  }

  const customerBanner = (
    <div className="ff-customer-banner">
      <label className="ff-field ff-ctx-customer-field">
        <span>Customer</span>
        <select
          className="ff-input"
          value={customerId || ""}
          onChange={(e) => {
            const nextId = e.target.value;
            const next = customerOptions.find(
              (customer) => customer.customer_id === nextId
            );
            requestLeave(() => onCustomerSelect?.(next || null));
          }}
        >
          <option value="">Select customer</option>
          {customerOptions.map((customer) => (
            <option key={customer.customer_id} value={customer.customer_id}>
              {customer.customer_name || customer.customer_id}
            </option>
          ))}
        </select>
      </label>
      {pageState?.industry_name || pageState?.customer_ontology_version != null ? (
        <div className="ff-customer-banner-chips">
          {pageState?.industry_name ? (
            <span className="ff-chip ff-chip-gray">{pageState.industry_name}</span>
          ) : null}
          {pageState?.customer_ontology_version != null ? (
            <span className="ff-chip ff-chip-green">
              Customer ontology v{pageState.customer_ontology_version}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {error ? <div className="ff-alert ff-alert-error">{error}</div> : null}

      {!customerId ? (
        <>
          {customerBanner}
          <div className="ff-alert ff-alert-info">
            Select a customer to load domains and contextualization.
          </div>
        </>
      ) : loadingPage ? (
        <>
          {customerBanner}
          <div className="ff-loading">Loading contextualization…</div>
        </>
      ) : (
        <div className="ff-ctx-layout">
          <div className="ff-ctx-top">
            {customerBanner}
          <div className={`ff-versions-accordion ${versionsOpen ? "is-open" : ""}`}>
            <button
              type="button"
              className="ff-versions-accordion-head"
              onClick={() => setVersionsOpen((v) => !v)}
              aria-expanded={versionsOpen}
            >
              <span className="ff-versions-accordion-title">
                Ontology version history
                <span className="ff-chip ff-chip-gray">{versions.length} total</span>
              </span>
              <span className="ff-versions-accordion-hint">
                {versionsOpen ? "Hide" : "Show"} versions
              </span>
              <span
                className={`ff-version-chevron ${versionsOpen ? "is-open" : ""}`}
              >
                ▸
              </span>
            </button>
            {versionsOpen ? (
              <div className="ff-versions-accordion-body">
                {versions.length === 0 ? (
                  <p className="ff-muted-note" style={{ margin: 0 }}>
                    No versions yet. Save domain decisions to create history.
                  </p>
                ) : (
                  <div className="ff-version-timeline">
                    {versions.map((v) => {
                      const ver = String(
                        v.customer_ontology_version ?? pickId(v)
                      );
                      const open = expandedVersion === ver;
                      const detail = versionDetails[ver];
                      const isActive =
                        String(v.status || "").toUpperCase() === "ACTIVE";
                      return (
                        <div
                          key={ver}
                          className={`ff-version-item ${open ? "is-open" : ""} ${
                            isActive ? "is-active-ver" : ""
                          }`}
                        >
                          <button
                            type="button"
                            className="ff-version-item-head"
                            onClick={() => toggleVersionExpand(ver)}
                            aria-expanded={open}
                          >
                            <span className="ff-version-dot" aria-hidden />
                            <span className="ff-version-item-main">
                              <span className="ff-version-item-top">
                                <strong>v{ver}</strong>
                                <span
                                  className={`ff-chip ${
                                    isActive ? "ff-chip-green" : "ff-chip-gray"
                                  }`}
                                >
                                  {v.status || "—"}
                                </span>
                                <span className="ff-version-type">
                                  {v.change_type || "—"}
                                </span>
                              </span>
                              <span className="ff-version-item-sub">
                                {formatChangeSummary(
                                  v.change_summary,
                                  displayText(v.change_reason, "No summary")
                                )}
                              </span>
                            </span>
                            <span
                              className={`ff-version-chevron ${
                                open ? "is-open" : ""
                              }`}
                            >
                              ▸
                            </span>
                          </button>
                          {open ? (
                            <div className="ff-version-item-body">
                              {!detail ? (
                                <div className="ff-loading" style={{ padding: 8 }}>
                                  Loading…
                                </div>
                              ) : detail.error ? (
                                <p className="ff-muted-note">{detail.error}</p>
                              ) : (
                                <div className="ff-version-meta ff-version-meta-compact">
                                  <div>
                                    <strong>Reason</strong>
                                    <span>
                                      {displayText(
                                        detail.change_reason || v.change_reason
                                      )}
                                    </span>
                                  </div>
                                  <div>
                                    <strong>Created</strong>
                                    <span>
                                      {detail.created_by || v.created_by || "—"} ·{" "}
                                      {detail.created_at || v.created_at || "—"}
                                    </span>
                                  </div>
                                  {detail.confirmed_by ? (
                                    <div>
                                      <strong>Confirmed</strong>
                                      <span>
                                        {detail.confirmed_by} ·{" "}
                                        {detail.confirmed_at || "—"}
                                      </span>
                                    </div>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
          </div>
          </div>

          <div className="ff-card ff-domains-full-card">
            <div className="ff-card-head-row">
              <div>
                <h2>Domains</h2>
                {isFirstVisit ? (
                  <p className="ff-card-intro" style={{ marginBottom: 0 }}>
                    Configure your knowledge context — choose a domain, then mark
                    capabilities as Applicable, Not applicable, or Decide Later.
                    A saved choice locks that item. Decide Later stays undecided
                    and is left out of the save.
                  </p>
                ) : (
                  <p className="ff-card-intro" style={{ marginBottom: 0 }}>
                    Select a domain to configure product lines and functions in
                    the contextualization panel below.
                  </p>
                )}
              </div>
              <span className="ff-chip ff-chip-blue">
                {configuredCount}/{domains.length} ready
              </span>
            </div>
            <div className="ff-domain-card-grid">
              {domains.length === 0 ? (
                <div className="ff-loading">No domains returned.</div>
              ) : (
                domains.map((d) => {
                  const id = String(pickId(d));
                  const active = selectedDomainId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`ff-domain-select-card ${
                        active ? "is-active" : ""
                      } ${d.configured ? "is-configured" : "is-pending"}`}
                      onClick={() => {
                        if (active) return;
                        requestLeave(() => setSelectedDomainId(id));
                      }}
                      title={d.description || pickLabel(d)}
                    >
                      <span className="ff-domain-select-name">
                        {pickLabel(d)}
                      </span>
                      {d.description ? (
                        <span className="ff-domain-select-desc">
                          {d.description}
                        </span>
                      ) : null}
                      <span className="ff-domain-select-status">
                        {d.configured ? "Ready" : "Pending"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="ff-card ff-cap-panel ff-cap-panel-full">
            <div className="ff-domain-panel-head">
              <div>
                <span className="ff-cap-panel-kicker">Contextualization</span>
                <h2>{selectedDomainLabel}</h2>
                {domainDetail?.domain?.description ? (
                  <p className="ff-card-intro" style={{ marginBottom: 0 }}>
                    {domainDetail.domain.description}
                  </p>
                ) : (
                  <p className="ff-card-intro" style={{ marginBottom: 0 }}>
                    Edit in the split view, then open Preview Contextualization
                    to review the grid before saving.
                  </p>
                )}
              </div>
              <div className="ff-panel-toolbar">
                <div
                  className="ff-view-toggle"
                  data-mode={panelMode}
                  role="tablist"
                  aria-label="Panel view"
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
                  <Tooltip title="Preview Contextualization" arrow placement="bottom">
                    <button
                      type="button"
                      role="tab"
                      className={`ff-view-toggle-btn ${
                        panelMode === "review" ? "is-active" : ""
                      }`}
                      aria-label="Preview Contextualization"
                      aria-selected={panelMode === "review"}
                      onClick={() => setPanelMode("review")}
                    >
                      <VisibilityOutlinedIcon fontSize="small" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>

            {loadingDomain ? (
              <div className="ff-loading">Loading domain…</div>
            ) : !selectedDomainId || !draftTree ? (
              <p className="ff-page-sub" style={{ margin: 0 }}>
                Select a domain above to start.
              </p>
            ) : panelMode === "edit" ? (
              <>
                <ContextualizationMasterDetail
                  draftTree={draftTree}
                  expandedIds={expandedIds}
                  selectedItemId={selectedItemId}
                  onSelect={setSelectedItemId}
                  onToggle={toggleExpanded}
                  onState={setItemState}
                  onAlias={setItemAlias}
                  onDescription={setItemDescription}
                  onAdd={openAddCapabilities}
                  canAddProductLine={
                    !!domainDetail?.operations?.can_add_product_line
                  }
                  canAddFunction={!!domainDetail?.operations?.can_add_function}
                  canAddSubFunction={
                    !!domainDetail?.operations?.can_add_sub_function
                  }
                  addingUnder={addingUnder}
                  addName={addName}
                  setAddName={setAddName}
                  addDescription={addDescription}
                  setAddDescription={setAddDescription}
                  onConfirmAdd={confirmAddCapabilities}
                  onCancelAdd={() => {
                    setAddingUnder(null);
                    setAddDescription("");
                  }}
                  StateTextChips={StateTextChips}
                  AddCapabilityInline={AddCapabilityInline}
                />

                <div className="ff-btn-row ff-ctx-actions">
                  {hasUnsavedChanges ? (
                    <button
                      type="button"
                      className="ff-btn ff-btn-primary"
                      onClick={() => handleSave({ keepPanelMode: true })}
                      disabled={saving}
                    >
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={`ff-btn ${
                      hasUnsavedChanges ? "ff-btn-ghost" : "ff-btn-primary"
                    }`}
                    onClick={() => setPanelMode("review")}
                  >
                    Preview Contextualization
                  </button>
                  {onContinueToIngest ? (
                    <button
                      type="button"
                      className="ff-btn ff-btn-ghost"
                      onClick={() => requestLeave(onContinueToIngest)}
                      disabled={saving}
                    >
                      Continue to Ingest Studio
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <ContextualizationReviewTable
                  draftTree={draftTree}
                  expandedIds={expandedIds}
                  onToggle={toggleExpanded}
                  onState={setItemState}
                  StateTextChips={StateTextChips}
                />
                <div className="ff-btn-row ff-ctx-actions">
                  <button
                    type="button"
                    className="ff-btn ff-btn-ghost"
                    onClick={() => setPanelMode("edit")}
                  >
                    Back to edit
                  </button>
                  <button
                    type="button"
                    className="ff-btn ff-btn-primary"
                    onClick={() => handleSave()}
                    disabled={saving || !hasUnsavedChanges}
                  >
                    {saving ? "Saving…" : "Save contextualization"}
                  </button>
                  {onContinueToIngest ? (
                    <button
                      type="button"
                      className="ff-btn ff-btn-ghost"
                      onClick={() => requestLeave(onContinueToIngest)}
                      disabled={saving}
                    >
                      Continue to Ingest Studio
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {leavePrompt ? (
        <div
          className="ff-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeLeavePrompt();
          }}
        >
          <div
            className="ff-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ff-ctx-unsaved-title"
          >
            <h2 id="ff-ctx-unsaved-title">Unsaved changes</h2>
            <p>Do you want to save your changes before leaving?</p>
            <div className="ff-btn-row ff-modal-actions">
              <button
                type="button"
                className="ff-btn ff-btn-ghost"
                disabled={saving}
                onClick={() => leavePrompt.onDiscard?.()}
              >
                Discard
              </button>
              <button
                type="button"
                className="ff-btn ff-btn-primary"
                disabled={saving}
                onClick={() => leavePrompt.onSave?.()}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function AddCapabilityInline({
  nameLabel,
  name,
  onName,
  description,
  onDescription,
  onConfirm,
  onCancel,
}) {
  return (
    <div className="ff-cap-add-inline">
      <input
        className="ff-input"
        value={name}
        onChange={(e) => onName(e.target.value)}
        placeholder={nameLabel}
        aria-label="Name"
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") onConfirm();
          if (e.key === "Escape") onCancel();
        }}
      />
      <input
        className="ff-input"
        value={description}
        onChange={(e) => onDescription(e.target.value)}
        placeholder="Additional description (optional)"
        aria-label="Additional description"
        onKeyDown={(e) => {
          if (e.key === "Enter") onConfirm();
          if (e.key === "Escape") onCancel();
        }}
      />
      <button type="button" className="ff-btn ff-btn-primary" onClick={onConfirm}>
        Add
      </button>
      <button type="button" className="ff-btn ff-btn-ghost" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

function StateTextChips({ state, locked, itemName, onSelect }) {
  if (state === "inconsistent") {
    return (
      <div className="ff-alert ff-alert-error" style={{ marginBottom: 0 }}>
        Unexpected state for {itemName}: marked applicable without a saved
        decision. Refresh the domain or report an API error.
      </div>
    );
  }

  if (locked) {
    return (
      <span className={`ff-state-toggle-locked is-${state}`}>
        {savedDecisionLabel(state)}
      </span>
    );
  }

  return (
    <div
      className="ff-state-toggle"
      role="radiogroup"
      aria-label={`State for ${itemName}`}
    >
      {STATE_OPTIONS.map((opt) => {
        const active = state === opt.value;
        return (
          <Tooltip key={opt.value} title={opt.tip} arrow placement="top">
            <button
              type="button"
              role="radio"
              className={`ff-state-toggle-btn is-${opt.value}${
                active ? " is-active" : ""
              }`}
              aria-checked={active}
              onClick={() => onSelect(opt.value)}
            >
              {opt.short}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
