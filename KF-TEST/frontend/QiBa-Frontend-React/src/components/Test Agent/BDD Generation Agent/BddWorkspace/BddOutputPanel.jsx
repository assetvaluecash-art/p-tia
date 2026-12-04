import React, { useEffect, useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import {
  Check,
  ChevronDown,
  CircleCheck,
  Download,
  FileCode2,
  ListTree,
  Network,
  Search,
  ShieldAlert,
  Workflow,
} from "lucide-react";
import "../../CLI/CliAgent.css";

const NA = "Not Applicable";
const ICON_STROKE = 1.8;

function safeFilePart(value = "", fallback = "item") {
  const cleaned = String(value)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  return cleaned || fallback;
}

function triggerBlobDownload(blob, fileName) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}

function downloadJsonFile(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  triggerBlobDownload(blob, fileName);
}

function getScenarioOutlineText(scenario) {
  const raw = scenario?.scenarioOutline ?? "";
  if (typeof raw === "string") return raw;
  return JSON.stringify(raw, null, 2);
}

function getScenarioExamples(scenario) {
  if (Array.isArray(scenario?.examples)) return scenario.examples;
  if (Array.isArray(scenario?.Examples)) return scenario.Examples;
  return [];
}

function formatExampleCell(value) {
  if (value == null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function buildExamplesGherkin(examples) {
  if (!Array.isArray(examples) || !examples.length) return "";

  const columns = [];
  examples.forEach((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      Object.keys(row).forEach((key) => {
        if (!columns.includes(key)) columns.push(key);
      });
    }
  });
  if (!columns.length) return "";

  const widths = columns.map((column) =>
    Math.max(
      column.length,
      ...examples.map((row) => formatExampleCell(row?.[column]).length),
    ),
  );

  const formatRow = (values) =>
    `| ${values
      .map((value, index) => formatExampleCell(value).padEnd(widths[index], " "))
      .join(" | ")} |`;

  return [
    "Examples:",
    formatRow(columns),
    ...examples.map((row) => formatRow(columns.map((column) => row?.[column]))),
  ].join("\n");
}

function getScenarioEditorContent(scenario) {
  const outline = getScenarioOutlineText(scenario).trimEnd();
  if (!outline) return "";

  // Avoid duplicating Examples if the outline already includes them.
  if (/\n\s*Examples\s*:/i.test(outline)) return outline;

  const examplesBlock = buildExamplesGherkin(getScenarioExamples(scenario));
  if (!examplesBlock) return outline;
  return `${outline}\n\n${examplesBlock}`;
}

function getScenarioStatus(scenario) {
  return String(scenario?.automationReadiness || "").trim() || "N/A";
}

function buildSelectedScenariosEditorContent(scenarios, selectedIndexes) {
  const blocks = selectedIndexes
    .map((index) => {
      const scenario = scenarios[index];
      if (!scenario) return null;
      const title = getScenarioTitle(scenario, index);
      const status = getScenarioStatus(scenario);
      const body = getScenarioEditorContent(scenario).trim();
      if (!body) return null;
      return `Scenario - ${title} - ${status}\n\n${body}`;
    })
    .filter(Boolean);

  return blocks.join("\n\n-------------------------------------\n\n");
}

function getBddDownloadItem(scenario) {
  return {
    bddScenario: getScenarioEditorContent(scenario),
    apiContracts: getScenarioContracts(scenario),
  };
}

function getBddDownloadPayload(scenarios) {
  const items = (Array.isArray(scenarios) ? scenarios : [scenarios])
    .filter(Boolean)
    .map((scenario) => getBddDownloadItem(scenario));
  if (!items.length) return null;
  return items.length === 1 ? items[0] : items;
}

function methodPillTone(method = "") {
  const key = String(method).toUpperCase();
  if (key === "GET") return "ok";
  if (key === "DELETE") return "err";
  if (key === "PUT" || key === "PATCH") return "run";
  return "run";
}

function getApiCategory(api) {
  return api?.tagName || api?.api_tag_category || "Uncategorized";
}

function getApiMethod(apiId = "") {
  const method = String(apiId).split(":")[0];
  return method || "API";
}

function getApiPath(apiId = "") {
  const parts = String(apiId).split(":");
  return parts.slice(1).join(":") || apiId;
}

function getScenarioTitle(scenario, index = 0) {
  return (
    String(scenario?.scenarioOutline || "")
      .split("\n")[0]
      ?.replace(/^Scenario Outline:\s*/i, "")
      .trim() || `Scenario ${index + 1}`
  );
}

function formatValue(value) {
  if (value == null || value === "") return NA;
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function formatHeaders(headers) {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) {
    return formatValue(headers);
  }
  return Object.entries(headers)
    .map(([key, val]) => `${key}: ${val}`)
    .join("\n");
}

function ContractField({ label, value, pre }) {
  const text = value == null || value === "" ? NA : value;
  return (
    <div className="cli-ingest-field mb-0">
      <label>{label}</label>
      {pre ? (
        <pre className="bdd-contract-pre m-0">{text}</pre>
      ) : (
        <div className="cli-ingest-step-detail">{text}</div>
      )}
    </div>
  );
}

function getScenarioContracts(scenario) {
  if (Array.isArray(scenario?.apiContracts)) return scenario.apiContracts;
  if (Array.isArray(scenario?.api_contracts)) return scenario.api_contracts;
  return [];
}

function ContractCard({ contract, index }) {
  const method = String(contract?.method || "—").toUpperCase();
  const expectedStatus = contract?.expectedStatus || NA;

  return (
    <div className="bdd-contract-card">
      <div className="bdd-contract-card-top">
        <span className="bdd-contract-card-icon" aria-hidden="true">
          <FileCode2 size={14} strokeWidth={ICON_STROKE} />
        </span>
        <div className="bdd-contract-card-heading">
          <div className="bdd-contract-card-title">
            {contract?.endpointKey ||
              `API Contract ${contract?.call != null ? `#${contract.call}` : index + 1}`}
          </div>
          <div className="bdd-contract-card-path">{contract?.path || NA}</div>
        </div>
      </div>

      <div className="bdd-contract-meta-row">
        <span
          className={`cli-ingest-status-pill d-inline-flex align-items-center ${methodPillTone(
            method,
          )}`}
        >
          {method}
        </span>
        <span className="cli-ingest-status-pill d-inline-flex align-items-center ok">
          Status: {expectedStatus}
        </span>
      </div>

      <div className="bdd-contract-fields">
        <ContractField label="Endpoint Key" value={contract?.endpointKey} />
        <ContractField
          label="Authentication"
          value={contract?.authentication}
        />
        <ContractField
          label="Path Parameters"
          value={formatValue(contract?.pathParameters)}
          pre={typeof contract?.pathParameters === "object"}
        />
        <ContractField
          label="Query Parameters"
          value={formatValue(contract?.queryParameters)}
          pre={typeof contract?.queryParameters === "object"}
        />
        <ContractField
          label="Headers"
          value={formatHeaders(contract?.headers)}
          pre
        />
        <ContractField
          label="Request Body (JSON)"
          value={formatValue(contract?.requestBody)}
          pre
        />
        <ContractField
          label="Parameter Type Mapping"
          value={formatValue(contract?.parameterTypeMapping)}
          pre={typeof contract?.parameterTypeMapping === "object"}
        />
        <ContractField
          label="Expected Response"
          value={formatValue(contract?.expectedResponse)}
          pre
        />
        <ContractField
          label="Extract Variables"
          value={formatValue(contract?.extractVariables)}
          pre={typeof contract?.extractVariables === "object"}
        />
      </div>
    </div>
  );
}

const INVENTORY_CARD_STYLES = {
  total_api: { icon: Network, bg: "#eaf4fa", fg: "#005188" },
  total_scenarios: { icon: ListTree, bg: "#eefbfa", fg: "#32beaf" },
  positive_scenarios: { icon: CircleCheck, bg: "#ecfdf5", fg: "#059669" },
  negative_scenarios: { icon: ShieldAlert, bg: "#fff1f7", fg: "#f8207a" },
};

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function InventoryMetaCards({ meta }) {
  if (!meta || typeof meta !== "object") return null;

  const positive = toCount(meta.positive_scenario_count);
  const negative = toCount(meta.negative_scenario_count);
  const cards = [
    {
      id: "total_api",
      label: "Total API",
      value: toCount(meta.apiCount ?? meta.api_count),
    },
    {
      id: "total_scenarios",
      label: "Total Scenarios",
      value: toCount(meta.scenario_count),
    },
    {
      id: "positive_scenarios",
      label: "Positive Scenarios",
      value: positive,
    },
    {
      id: "negative_scenarios",
      label: "Negative Scenarios",
      value: negative,
    },
  ];

  return (
    <div
      className="cliagent-matrix bdd-inventory-meta"
      style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
    >
      {cards.map((card, index) => {
        const style = INVENTORY_CARD_STYLES[card.id];
        const Icon = style.icon;
        const isFirst = index === 0;
        const isLast = index === cards.length - 1;
        const borderRadius = [
          isFirst ? "8px" : "0",
          isLast ? "8px" : "0",
          isLast ? "8px" : "0",
          isFirst ? "8px" : "0",
        ].join(" ");

        return (
          <div
            key={card.id}
            className="cliagent-matrix-card cliagent-min-w-0"
            style={{
              borderTop: "1px solid #e5e5e3",
              borderRight: "1px solid #e5e5e3",
              borderBottom: "1px solid #e5e5e3",
              borderLeft: isFirst ? "1px solid #e5e5e3" : "none",
              borderRadius,
            }}
          >
            <div className="d-flex align-items-center justify-content-between gap-2">
              <span className="cliagent-metric-label text-truncate">
                {card.label}
              </span>
              <span
                className="cliagent-metric-icon"
                style={{ background: style.bg, color: style.fg }}
              >
                <Icon size={16} aria-hidden="true" />
              </span>
            </div>
            <div className="cliagent-metric-value text-truncate">
              {card.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function useDropdownDismiss(open, setOpen) {
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  return rootRef;
}

function MethodBadge({ method }) {
  const label = String(method || "API").toUpperCase();
  return (
    <span
      className={`bdd-method-badge d-inline-flex align-items-center ${methodPillTone(
        label,
      )}`}
    >
      {label}
    </span>
  );
}

function GroupedApiSelect({ groups, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useDropdownDismiss(open, setOpen);
  const searchRef = useRef(null);

  const selected = useMemo(() => {
    for (const group of groups) {
      const match = group.apis.find((api) => api.apiId === value);
      if (match) return match;
    }
    return null;
  }, [groups, value]);

  const selectedMethod = selected
    ? selected.method || getApiMethod(selected.apiId)
    : "";
  const selectedPath = selected ? getApiPath(selected.apiId) : "";

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((group) => ({
        ...group,
        apis: group.apis.filter((api) => {
          const haystack = [
            api.apiId,
            api.method,
            api.endpointKey,
            getApiCategory(api),
            getApiPath(api.apiId),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        }),
      }))
      .filter((group) => group.apis.length > 0);
  }, [groups, query]);

  const totalVisible = filteredGroups.reduce(
    (sum, group) => sum + group.apis.length,
    0,
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const id = window.setTimeout(() => searchRef.current?.focus?.(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  return (
    <div className="cli-ingest-field bdd-grouped-select" ref={rootRef}>
      <label id="bdd-api-select-label">Select API</label>
      <button
        type="button"
        className={`bdd-grouped-select-trigger ${open ? "is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby="bdd-api-select-label"
        onClick={() => setOpen((prev) => !prev)}
      >
        {selected ? (
          <MethodBadge method={selectedMethod} />
        ) : (
          <span className="bdd-grouped-select-trigger-icon" aria-hidden="true">
            <Workflow size={16} strokeWidth={ICON_STROKE} />
          </span>
        )}
        <span className="bdd-grouped-select-trigger-text min-w-0">
          <span className="bdd-grouped-select-trigger-title">
            {selected ? selectedPath || selected.apiId : "Select an API"}
          </span>
          <span className="bdd-grouped-select-trigger-sub">
            {selected ? getApiCategory(selected) : "Search by method, path, or category"}
          </span>
        </span>
        <ChevronDown
          className={`bdd-grouped-select-caret ${open ? "is-open" : ""}`}
          size={16}
          strokeWidth={ICON_STROKE}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="bdd-grouped-select-menu" role="listbox">
          <div className="bdd-grouped-select-search">
            <Search
              className="bdd-grouped-select-search-icon"
              size={14}
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="text"
              className="bdd-grouped-select-search-input"
              placeholder="Search APIs…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            />
          </div>

          {totalVisible ? (
            filteredGroups.map((group) => (
              <div key={group.category} className="bdd-grouped-select-group">
                <div className="bdd-grouped-select-group-label">
                  <span>{group.category}</span>
                  <span className="bdd-grouped-select-group-count">
                    {group.apis.length}
                  </span>
                </div>
                {group.apis.map((api) => {
                  const isSelected = api.apiId === value;
                  const method = api.method || getApiMethod(api.apiId);
                  const path = getApiPath(api.apiId);
                  return (
                    <button
                      key={api.apiId}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`bdd-grouped-select-option ${
                        isSelected ? "is-selected" : ""
                      }`}
                      onClick={() => {
                        onChange(api.apiId);
                        setOpen(false);
                      }}
                    >
                      <MethodBadge method={method} />
                      <span className="bdd-grouped-select-option-text min-w-0">
                        <span className="bdd-grouped-select-option-title">
                          {path || api.apiId}
                        </span>
                      </span>
                      {isSelected ? (
                        <Check
                          className="bdd-grouped-select-check"
                          size={16}
                          strokeWidth={ICON_STROKE}
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          ) : (
            <div className="bdd-grouped-select-empty">
              No APIs match “{query.trim()}”
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ScenarioSelect({ scenarios, value = [], onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useDropdownDismiss(open, setOpen);
  const selectedIndexes = Array.isArray(value) ? value : [];
  const selectedCount = selectedIndexes.length;
  const firstSelectedIndex = selectedIndexes[0];
  const firstSelected =
    firstSelectedIndex != null ? scenarios[firstSelectedIndex] : null;

  const triggerTitle = !scenarios.length
    ? "No scenarios available"
    : selectedCount === 0
      ? "Select scenarios"
      : selectedCount === 1
        ? getScenarioTitle(firstSelected, firstSelectedIndex)
        : `${selectedCount} scenarios selected`;

  const triggerSub = !scenarios.length
    ? "No scenarios available"
    : selectedCount === 0
      ? `0 of ${scenarios.length} selected`
      : selectedCount === 1
        ? `Scenario ${firstSelectedIndex + 1} of ${scenarios.length}`
        : `${selectedCount} of ${scenarios.length} selected`;

  const toggleScenario = (index) => {
    const next = selectedIndexes.includes(index)
      ? selectedIndexes.filter((item) => item !== index)
      : [...selectedIndexes, index].sort((a, b) => a - b);
    // Keep at least one scenario selected when options exist.
    if (!next.length && scenarios.length) return;
    onChange(next);
  };

  return (
    <div className="cli-ingest-field bdd-grouped-select" ref={rootRef}>
      <label id="bdd-scenario-select-label">Scenario</label>
      <button
        type="button"
        className={`bdd-grouped-select-trigger ${open ? "is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby="bdd-scenario-select-label"
        disabled={!scenarios.length}
        onClick={() => {
          if (!scenarios.length) return;
          setOpen((prev) => !prev);
        }}
      >
        <span className="bdd-grouped-select-trigger-icon" aria-hidden="true">
          <ListTree size={16} strokeWidth={ICON_STROKE} />
        </span>
        <span className="bdd-grouped-select-trigger-text min-w-0">
          <span className="bdd-grouped-select-trigger-title">
            {triggerTitle}
          </span>
          <span className="bdd-grouped-select-trigger-sub">{triggerSub}</span>
        </span>
        <ChevronDown
          className={`bdd-grouped-select-caret ${open ? "is-open" : ""}`}
          size={16}
          strokeWidth={ICON_STROKE}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          className="bdd-grouped-select-menu"
          role="listbox"
          aria-multiselectable="true"
        >
          <div className="bdd-grouped-select-group">
            <div className="bdd-grouped-select-group-label">
              <span>SCENARIOS</span>
              <span className="bdd-grouped-select-group-count">
                {selectedCount}/{scenarios.length}
              </span>
            </div>
            {scenarios.map((scenario, index) => {
              const isSelected = selectedIndexes.includes(index);
              return (
                <button
                  key={index}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`bdd-grouped-select-option ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() => toggleScenario(index)}
                >
                  <span
                    className="bdd-grouped-select-option-icon"
                    aria-hidden="true"
                  >
                    <ListTree size={15} strokeWidth={ICON_STROKE} />
                  </span>
                  <span className="bdd-grouped-select-option-text min-w-0">
                    <span className="bdd-grouped-select-option-title">
                      {getScenarioTitle(scenario, index)}
                    </span>
                    <span className="bdd-grouped-select-option-sub">
                      Scenario {index + 1}
                      {scenario?.automationReadiness
                        ? ` · ${scenario.automationReadiness}`
                        : ""}
                    </span>
                  </span>
                  {isSelected ? (
                    <Check
                      className="bdd-grouped-select-check"
                      size={16}
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function BddOutputPanel({ response }) {
  const apis = useMemo(
    () => response?.data?.result?.apis || response?.result?.apis || [],
    [response],
  );

  const inventoryMeta = useMemo(
    () =>
      response?.data?.result?.inventory_meta ||
      response?.result?.inventory_meta ||
      null,
    [response],
  );

  const groupedApis = useMemo(() => {
    const map = new Map();
    apis.forEach((api) => {
      const category = getApiCategory(api);
      if (!map.has(category)) map.set(category, []);
      map.get(category).push(api);
    });
    return Array.from(map.entries()).map(([category, items]) => ({
      category,
      apis: items,
    }));
  }, [apis]);

  const [apiId, setApiId] = useState("");
  const [selectedScenarioIndexes, setSelectedScenarioIndexes] = useState([]);
  const [downloadingKey, setDownloadingKey] = useState("");

  useEffect(() => {
    if (!apis.length) {
      setApiId("");
      return;
    }
    if (!apiId || !apis.some((api) => api.apiId === apiId)) {
      setApiId(apis[0].apiId);
    }
  }, [apis, apiId]);

  const selectedApi = useMemo(
    () => apis.find((api) => api.apiId === apiId) || null,
    [apis, apiId],
  );

  const scenarios = selectedApi?.bddScenarios || [];

  useEffect(() => {
    setSelectedScenarioIndexes(scenarios.length ? [0] : []);
  }, [apiId, scenarios.length]);

  const selectedIndexes = useMemo(
    () =>
      selectedScenarioIndexes.filter(
        (index) => index >= 0 && index < scenarios.length,
      ),
    [selectedScenarioIndexes, scenarios.length],
  );

  const selectedScenarios = useMemo(
    () => selectedIndexes.map((index) => scenarios[index]).filter(Boolean),
    [scenarios, selectedIndexes],
  );

  const selectedContracts = useMemo(
    () =>
      selectedIndexes.flatMap((index) => {
        const scenario = scenarios[index];
        const contracts = getScenarioContracts(scenario);
        return contracts.map((contract, contractIndex) => ({
          contract,
          scenarioIndex: index,
          scenarioTitle: getScenarioTitle(scenario, index),
          contractIndex,
        }));
      }),
    [scenarios, selectedIndexes],
  );

  const editorContent = useMemo(
    () => buildSelectedScenariosEditorContent(scenarios, selectedIndexes),
    [scenarios, selectedIndexes],
  );

  const currentScenarioFileBase = useMemo(() => {
    const apiPart = safeFilePart(selectedApi?.apiId || "api", "api");
    if (selectedIndexes.length === 1) {
      const index = selectedIndexes[0];
      const scenarioPart = safeFilePart(
        getScenarioTitle(scenarios[index], index),
        `scenario_${index + 1}`,
      );
      return `${apiPart}__${scenarioPart}`;
    }
    return `${apiPart}__selected_scenarios`;
  }, [selectedApi, scenarios, selectedIndexes]);

  const handleDownloadCurrentScenario = () => {
    if (!selectedScenarios.length || downloadingKey) return;
    const payload = getBddDownloadPayload(selectedScenarios);
    if (!payload) return;
    downloadJsonFile(payload, `${currentScenarioFileBase}.json`);
  };

  const handleDownloadAll = async () => {
    if (!apis.length || downloadingKey) return;
    setDownloadingKey("all");
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();

      apis.forEach((api, apiIndex) => {
        const category = safeFilePart(getApiCategory(api), "category");
        const apiPart = safeFilePart(api?.apiId || `api_${apiIndex + 1}`, "api");
        const apiScenarios = Array.isArray(api?.bddScenarios)
          ? api.bddScenarios
          : [];

        apiScenarios.forEach((scenario, index) => {
          const scenarioPart = safeFilePart(
            getScenarioTitle(scenario, index),
            `scenario_${index + 1}`,
          );
          const baseName = `${category}__${apiPart}__${scenarioPart}`;
          zip.file(
            `${baseName}.json`,
            JSON.stringify(getBddDownloadItem(scenario), null, 2),
          );
        });
      });

      const zipBlob = await zip.generateAsync({ type: "blob" });
      triggerBlobDownload(zipBlob, "api-bdd-scenarios-and-contracts.zip");
    } catch (error) {
      console.error("Failed to prepare BDD download zip:", error);
    } finally {
      setDownloadingKey("");
    }
  };

  if (!apis.length) {
    return (
      <div className="cli-ingest-empty">
        Generated API BDD scenarios and API contracts will appear here once
        generation is complete.
      </div>
    );
  }

  return (
    <div className="bdd-output-panel d-flex flex-column gap-3">
      <InventoryMetaCards meta={inventoryMeta} />

      <div className="bdd-output-filters">
        <div className="bdd-output-filter-item">
          <GroupedApiSelect
            groups={groupedApis}
            value={apiId}
            onChange={setApiId}
          />
        </div>
        <div className="bdd-output-filter-item">
          <ScenarioSelect
            scenarios={scenarios}
            value={selectedIndexes}
            onChange={setSelectedScenarioIndexes}
          />
        </div>
      </div>

      <div className="bdd-output-section-header">
        <div className="bdd-output-section-title mb-0">
          {selectedIndexes.length > 1
            ? `Scenarios (${selectedIndexes.length})`
            : "Scenario"}
        </div>
        <div className="bdd-output-section-actions">
          <button
            type="button"
            className="cli-ingest-report-action-btn d-inline-flex align-items-center gap-1"
            disabled={Boolean(downloadingKey) || !apis.length}
            onClick={handleDownloadAll}
            title="Download all BDD scenarios with API contracts as ZIP"
          >
            <Download size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
            {downloadingKey === "all" ? "Preparing…" : "Download All"}
          </button>
          <button
            type="button"
            className="cli-ingest-report-action-btn d-inline-flex align-items-center gap-1"
            disabled={Boolean(downloadingKey) || !selectedScenarios.length}
            onClick={handleDownloadCurrentScenario}
            title="Download selected BDD scenario(s) with API contracts as JSON"
          >
            <Download size={14} strokeWidth={ICON_STROKE} aria-hidden="true" />
            Download JSON
          </button>
        </div>
      </div>
      <div className="bdd-output-editor">
        {editorContent ? (
          <Editor
            key={`${apiId}-${selectedIndexes.join("-") || "none"}`}
            height="100%"
            language="gherkin"
            value={editorContent}
            theme="gherkin-dark"
            beforeMount={(monaco) => {
              if (
                !monaco.languages.getLanguages().find((l) => l.id === "gherkin")
              ) {
                monaco.languages.register({ id: "gherkin" });
              }
              monaco.languages.setMonarchTokensProvider("gherkin", {
                defaultToken: "",
                tokenizer: {
                  root: [
                    [/@\S+/, "tag"],
                    [
                      /^(\s*)(Feature|Rule|Background|Scenario Outline|Scenario Template|Scenario|Example|Examples)(:)/,
                      ["", "keyword.feature", "delimiter"],
                    ],
                    [
                      /^(\s*)(Given|When|Then|And|But)\b/,
                      ["", "keyword.step"],
                    ],
                    [/^(\s*)("""|\|)/, ["", "delimiter.docstring"]],
                    [/\|/, "delimiter.table"],
                    [/<[^>]+>/, "variable"],
                    [/"[^"]*"/, "string"],
                    [/#.*$/, "comment"],
                    [/\b\d+(\.\d+)?\b/, "number"],
                  ],
                },
              });
              monaco.editor.defineTheme("gherkin-dark", {
                base: "vs-dark",
                inherit: true,
                rules: [
                  {
                    token: "keyword.feature",
                    foreground: "C792EA",
                    fontStyle: "bold",
                  },
                  {
                    token: "keyword.step",
                    foreground: "82AAFF",
                    fontStyle: "bold",
                  },
                  { token: "tag", foreground: "F78C6C" },
                  { token: "variable", foreground: "F07178" },
                  { token: "string", foreground: "C3E88D" },
                  { token: "comment", foreground: "546E7A" },
                  { token: "number", foreground: "F78C6C" },
                  { token: "delimiter.table", foreground: "89DDFF" },
                ],
                colors: { "editor.background": "#1e1e1e" },
              });
            }}
            loading={<pre className="bdd-scenario-json">{editorContent}</pre>}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 12,
              lineNumbers: "on",
              scrollBeyondLastLine: false,
              wordWrap: "on",
              automaticLayout: true,
              padding: { top: 10, bottom: 10 },
              fontFamily:
                "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
            }}
          />
        ) : (
          <pre className="bdd-scenario-json">No scenario data</pre>
        )}
      </div>

      <div className="cli-ingest-steps d-flex flex-column">
        <div className="bdd-output-section-header mb-1">
          <div className="cli-ingest-step-title mb-0">API Contracts</div>
        </div>
        {selectedContracts.length ? (
          selectedContracts.map((item, index) => {
            const { contract, scenarioIndex, scenarioTitle, contractIndex } =
              item;
            const callNumber =
              contract?.call != null && contract.call !== ""
                ? contract.call
                : contractIndex + 1;
            const showScenarioLabel = selectedIndexes.length > 1;
            return (
              <div
                key={`${scenarioIndex}-${contract?.endpointKey || "contract"}-${contractIndex}`}
                className="bdd-contract-call-block d-flex flex-column gap-2"
              >
                <div className="bdd-contract-call-label">
                  {showScenarioLabel
                    ? `${scenarioTitle} · Call ${callNumber}`
                    : `Call ${callNumber}`}
                </div>
                <ContractCard contract={contract} index={index} />
              </div>
            );
          })
        ) : (
          <div className="cli-ingest-empty">
            No API contracts for the selected scenario
            {selectedIndexes.length > 1 ? "s" : ""}.
          </div>
        )}
      </div>
    </div>
  );
}
